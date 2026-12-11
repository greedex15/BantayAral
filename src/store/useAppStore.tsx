import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppSettings,
  AppState,
  ClassGroup,
  Exam,
  ManualActivity,
  ScannedPaper,
  SubjectGradeConfig,
} from '../types';
import { buildPaperRecord } from '../lib/omrEngine';
import { createSeedState } from './seedData';
import {
  applySyncResultIfStateUnchanged,
  clearSyncFingerprints,
  createSyncRecords,
  getChangedSyncRecordKeys,
  getSyncQueueCount,
  getLocalRecordVersions,
  importLocalRecordVersions,
  isValidAppState,
  loadPersistedAppState,
  mergeRemoteRecords,
  persistAppState,
  recordLastSync,
  readLegacyAppState,
  setSyncJustification,
} from '../lib/localDatabase';
import { decryptBackup, encryptBackup } from '../lib/backupCrypto';
import { syncGoogleDriveSnapshot } from '../lib/googleDriveSync';
import {
  hasSchoolSyncSession,
  SCHOOL_SESSION_CHANGED_EVENT,
  syncSchoolServer,
} from '../lib/schoolSync';

interface AppContextValue {
  state: AppState;
  ready: boolean;
  storageError: string;
  clearStorageError: () => void;
  pendingSyncCount: number;
  isSyncing: boolean;
  hasSchoolSession: boolean;
  isLocked: boolean;
  unlockWithPin: (pin: string) => boolean;
  unlockWithRecovery: (code: string) => boolean;
  lockApp: () => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  addClass: (cls: ClassGroup) => void;
  updateClass: (cls: ClassGroup) => void;
  deleteClass: (classId: string) => void;
  addExam: (exam: Exam) => void;
  updateExam: (exam: Exam) => void;
  deleteExam: (examId: string) => void;
  upsertScannedPaper: (paper: ScannedPaper) => void;
  deletePaper: (paperId: string) => void;
  updatePaperOverride: (
    paperId: string,
    itemNo: number,
    selected: string[],
    studentNo?: string,
    setVal?: 'A' | 'B' | 'C' | 'D'
  ) => void;
  addActivity: (act: ManualActivity) => void;
  updateActivityScores: (
    actId: string,
    scores: Record<string, number | null>,
    justification?: string
  ) => void;
  deleteActivity: (actId: string) => void;
  setSubjectConfig: (key: string, cfg: SubjectGradeConfig) => void;
  exportBackupJson: () => string;
  importBackupJson: (jsonText: string) => { ok: boolean; error?: string };
  exportEncryptedBackup: (passphrase: string) => Promise<string>;
  importEncryptedBackup: (jsonText: string, passphrase: string) => Promise<{ ok: boolean; error?: string }>;
  syncNow: (email: string, password: string, passphrase: string) => Promise<void>;
  resetDemoData: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function storageFailureMessage(error: unknown): string {
  if (error instanceof DOMException && error.name === 'QuotaExceededError') {
    return 'Browser storage is full. Your existing records were preserved; export an encrypted backup and review browser storage before adding more data.';
  }
  return error instanceof Error ? error.message : 'Could not save local data.';
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<AppState>(createSeedState);
  const stateRef = useRef(state);
  stateRef.current = state;
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState('');
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [hasSchoolSession, setHasSchoolSession] = useState(
    () => hasSchoolSyncSession(state.settings.schoolServerUrl)
  );
  const drivePassphrase = useRef('');
  const lastDriveSyncState = useRef<AppState | null>(null);
  const lastSchoolSyncState = useRef<AppState | null>(null);
  const retryDriveSyncAt = useRef(0);
  const syncRetryAttempt = useRef(0);
  const scheduleSyncRetry = () => {
    const delay = Math.min(300_000, 1000 * (2 ** syncRetryAttempt.current)) +
      Math.floor(Math.random() * 9000) + 1000;
    syncRetryAttempt.current = Math.min(syncRetryAttempt.current + 1, 8);
    retryDriveSyncAt.current = Date.now() + delay;
  };

  useEffect(() => {
    let cancelled = false;
    const hydrate = async () => {
      try {
        if (navigator.storage?.persist) await navigator.storage.persist().catch(() => false);
        const persisted = await loadPersistedAppState();
        const legacy = persisted ? undefined : readLegacyAppState();
        const initial = persisted || legacy || createSeedState();
        await persistAppState(initial, initial.settings.storageMode !== 'local');
        if (legacy) {
          try {
            localStorage.removeItem('bantayaral_web_state_v1');
            localStorage.removeItem(['check', 'mo_web_state_v1'].join(''));
          } catch (error) {
            console.warn('The legacy browser copy could not be cleared after its IndexedDB migration.', error);
          }
        }
        if (cancelled) return;
        setState(initial);
        setIsLocked(Boolean(initial.settings.pinEnabled && initial.settings.pinHash));
        setPendingSyncCount(await getSyncQueueCount());
        setReady(true);
      } catch (error) {
        if (!cancelled) {
          setStorageError(storageFailureMessage(error));
        }
      }
    };
    void hydrate();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const refreshSchoolSession = () => {
      setHasSchoolSession(hasSchoolSyncSession(stateRef.current.settings.schoolServerUrl));
    };
    window.addEventListener(SCHOOL_SESSION_CHANGED_EVENT, refreshSchoolSession);
    refreshSchoolSession();
    return () => window.removeEventListener(SCHOOL_SESSION_CHANGED_EVENT, refreshSchoolSession);
  }, []);

  useEffect(() => {
    setHasSchoolSession(hasSchoolSyncSession(state.settings.schoolServerUrl));
  }, [state.settings.schoolServerUrl]);

  useEffect(() => {
    if (!ready) return;
    persistAppState(state, state.settings.storageMode !== 'local')
      .then(getSyncQueueCount)
      .then(setPendingSyncCount)
      .catch((error: unknown) => {
        setStorageError(storageFailureMessage(error));
      });
  }, [state, ready]);

  useEffect(() => {
    if (state.settings.storageMode !== 'drive') {
      drivePassphrase.current = '';
      lastDriveSyncState.current = null;
      return;
    }
    if (!ready || isSyncing || !drivePassphrase.current) return;
    if (state === lastDriveSyncState.current) return;

    const delay = Math.max(1000, retryDriveSyncAt.current - Date.now());
    const timer = window.setTimeout(() => {
      setIsSyncing(true);
      void syncGoogleDriveSnapshot(
        state.settings.googleClientId || '',
        drivePassphrase.current,
        state,
        mergeDriveAppStates
      )
        .then(async (result) => {
          const latest = stateRef.current;
          const changedKeys = getChangedSyncRecordKeys(state, latest);
          const merged = mergeDriveAppStates(latest, result.state, changedKeys);
          const nextState = {
            ...merged,
            settings: { ...latest.settings, lastSyncedAt: result.syncedAt },
          };
          await persistSyncState(latest, nextState, true);
          lastDriveSyncState.current = changedKeys.size ? state : nextState;
          setState(nextState);
          setPendingSyncCount(await getSyncQueueCount());
          retryDriveSyncAt.current = 0;
          syncRetryAttempt.current = 0;
          setStorageError('');
        })
        .catch((error: unknown) => {
          scheduleSyncRetry();
          setStorageError(error instanceof Error ? `Working offline — changes queued. ${error.message}` : 'Working offline — changes queued.');
        })
        .finally(() => setIsSyncing(false));
    }, delay);
    return () => window.clearTimeout(timer);
  }, [state, ready, isSyncing]);

  useEffect(() => {
    if (state.settings.storageMode !== 'school') {
      lastSchoolSyncState.current = null;
      return;
    }
    if (!ready || isSyncing || !hasSchoolSession) return;
    if (state === lastSchoolSyncState.current) return;

    const delay = Math.max(1000, retryDriveSyncAt.current - Date.now());
    const timer = window.setTimeout(() => {
      setIsSyncing(true);
      void syncSchoolServer(state.settings, state, '', '')
        .then(async (result) => {
          const latest = stateRef.current;
          const changedKeys = getChangedSyncRecordKeys(state, latest);
          const nextState = {
            ...mergeRemoteRecords(latest, result.records, changedKeys),
            settings: { ...latest.settings, lastSyncedAt: result.syncedAt },
          };
          await persistSyncState(latest, nextState);
          await recordLastSync(result.syncedAt);
          lastSchoolSyncState.current = changedKeys.size ? state : nextState;
          setState(nextState);
          setPendingSyncCount(await getSyncQueueCount());
          retryDriveSyncAt.current = 0;
          syncRetryAttempt.current = 0;
          setStorageError('');
        })
        .catch((error: unknown) => {
          scheduleSyncRetry();
          setStorageError(error instanceof Error ? `Working offline — changes queued. ${error.message}` : 'Working offline — changes queued.');
        })
        .finally(() => setIsSyncing(false));
    }, delay);
    return () => window.clearTimeout(timer);
  }, [state, ready, isSyncing, hasSchoolSession]);

  const unlockWithPin = (pin: string) => {
    if (btoa(pin) === state.settings.pinHash) {
      setIsLocked(false);
      return true;
    }
    return false;
  };

  const unlockWithRecovery = (code: string) => {
    if (code.trim().toUpperCase() === state.settings.recoveryCode.toUpperCase()) {
      setState((prev) => ({
        ...prev,
        settings: { ...prev.settings, pinEnabled: false, pinHash: '' },
      }));
      setIsLocked(false);
      return true;
    }
    return false;
  };

  const lockApp = () => {
    if (state.settings.pinEnabled && state.settings.pinHash) {
      setIsLocked(true);
    }
  };

  const updateSettings = (patch: Partial<AppSettings>) => {
    const changedSyncMode =
      patch.storageMode !== undefined && patch.storageMode !== state.settings.storageMode;
    const apply = () => {
      setState((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
    };
    if (changedSyncMode && patch.storageMode !== 'local') {
      clearSyncFingerprints().then(apply).catch((error: unknown) => {
        setStorageError(error instanceof Error ? error.message : 'Could not prepare sync queue.');
      });
    } else {
      apply();
    }
  };

  const addClass = (cls: ClassGroup) => {
    setState((prev) => ({ ...prev, classes: [cls, ...prev.classes] }));
  };

  const updateClass = (cls: ClassGroup) => {
    setState((prev) => ({
      ...prev,
      classes: prev.classes.map((c) => (c.id === cls.id ? cls : c)),
    }));
  };

  const deleteClass = (classId: string) => {
    const archivedAt = new Date().toISOString();
    setState((prev) => {
      const examIds = new Set(prev.exams.filter((exam) => exam.classId === classId).map((exam) => exam.id));
      return {
        ...prev,
        classes: prev.classes.map((cls) =>
          cls.id === classId
            ? {
                ...cls,
                is_active: false,
                archived_at: archivedAt,
                students: cls.students.map((student) => ({
                  ...student,
                  is_active: false,
                  archived_at: archivedAt,
                })),
              }
            : cls
        ),
        exams: prev.exams.map((exam) =>
          examIds.has(exam.id) ? { ...exam, is_active: false, archived_at: archivedAt } : exam
        ),
        papers: prev.papers.map((paper) =>
          examIds.has(paper.examId) ? { ...paper, is_active: false, archived_at: archivedAt } : paper
        ),
        activities: prev.activities.map((activity) =>
          activity.classId === classId
            ? { ...activity, is_active: false, archived_at: archivedAt }
            : activity
        ),
      };
    });
  };

  const addExam = (exam: Exam) => {
    setState((prev) => ({ ...prev, exams: [exam, ...prev.exams] }));
  };

  const updateExam = (exam: Exam) => {
    setState((prev) => {
      // Automatically regrade all papers for this exam whenever key/settings change!
      const nextPapers = prev.papers.map((p) => {
        if (p.examId !== exam.id) return p;
        return buildPaperRecord(
          exam,
          {
            studentNo: p.studentNo,
            set: p.set,
            items: p.items,
            annotatedDataUrl: p.imageDataUrl || '',
          },
          p.id
        );
      });

      return {
        ...prev,
        exams: prev.exams.map((e) => (e.id === exam.id ? exam : e)),
        papers: nextPapers,
      };
    });
  };

  const deleteExam = (examId: string) => {
    const archivedAt = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      exams: prev.exams.map((exam) =>
        exam.id === examId ? { ...exam, is_active: false, archived_at: archivedAt } : exam
      ),
      papers: prev.papers.map((paper) =>
        paper.examId === examId ? { ...paper, is_active: false, archived_at: archivedAt } : paper
      ),
    }));
  };

  const upsertScannedPaper = (paper: ScannedPaper) => {
    setState((prev) => {
      // Replace existing paper if same exam + non-empty studentNo
      const existingIdx = paper.studentNo
        ? prev.papers.findIndex(
            (p) => p.examId === paper.examId && p.studentNo === paper.studentNo
          )
        : -1;
      if (existingIdx >= 0) {
        const next = [...prev.papers];
        next[existingIdx] = { ...paper, id: prev.papers[existingIdx].id };
        return { ...prev, papers: next };
      }
      return { ...prev, papers: [paper, ...prev.papers] };
    });
  };

  const deletePaper = (paperId: string) => {
    const archivedAt = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      papers: prev.papers.map((paper) =>
        paper.id === paperId ? { ...paper, is_active: false, archived_at: archivedAt } : paper
      ),
    }));
  };

  const updatePaperOverride = (
    paperId: string,
    itemNo: number,
    selected: string[],
    studentNo?: string,
    setVal?: 'A' | 'B' | 'C' | 'D'
  ) => {
    setState((prev) => {
      const target = prev.papers.find((p) => p.id === paperId);
      if (!target) return prev;
      const exam = prev.exams.find((e) => e.id === target.examId);
      if (!exam) return prev;

      const updatedItems = target.items.map((it) =>
        it.item === itemNo
          ? {
              ...it,
              manualOverride: selected,
              status: 'ok' as const,
            }
          : it
      );

      const rebuilt = buildPaperRecord(
        exam,
        {
          studentNo: studentNo ?? target.studentNo,
          set: setVal ?? target.set,
          items: updatedItems,
          annotatedDataUrl: target.imageDataUrl || '',
        },
        target.id
      );

      return {
        ...prev,
        papers: prev.papers.map((p) => (p.id === paperId ? rebuilt : p)),
      };
    });
  };

  const addActivity = (act: ManualActivity) => {
    setState((prev) => ({ ...prev, activities: [...prev.activities, act] }));
  };

  const updateActivityScores = (
    actId: string,
    scores: Record<string, number | null>,
    justification = ''
  ) => {
    const activity = stateRef.current.activities.find((item) => item.id === actId);
    const changedStudentIds = Object.keys(scores).filter(
      (studentId) => activity?.scores[studentId] !== scores[studentId]
    );
    const save = async () => {
      if (stateRef.current.settings.storageMode === 'school') {
        await Promise.all(changedStudentIds.map((studentId) =>
          setSyncJustification('score', `${actId}:score:${studentId}`, justification)
        ));
      }
      setState((prev) => ({
        ...prev,
        activities: prev.activities.map((item) => (item.id === actId ? { ...item, scores } : item)),
      }));
    };
    void save().catch((error: unknown) => {
      setStorageError(error instanceof Error ? error.message : 'Could not save score edit details.');
    });
  };

  const deleteActivity = (actId: string) => {
    const archivedAt = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      activities: prev.activities.map((activity) =>
        activity.id === actId
          ? { ...activity, is_active: false, archived_at: archivedAt }
          : activity
      ),
    }));
  };

  const setSubjectConfig = (key: string, cfg: SubjectGradeConfig) => {
    setState((prev) => ({
      ...prev,
      subjectConfigs: { ...prev.subjectConfigs, [key]: cfg },
    }));
  };

  const exportBackupJson = () => JSON.stringify(state, null, 2);

  const importBackupJson = (jsonText: string) => {
    try {
      const parsed: unknown = JSON.parse(jsonText);
      if (!isValidAppState(parsed)) {
        return { ok: false, error: 'Invalid BantayAral backup format.' };
      }
      setState((current) => mergeAppStates(current, parsed));
      return { ok: true };
    } catch {
      return { ok: false, error: 'Could not parse JSON backup file.' };
    }
  };

  const exportEncryptedBackup = async (passphrase: string) => {
    const backup = {
      format: 'BantayAral backup',
      version: 2,
      state,
      localVersions: await getLocalRecordVersions(),
    };
    return encryptBackup(JSON.stringify(backup), passphrase);
  };

  const importEncryptedBackup = async (jsonText: string, passphrase: string) => {
    try {
      const cleartext = await decryptBackup(jsonText, passphrase);
      const parsed: unknown = JSON.parse(cleartext);
      if (isValidAppState(parsed)) return importBackupJson(cleartext);
      if (!parsed || typeof parsed !== 'object') {
        return { ok: false, error: 'Invalid BantayAral backup format.' };
      }
      const backup = parsed as { format?: string; version?: number; state?: unknown; localVersions?: unknown[] };
      if (backup.format !== 'BantayAral backup' || backup.version !== 2 || !isValidAppState(backup.state)) {
        return { ok: false, error: 'Invalid BantayAral backup format.' };
      }
      if (backup.localVersions) await importLocalRecordVersions(backup.localVersions);
      setState((current) => mergeAppStates(current, backup.state as AppState));
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : 'Could not decrypt backup.',
      };
    }
  };

  const syncNow = async (email: string, password: string, passphrase: string) => {
    if (isSyncing) return;
    setIsSyncing(true);
    try {
      const snapshot = stateRef.current;
      if (state.settings.storageMode === 'school') {
        const result = await syncSchoolServer(snapshot.settings, snapshot, email, password);
        const latest = stateRef.current;
        const changedKeys = getChangedSyncRecordKeys(snapshot, latest);
        const nextState = {
          ...mergeRemoteRecords(latest, result.records, changedKeys),
          settings: { ...latest.settings, lastSyncedAt: result.syncedAt },
        };
        await persistSyncState(latest, nextState);
        await recordLastSync(result.syncedAt);
        lastSchoolSyncState.current = changedKeys.size ? snapshot : nextState;
        setState(nextState);
        setPendingSyncCount(await getSyncQueueCount());
      } else if (state.settings.storageMode === 'drive') {
        const result = await syncGoogleDriveSnapshot(
          snapshot.settings.googleClientId || '',
          passphrase,
          snapshot,
          mergeDriveAppStates
        );
        const latest = stateRef.current;
        const changedKeys = getChangedSyncRecordKeys(snapshot, latest);
        const merged = mergeDriveAppStates(latest, result.state, changedKeys);
        const nextState = {
          ...merged,
          settings: { ...latest.settings, lastSyncedAt: result.syncedAt },
        };
        await persistSyncState(latest, nextState, true);
        drivePassphrase.current = passphrase;
        lastDriveSyncState.current = changedKeys.size ? snapshot : nextState;
        setState(nextState);
        setPendingSyncCount(await getSyncQueueCount());
      } else {
        throw new Error('Choose Google Drive or School Server to sync data.');
      }
      setStorageError('');
    } finally {
      setIsSyncing(false);
    }
  };

  const resetDemoData = () => {
    setState((current) => mergeAppStates(createSeedState(), current));
  };

  const visibleState = useMemo<AppState>(
    () => ({
      ...state,
      classes: state.classes
        .filter((cls) => cls.is_active !== false)
        .map((cls) => ({
          ...cls,
          students: cls.students.filter((student) => student.is_active !== false),
        })),
      exams: state.exams.filter((exam) => exam.is_active !== false),
      papers: state.papers.filter((paper) => paper.is_active !== false),
      activities: state.activities.filter((activity) => activity.is_active !== false),
    }),
    [state]
  );

  return (
    <AppContext.Provider
      value={{
        state: visibleState,
        ready,
        storageError,
        clearStorageError: () => setStorageError(''),
        pendingSyncCount,
        isSyncing,
        hasSchoolSession,
        isLocked,
        unlockWithPin,
        unlockWithRecovery,
        lockApp,
        updateSettings,
        addClass,
        updateClass,
        deleteClass,
        addExam,
        updateExam,
        deleteExam,
        upsertScannedPaper,
        deletePaper,
        updatePaperOverride,
        addActivity,
        updateActivityScores,
        deleteActivity,
        setSubjectConfig,
        exportBackupJson,
        importBackupJson,
        exportEncryptedBackup,
        importEncryptedBackup,
        syncNow,
        resetDemoData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

function mergeById<T extends { id: string }>(current: T[], incoming: T[]): T[] {
  const merged = new Map(current.map((item) => [item.id, item]));
  for (const item of incoming) merged.set(item.id, item);
  return [...merged.values()];
}

function mergeAppStates(current: AppState, incoming: AppState): AppState {
  const classes = mergeById(current.classes, incoming.classes).map((cls) => {
    const previous = current.classes.find((candidate) => candidate.id === cls.id);
    const imported = incoming.classes.find((candidate) => candidate.id === cls.id);
    return {
      ...cls,
      students: mergeById(previous?.students || [], imported?.students || []),
    };
  });
  return {
    ...current,
    ...incoming,
    classes,
    exams: mergeById(current.exams, incoming.exams),
    papers: mergeById(current.papers, incoming.papers),
    activities: mergeById(current.activities, incoming.activities),
    subjectConfigs: { ...current.subjectConfigs, ...incoming.subjectConfigs },
  };
}

function mergeDriveAppStates(
  current: AppState,
  incoming: AppState,
  protectedKeys = new Set<string>()
): AppState {
  return mergeDriveRecords(current, incoming, protectedKeys);
}

function mergeDriveRecords(
  current: AppState,
  incoming: AppState,
  protectedKeys = new Set<string>()
): AppState {
  const records = createSyncRecords(incoming).map((record) => ({
    entity_type: record.entityType,
    client_id: record.clientId,
    class_id: record.classId,
    student_id: record.studentId,
    payload: record.payload,
    is_active: record.isActive,
  }));
  const merged = mergeRemoteRecords(current, records, protectedKeys);
  const hasLocalGradeChanges = [...protectedKeys].some((key) => key.startsWith('grade:'));
  for (const paper of incoming.papers) {
    if (protectedKeys.has(`score:${paper.id}`)) continue;
    const target = merged.papers.find((candidate) => candidate.id === paper.id);
    if (target && paper.imageDataUrl) target.imageDataUrl = paper.imageDataUrl;
  }
  return {
    ...merged,
    subjectConfigs: hasLocalGradeChanges ? current.subjectConfigs : incoming.subjectConfigs,
    settings: current.settings,
  };
}

async function persistSyncState(
  before: AppState,
  syncedState: AppState,
  clearQueue = false
): Promise<void> {
  const saved = await applySyncResultIfStateUnchanged(before, syncedState, clearQueue);
  if (!saved) {
    await persistAppState(syncedState, syncedState.settings.storageMode !== 'local');
  }
}

export function useAppStore() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppStore must be used inside AppProvider');
  return ctx;
}
