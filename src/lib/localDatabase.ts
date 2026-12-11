import Dexie, { Table } from 'dexie';
import { AppState, ClassGroup, Exam, ManualActivity, ScannedPaper } from '../types';
import { computeTermGrades, DEFAULT_SUBJECT_CONFIG } from './deped';

export interface SyncRecord {
  clientId: string;
  entityType: 'class' | 'student' | 'exam' | 'attendance' | 'score' | 'grade' | 'activity' | 'enrollment';
  classId: string;
  studentId?: string;
  payload: Record<string, unknown>;
  clientUpdatedAt: string;
  isActive: boolean;
  justification?: string;
}

interface PersistedAppState {
  id: 'current';
  state: AppState;
}

export interface QueuedSyncRecord extends SyncRecord {
  id: string;
  queuedAt: string;
}

interface Fingerprint {
  id: string;
  hash: string;
}

interface Metadata {
  id: string;
  value: string;
}

export interface LocalRecordVersion {
  id: string;
  recordKey: string;
  recordedAt: string;
  snapshot: SyncRecord;
}

class BantayAralDatabase extends Dexie {
  appState!: Table<PersistedAppState, string>;
  syncQueue!: Table<QueuedSyncRecord, string>;
  fingerprints!: Table<Fingerprint, string>;
  metadata!: Table<Metadata, string>;
  localVersions!: Table<LocalRecordVersion, string>;

  constructor() {
    super('bantayaral_local_v2');
    this.version(1).stores({
      appState: '&id',
      syncQueue: '&id, queuedAt',
      fingerprints: '&id',
      metadata: '&id',
      localVersions: '&id, recordKey, recordedAt',
    });
  }
}

export const localDatabase = new BantayAralDatabase();

export function isValidAppState(value: unknown): value is AppState {
  const parsed = value as AppState | null;
  return Boolean(
    parsed &&
      Array.isArray(parsed.classes) &&
      Array.isArray(parsed.exams) &&
      Array.isArray(parsed.papers) &&
      Array.isArray(parsed.activities) &&
      parsed.settings
  );
}

function normalizeState(state: AppState): AppState {
  return {
    ...state,
    settings: {
      ...state.settings,
      storageMode: state.settings.storageMode || 'local',
      storageSetupComplete: state.settings.storageSetupComplete || false,
      schoolServerUrl: state.settings.schoolServerUrl || '',
      googleClientId: state.settings.googleClientId || '',
      lastSyncedAt: state.settings.lastSyncedAt || '',
    },
  };
}

export function readLegacyAppState(): AppState | undefined {
  const keys = ['bantayaral_web_state_v1', ['check', 'mo_web_state_v1'].join('')];
  let invalidStorage = false;
  for (const key of keys) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed: unknown = JSON.parse(raw);
      if (isValidAppState(parsed)) return normalizeState(parsed);
      invalidStorage = true;
    } catch {
      invalidStorage = true;
    }
  }
  if (invalidStorage) throw new Error('Legacy browser data could not be read. Export or recover it before continuing.');
  return undefined;
}

function active<T extends { is_active?: boolean }>(record: T): boolean {
  return record.is_active !== false;
}

export function createSyncRecords(state: AppState, updatedAt = new Date().toISOString()): SyncRecord[] {
  const records: SyncRecord[] = [];
  const classes = new Map(state.classes.map((cls) => [cls.id, cls]));
  const exams = new Map(state.exams.map((exam) => [exam.id, exam]));

  for (const cls of state.classes) {
    const { students: _students, ...classData } = cls;
    records.push({
      clientId: cls.id,
      entityType: 'class',
      classId: cls.id,
      payload: classData as unknown as Record<string, unknown>,
      clientUpdatedAt: updatedAt,
      isActive: active(cls),
    });
    for (const student of cls.students) {
      records.push({
        clientId: student.id,
        entityType: 'student',
        classId: cls.id,
        studentId: student.id,
        payload: { ...student },
        clientUpdatedAt: updatedAt,
        isActive: active(student),
      });
    }
  }

  for (const exam of state.exams) {
    records.push({
      clientId: exam.id,
      entityType: 'exam',
      classId: exam.classId,
      payload: { ...exam } as unknown as Record<string, unknown>,
      clientUpdatedAt: updatedAt,
      isActive: active(exam),
    });
  }

  for (const paper of state.papers) {
    const exam = exams.get(paper.examId);
    const cls = exam ? classes.get(exam.classId) : undefined;
    if (!exam || !cls) continue;
    const student = cls.students.find((candidate) => candidate.studentNo === paper.studentNo && active(candidate));
    if (!student) continue;
    const { imageDataUrl: _imageDataUrl, ...paperData } = paper;
    records.push({
      clientId: paper.id,
      entityType: 'score',
      classId: cls.id,
      studentId: student?.id,
      payload: { kind: 'paper', ...paperData } as unknown as Record<string, unknown>,
      clientUpdatedAt: updatedAt,
      isActive: active(paper),
    });
  }

  for (const activity of state.activities) {
    const { scores, ...activityData } = activity;
    records.push({
      clientId: activity.id,
      entityType: 'activity',
      classId: activity.classId,
      payload: activityData as unknown as Record<string, unknown>,
      clientUpdatedAt: updatedAt,
      isActive: active(activity),
    });
    for (const [studentId, score] of Object.entries(scores)) {
      if (score === null) continue;
      records.push({
        clientId: `${activity.id}:score:${studentId}`,
        entityType: 'score',
        classId: activity.classId,
        studentId,
        payload: { kind: 'activity', activityId: activity.id, studentId, score },
        clientUpdatedAt: updatedAt,
        isActive: active(activity),
      });
    }
  }

  for (const cls of state.classes) {
    for (const subject of cls.subjects) {
      const config = state.subjectConfigs[`${cls.id}::${subject}`] || DEFAULT_SUBJECT_CONFIG;
      for (const term of ['T1', 'T2', 'T3'] as const) {
        const grades = computeTermGrades(
          cls.students.filter((student) => active(student)),
          state.exams.filter((exam) => exam.classId === cls.id && exam.subject === subject && exam.term === term),
          state.papers,
          state.activities.filter((activity) => activity.classId === cls.id && activity.subject === subject && activity.term === term),
          config
        );
        for (const grade of grades) {
          const student = cls.students.find((candidate) => candidate.id === grade.studentId);
          if (!student) continue;
          records.push({
            clientId: `${cls.id}:grade:${grade.studentId}:${subject}:${term}`,
            entityType: 'grade',
            classId: cls.id,
            studentId: student.id,
            payload: { kind: 'grade', subject, term, ...grade },
            clientUpdatedAt: updatedAt,
            isActive: active(cls) && active(student),
          });
        }
      }
    }
  }

  return records;
}

export async function persistAppState(state: AppState, queueForServer: boolean): Promise<void> {
  const now = new Date().toISOString();
  await localDatabase.transaction(
    'rw',
    localDatabase.appState,
    localDatabase.syncQueue,
    localDatabase.fingerprints,
    localDatabase.metadata,
    localDatabase.localVersions,
    async () => {
    await localDatabase.appState.put({ id: 'current', state });
    for (const baseRecord of createSyncRecords(state, now)) {
      const id = `${baseRecord.entityType}:${baseRecord.clientId}`;
      const note = await localDatabase.metadata.get(`justification:${id}`);
      const record = note ? { ...baseRecord, justification: note.value } : baseRecord;
      const hash = JSON.stringify({ ...baseRecord, clientUpdatedAt: undefined });
      const previous = await localDatabase.fingerprints.get(id);
      if (previous?.hash === hash) continue;
      if (previous) {
        let snapshot = record;
        if (record.entityType === 'score' && record.payload.kind === 'paper') {
          const paper = state.papers.find((candidate) => candidate.id === record.clientId);
          if (paper?.imageDataUrl) {
            snapshot = { ...record, payload: { ...record.payload, imageDataUrl: paper.imageDataUrl } };
          }
        }
        await localDatabase.localVersions.add({
          id: crypto.randomUUID(),
          recordKey: id,
          recordedAt: now,
          snapshot,
        });
      }
      if (queueForServer) await localDatabase.syncQueue.put({ ...record, id, queuedAt: now });
      await localDatabase.fingerprints.put({ id, hash });
    }
    }
  );
}

export async function applySyncResultIfStateUnchanged(
  before: AppState,
  syncedState: AppState,
  clearQueue = false
): Promise<boolean> {
  return localDatabase.transaction(
    'rw',
    localDatabase.appState,
    localDatabase.syncQueue,
    localDatabase.fingerprints,
    localDatabase.metadata,
    localDatabase.localVersions,
    async () => {
      const saved = await localDatabase.appState.get('current');
      if (!saved || JSON.stringify(saved.state) !== JSON.stringify(before)) return false;
      const now = new Date().toISOString();
      await localDatabase.appState.put({ id: 'current', state: syncedState });
      for (const record of createSyncRecords(syncedState, now)) {
        const id = `${record.entityType}:${record.clientId}`;
        const hash = JSON.stringify({ ...record, clientUpdatedAt: undefined });
        const previous = await localDatabase.fingerprints.get(id);
        if (previous && previous.hash !== hash) {
          await localDatabase.localVersions.add({
            id: crypto.randomUUID(),
            recordKey: id,
            recordedAt: now,
            snapshot: record,
          });
        }
        await localDatabase.fingerprints.put({ id, hash });
      }
      if (clearQueue) {
        const queued = await localDatabase.syncQueue.toArray();
        await Promise.all(queued.map((record) => localDatabase.metadata.delete(`justification:${record.id}`)));
        await localDatabase.syncQueue.clear();
      }
      return true;
    }
  );
}

export async function loadPersistedAppState(): Promise<AppState | undefined> {
  const saved = await localDatabase.appState.get('current');
  if (!saved) return undefined;
  if (!isValidAppState(saved.state)) {
    throw new Error('The local database contains invalid app data; it was preserved and not overwritten.');
  }
  return normalizeState(saved.state);
}

export async function getSyncQueueCount(): Promise<number> {
  return localDatabase.syncQueue.count();
}

export async function getQueuedSyncRecords(limit?: number): Promise<QueuedSyncRecord[]> {
  const query = localDatabase.syncQueue.orderBy('queuedAt');
  return limit === undefined ? query.toArray() : query.limit(limit).toArray();
}

export async function acknowledgeSyncRecords(records: QueuedSyncRecord[]): Promise<void> {
  await localDatabase.transaction('rw', localDatabase.syncQueue, localDatabase.metadata, async () => {
    for (const record of records) {
      const current = await localDatabase.syncQueue.get(record.id);
      if (current && JSON.stringify(current) === JSON.stringify(record)) {
        await localDatabase.syncQueue.delete(record.id);
        await localDatabase.metadata.delete(`justification:${record.id}`);
      }
    }
  });
}

export async function setSyncJustification(
  entityType: SyncRecord['entityType'],
  clientId: string,
  justification: string
): Promise<void> {
  const key = `justification:${entityType}:${clientId}`;
  if (justification.trim()) {
    await localDatabase.metadata.put({ id: key, value: justification.trim().slice(0, 1000) });
  } else {
    await localDatabase.metadata.delete(key);
  }
}

export async function clearSyncQueueIfStateUnchanged(snapshot: AppState): Promise<boolean> {
  return localDatabase.transaction('rw', localDatabase.appState, localDatabase.syncQueue, async () => {
    const saved = await localDatabase.appState.get('current');
    if (!saved || JSON.stringify(saved.state) !== JSON.stringify(snapshot)) return false;
    await localDatabase.syncQueue.clear();
    return true;
  });
}

export async function replacePersistedAppState(state: AppState): Promise<void> {
  await localDatabase.appState.put({ id: 'current', state });
}

export async function recordLastSync(at: string): Promise<void> {
  await localDatabase.metadata.put({ id: 'lastSyncAt', value: at });
}

export async function clearSyncFingerprints(): Promise<void> {
  await localDatabase.fingerprints.clear();
}

export async function getLastSync(): Promise<string | undefined> {
  return (await localDatabase.metadata.get('lastSyncAt'))?.value;
}

export async function getLocalRecordVersions(): Promise<LocalRecordVersion[]> {
  return localDatabase.localVersions.toArray();
}

export async function importLocalRecordVersions(records: unknown[]): Promise<void> {
  const valid = records.filter((value): value is LocalRecordVersion => {
    if (!value || typeof value !== 'object') return false;
    const record = value as Partial<LocalRecordVersion>;
    return Boolean(
      typeof record.id === 'string' &&
        typeof record.recordKey === 'string' &&
        typeof record.recordedAt === 'string' &&
        record.snapshot &&
        typeof record.snapshot === 'object' &&
        typeof record.snapshot.entityType === 'string'
    );
  });
  await localDatabase.localVersions.bulkPut(valid);
}

export function getChangedSyncRecordKeys(before: AppState, after: AppState): Set<string> {
  const hashes = (state: AppState) =>
    new Map(
      createSyncRecords(state).map((record) => [
        `${record.entityType}:${record.clientId}`,
        JSON.stringify({ ...record, clientUpdatedAt: undefined }),
      ])
    );
  const oldRecords = hashes(before);
  const newRecords = hashes(after);
  const changed = new Set<string>();
  for (const [key, hash] of newRecords) {
    if (oldRecords.get(key) !== hash) changed.add(key);
  }
  const previousPapers = new Map(before.papers.map((paper) => [paper.id, paper.imageDataUrl]));
  for (const paper of after.papers) {
    if (previousPapers.get(paper.id) !== paper.imageDataUrl) changed.add(`score:${paper.id}`);
  }
  return changed;
}

export function mergeRemoteRecords(
  state: AppState,
  records: Array<Record<string, unknown>>,
  protectedKeys = new Set<string>()
): AppState {
  const next: AppState = {
    ...state,
    classes: state.classes.map((cls) => ({ ...cls, students: [...cls.students] })),
    exams: [...state.exams],
    papers: [...state.papers],
    activities: [...state.activities],
  };

  for (const remote of records) {
    const type = String(remote.entity_type);
    const clientId = String(remote.client_id);
    if (protectedKeys.has(`${type}:${clientId}`)) continue;
    const classId = String(remote.class_id);
    const studentId = typeof remote.student_id === 'string' ? remote.student_id : undefined;
    const payload = remote.payload as Record<string, unknown>;
    const archived = remote.is_active === false;

    if (type === 'class') {
      const classRecord = { ...payload, id: clientId, is_active: !archived, archived_at: archived ? String(remote.archived_at || '') : undefined } as unknown as ClassGroup;
      const existing = next.classes.find((cls) => cls.id === clientId);
      if (existing) Object.assign(existing, classRecord, { students: existing.students });
      else next.classes.push({ ...classRecord, students: [] });
    } else if (type === 'student') {
      const cls = next.classes.find((candidate) => candidate.id === classId);
      if (!cls) continue;
      const student = { ...payload, id: clientId, is_active: !archived, archived_at: archived ? String(remote.archived_at || '') : undefined } as ClassGroup['students'][number];
      const index = cls.students.findIndex((candidate) => candidate.id === clientId);
      if (index >= 0) cls.students[index] = student;
      else cls.students.push(student);
    } else if (type === 'exam') {
      const exam = { ...payload, id: clientId, classId, is_active: !archived, archived_at: archived ? String(remote.archived_at || '') : undefined } as unknown as Exam;
      const index = next.exams.findIndex((candidate) => candidate.id === clientId);
      if (index >= 0) next.exams[index] = exam;
      else next.exams.push(exam);
    } else if (type === 'score' && payload.kind === 'paper') {
      const paper = { ...payload, id: clientId, is_active: !archived, archived_at: archived ? String(remote.archived_at || '') : undefined } as unknown as ScannedPaper;
      const index = next.papers.findIndex((candidate) => candidate.id === clientId);
      if (index >= 0) next.papers[index] = { ...paper, imageDataUrl: next.papers[index].imageDataUrl };
      else next.papers.push(paper);
    } else if (type === 'activity') {
      const activity = { ...payload, id: clientId, classId, is_active: !archived, archived_at: archived ? String(remote.archived_at || '') : undefined } as unknown as ManualActivity;
      const index = next.activities.findIndex((candidate) => candidate.id === clientId);
      if (index >= 0) next.activities[index] = { ...activity, scores: next.activities[index].scores };
      else next.activities.push({ ...activity, scores: {} });
    } else if (type === 'score' && payload.kind === 'activity' && studentId) {
      const activityId = String(payload.activityId || '');
      const activity = next.activities.find((candidate) => candidate.id === activityId);
      if (activity) activity.scores[studentId] = Number(payload.score);
    }
  }
  return next;
}
