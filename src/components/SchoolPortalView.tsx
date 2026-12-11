import React, { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Archive,
  BookOpen,
  Camera,
  CalendarDays,
  Check,
  Cloud,
  ClipboardCheck,
  Eye,
  EyeOff,
  GraduationCap,
  History,
  ImagePlus,
  Plus,
  School,
  ShieldAlert,
  UserRound,
  Users,
  CheckCircle2,
} from 'lucide-react';
import {
  AppSettings,
  ClassGroup,
  Exam,
  ManualActivity,
  ScannedPaper,
  SubjectGradeConfig,
} from '../types';
import { computeTermGrades, DEFAULT_SUBJECT_CONFIG } from '../lib/deped';
import {
  loginSchoolServer,
  logoutSchoolServer,
  requestSchoolPasswordReset,
  schoolServerRequest,
  SCHOOL_SESSION_CHANGED_EVENT,
  submitSchoolPasswordReset,
  uploadSchoolAvatar,
  SchoolAuthUser,
} from '../lib/schoolSync';
import type { LoginPortalKind } from './LoginPortalView';
import { TurnstileField } from './TurnstileField';

type PortalRole = 'superAdmin' | 'admin' | 'teacher' | 'coUser' | 'student';
const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY?.trim() || '';
const passwordPolicyChecks = (password: string) => [
  { label: 'At least 8 characters', satisfied: password.length >= 8 },
  { label: 'One uppercase letter (A–Z)', satisfied: /[A-Z]/.test(password) },
  { label: 'One lowercase letter (a–z)', satisfied: /[a-z]/.test(password) },
  { label: 'One number (0–9)', satisfied: /[0-9]/.test(password) },
  { label: 'One special character', satisfied: /[^A-Za-z0-9]/.test(password) },
  { label: '72 UTF-8 bytes or fewer', satisfied: new TextEncoder().encode(password).length <= 72 },
];

const isPasswordPolicySatisfied = (password: string) =>
  passwordPolicyChecks(password).every((check) => check.satisfied);

const PasswordStrengthChecklist: React.FC<{ password: string }> = ({ password }) => (
  <ul aria-label="Password requirements" aria-live="polite" className="mt-2 grid gap-1 text-[11px] sm:grid-cols-2">
    {passwordPolicyChecks(password).map(({ label, satisfied }) => (
      <li key={label} className={satisfied ? 'font-semibold text-emerald-800' : 'text-slate-600'}>
        <span aria-hidden="true">{satisfied ? '✓' : '○'}</span> {label}
      </li>
    ))}
  </ul>
);
type AttendanceStatus = 'Present' | 'Late' | 'Absent' | 'Excused';
type PortalPage = 'dashboard' | 'accounts' | 'attendance' | 'scorebook' | 'supervision' | 'approvals' | 'audit' | 'records';

interface DemoAccount {
  id: string;
  name: string;
  email: string;
  role: PortalRole;
  active: boolean;
  classId?: string;
  studentId?: string;
  supervisorId?: string;
  archivedAt?: string;
  archiveReason?: string;
  hasAvatar?: boolean;
  avatarVersion?: number;
}

interface AttendanceRecord {
  id: string;
  classId: string;
  studentId: string;
  subject: string;
  date: string;
  slot: string;
  status: AttendanceStatus;
  recordedBy: string;
  recordedById?: string;
  approved: boolean;
  approvedBy?: string;
}

interface AuditEntry {
  id: string;
  at: string;
  actor: string;
  action: string;
}

interface ApprovalEntry {
  id: string;
  entity_type: string;
  client_id: string;
  class_id: string;
  student_id: string | null;
  before_snapshot: Record<string, unknown>;
  proposed_record: Record<string, unknown>;
  edited_by: string;
  submitted_at: string;
  justification: string;
  status: string;
  editor_name: string;
  review_reason?: string | null;
}

interface PortalDemoState {
  accounts: DemoAccount[];
  attendance: AttendanceRecord[];
  audit: AuditEntry[];
}

interface SchoolPortalViewProps {
  loginPortal: LoginPortalKind;
  authenticatedUser: SchoolAuthUser | null;
  classes: ClassGroup[];
  exams: Exam[];
  papers: ScannedPaper[];
  activities: ManualActivity[];
  subjectConfigs: Record<string, SubjectGradeConfig>;
  settings: AppSettings;
  pendingSyncCount: number;
  onOpenStorageSettings: () => void;
  onAuthenticated: (user: SchoolAuthUser) => void;
  onSignedOut: () => void;
  onEnterWorkspace: () => void;
  onUpdateActivityScores: (
    activityId: string,
    scores: Record<string, number | null>,
    justification?: string
  ) => void;
  onExitPortal: () => void;
}

const STORAGE_KEY = 'bantayaral_school_portal_demo_v1';
const LEGACY_STORAGE_KEY = ['check', 'mo_school_portal_demo_v1'].join('');
const ROLE_LABELS: Record<PortalRole, string> = {
  superAdmin: 'Super Admin',
  admin: 'Admin / Principal',
  teacher: 'Teacher',
  coUser: 'Co-User / OJT',
  student: 'Student',
};
const ATTENDANCE_STATUSES: AttendanceStatus[] = ['Present', 'Late', 'Absent', 'Excused'];
const SUBJECT_SCHEDULE: Record<string, { days: string; dates: string; time: string; room: string }> = {
  'Science 6': { days: 'Mon, Wed, Fri', dates: 'Dec 1–19, 2026', time: '8:00–8:50 AM', room: 'Room 6' },
  'Math 6': { days: 'Tue, Thu', dates: 'Dec 1–19, 2026', time: '9:00–9:50 AM', room: 'Room 6' },
};

function localDateOffset(offset: number): string {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return date.toISOString().slice(0, 10);
}

function makeInitialState(classes: ClassGroup[]): PortalDemoState {
  const defaultClass = classes[0];
  const teacherId = 'portal_teacher';
  const attendance: AttendanceRecord[] = [];
  for (const cls of classes) {
    for (const [index, student] of cls.students.entries()) {
      attendance.push({
        id: `attendance_seed_${cls.id}_${student.id}`,
        classId: cls.id,
        studentId: student.id,
        subject: cls.subjects[0] || 'General',
        date: localDateOffset(-1),
        slot: '8:00–8:50 AM',
        status: index === 1 ? 'Late' : 'Present',
        recordedBy: 'Ma. Elena Santos',
        recordedById: teacherId,
        approved: true,
        approvedBy: 'Ma. Elena Santos',
      });
    }
  }

  return {
    accounts: [],
    attendance,
    audit: [
      { id: 'audit_seed_1', at: new Date().toISOString(), actor: 'System', action: 'Demo school portal initialized' },
    ],
  };
}

function loadDemoState(classes: ClassGroup[]): PortalDemoState {
  for (const key of [STORAGE_KEY, LEGACY_STORAGE_KEY]) {
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as PortalDemoState;
        if (Array.isArray(parsed.attendance) && Array.isArray(parsed.audit)) {
          return {
            accounts: [],
            attendance: parsed.attendance,
            audit: [],
          };
        }
      }
    } catch {
      // Try the previous storage key before initializing demo records.
    }
  }
  return makeInitialState(classes);
}

function portalAccountFromAuth(user: SchoolAuthUser): DemoAccount {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    active: true,
    classId: user.classIds[0],
    studentId: user.studentId,
    supervisorId: user.supervisorUserId,
  };
}

function portalAccountFromApi(user: Record<string, unknown>): DemoAccount {
  const role = ['student', 'teacher', 'coUser', 'admin', 'superAdmin'].includes(String(user.role))
    ? user.role as PortalRole
    : 'student';
  return {
    id: String(user.id),
    name: String(user.name),
    email: String(user.email),
    role,
    active: user.is_active === true,
    classId: Array.isArray(user.class_ids) ? String(user.class_ids[0] || '') : undefined,
    studentId: typeof user.student_id === 'string' ? user.student_id : undefined,
    supervisorId: typeof user.supervisor_user_id === 'string' ? user.supervisor_user_id : undefined,
    archivedAt: typeof user.archived_at === 'string' ? user.archived_at : undefined,
    hasAvatar: user.has_avatar === true,
  };
}

function makeId(_prefix: string): string {
  return globalThis.crypto.randomUUID();
}

async function compressAvatarPhoto(file: Blob): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
    throw new Error('Choose a JPEG, PNG, or WebP photo under 5 MB.');
  }
  const bitmap = await createImageBitmap(file);
  try {
    const side = Math.min(bitmap.width, bitmap.height);
    if (!side) throw new Error('This image has invalid dimensions.');
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Photo compression is unavailable in this browser.');
    context.drawImage(
      bitmap,
      (bitmap.width - side) / 2,
      (bitmap.height - side) / 2,
      side,
      side,
      0,
      0,
      256,
      256
    );
    for (const quality of [0.82, 0.72, 0.62, 0.52, 0.42]) {
      const thumbnail = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/webp', quality)
      );
      if (thumbnail?.type === 'image/webp' && thumbnail.size <= 50 * 1024) {
        const data = new Uint8Array(await thumbnail.arrayBuffer());
        let binary = '';
        for (let offset = 0; offset < data.length; offset += 0x8000) {
          binary += String.fromCharCode(...data.subarray(offset, offset + 0x8000));
        }
        return `data:image/webp;base64,${btoa(binary)}`;
      }
    }
    throw new Error('Could not compress this photo below 50 KB as WebP.');
  } finally {
    bitmap.close();
  }
}

const signedAvatarCache = new Map<string, { url: string; expiresAt: number }>();

const ProfileAvatar: React.FC<{
  account: DemoAccount;
  serverUrl: string;
}> = ({ account, serverUrl }) => {
  const [avatarUrl, setAvatarUrl] = useState('');
  useEffect(() => {
    if (!account.hasAvatar) {
      setAvatarUrl('');
      return;
    }
    let cancelled = false;
    const cached = signedAvatarCache.get(account.id);
    if (cached && cached.expiresAt > Date.now()) {
      signedAvatarCache.delete(account.id);
      signedAvatarCache.set(account.id, cached);
      setAvatarUrl(cached.url);
      return;
    }
    void schoolServerRequest<{ url: string; expiresIn: number }>(
      serverUrl,
      `/api/avatars/${encodeURIComponent(account.id)}`
    ).then((result) => {
      if (cancelled) return;
      signedAvatarCache.set(account.id, {
        url: result.url,
        expiresAt: Date.now() + Math.max(0, result.expiresIn - 15) * 1000,
      });
      while (signedAvatarCache.size > 50) {
        signedAvatarCache.delete(signedAvatarCache.keys().next().value!);
      }
      setAvatarUrl(result.url);
    }).catch((error: unknown) => {
      console.error(`Could not load the profile photo for ${account.id}.`, error);
    });
    return () => { cancelled = true; };
  }, [account.id, account.hasAvatar, account.avatarVersion, serverUrl]);

  const tone = account.role === 'student'
    ? 'bg-amber-700'
    : account.role === 'coUser'
      ? 'bg-violet-800'
      : account.role === 'admin'
        ? 'bg-rose-800'
        : account.role === 'superAdmin'
          ? 'bg-slate-900'
          : 'bg-blue-800';
  return avatarUrl
    ? <img loading="lazy" src={avatarUrl} alt={`${account.name} - ${ROLE_LABELS[account.role]}`} className="h-9 w-9 rounded-full object-cover" />
    : <span aria-label={`${account.name} - ${ROLE_LABELS[account.role]}`} className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white ${tone}`}>
        {account.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('')}
      </span>;
};

export const SchoolPortalView: React.FC<SchoolPortalViewProps> = ({
  loginPortal,
  authenticatedUser,
  classes,
  exams,
  papers,
  activities,
  subjectConfigs,
  settings,
  pendingSyncCount,
  onOpenStorageSettings,
  onAuthenticated,
  onSignedOut,
  onEnterWorkspace,
  onUpdateActivityScores,
  onExitPortal,
}) => {
  const [demo, setDemo] = useState<PortalDemoState>(() => {
    const initial = loadDemoState(classes);
    return authenticatedUser
      ? { ...initial, accounts: [portalAccountFromAuth(authenticatedUser)] }
      : initial;
  });
  const [currentAccountId, setCurrentAccountId] = useState(authenticatedUser?.id || '');
  const [page, setPage] = useState<PortalPage>('dashboard');
  const [accountPage, setAccountPage] = useState(0);
  const [attendancePage, setAttendancePage] = useState(0);
  const [selectedClassId, setSelectedClassId] = useState(classes[0]?.id || '');
  const [selectedSubject, setSelectedSubject] = useState(classes[0]?.subjects[0] || '');
  const [attendanceDate, setAttendanceDate] = useState(localDateOffset(0));
  const [attendanceJustification, setAttendanceJustification] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<string | null>(null);
  const [archiveReason, setArchiveReason] = useState('');
  const [passwordResetTarget, setPasswordResetTarget] = useState<string | null>(null);
  const [passwordResetValue, setPasswordResetValue] = useState('');
  const [notice, setNotice] = useState('');
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newAvatar, setNewAvatar] = useState('');
  const [avatarError, setAvatarError] = useState('');
  const [avatarCameraActive, setAvatarCameraActive] = useState(false);
  const avatarVideoRef = useRef<HTMLVideoElement | null>(null);
  const avatarStreamRef = useRef<MediaStream | null>(null);
  const [newRole, setNewRole] = useState<PortalRole>('teacher');
  const [newClassId, setNewClassId] = useState(classes[0]?.id || '');
  const [newStudentId, setNewStudentId] = useState('');
  const [newSupervisorId, setNewSupervisorId] = useState('');
  const [selectedActivityId, setSelectedActivityId] = useState('');
  const [scoreDraft, setScoreDraft] = useState<Record<string, string>>({});
  const [scoreJustification, setScoreJustification] = useState('');
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotMessage, setForgotMessage] = useState('');
  const [isRequestingReset, setIsRequestingReset] = useState(false);
  const [passwordResetToken, setPasswordResetToken] = useState(() =>
    typeof window === 'undefined'
      ? ''
      : new URLSearchParams(window.location.hash.slice(1)).get('resetToken') || ''
  );
  const [resetPassword, setResetPassword] = useState('');
  const [confirmResetPassword, setConfirmResetPassword] = useState('');
  const [isSavingReset, setIsSavingReset] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [turnstileError, setTurnstileError] = useState('');
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [approvals, setApprovals] = useState<ApprovalEntry[]>([]);
  const [approvalsNextOffset, setApprovalsNextOffset] = useState<number | null>(null);
  const [auditNextOffset, setAuditNextOffset] = useState<number | null>(null);
  const [approvalReasons, setApprovalReasons] = useState<Record<string, string>>({});
  const [approvalError, setApprovalError] = useState('');
  const restoredAccountId = useRef('');

  const stopAvatarCamera = () => {
    avatarStreamRef.current?.getTracks().forEach((track) => track.stop());
    avatarStreamRef.current = null;
    setAvatarCameraActive(false);
  };

  useEffect(() => () => {
    avatarStreamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  useEffect(() => {
    const refreshResetToken = () => {
      setPasswordResetToken(new URLSearchParams(window.location.hash.slice(1)).get('resetToken') || '');
    };
    window.addEventListener('hashchange', refreshResetToken);
    return () => window.removeEventListener('hashchange', refreshResetToken);
  }, []);

  useEffect(() => {
    signedAvatarCache.clear();
    const clearAvatarCache = () => signedAvatarCache.clear();
    window.addEventListener(SCHOOL_SESSION_CHANGED_EVENT, clearAvatarCache);
    return () => window.removeEventListener(SCHOOL_SESSION_CHANGED_EVENT, clearAvatarCache);
  }, []);

  useEffect(() => {
    if (avatarCameraActive && avatarVideoRef.current && avatarStreamRef.current) {
      avatarVideoRef.current.srcObject = avatarStreamRef.current;
    }
  }, [avatarCameraActive]);

  const startAvatarCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 640 } },
      });
      avatarStreamRef.current = stream;
      setAvatarError('');
      setAvatarCameraActive(true);
    } catch (error) {
      setAvatarError(error instanceof Error ? `Camera unavailable: ${error.message}` : 'Camera permission is unavailable.');
    }
  };

  const captureAvatarPhoto = async () => {
    const video = avatarVideoRef.current;
    if (!video?.videoWidth || !video.videoHeight) {
      setAvatarError('Wait for the camera preview before capturing.');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext('2d');
    if (!context) {
      setAvatarError('Photo capture is unavailable in this browser.');
      return;
    }
    context.drawImage(video, 0, 0);
    try {
      const photo = await new Promise<Blob>((resolve, reject) => canvas.toBlob(
        (blob) => blob ? resolve(blob) : reject(new Error('Could not capture photo.')),
        'image/jpeg',
        0.85
      ));
      setNewAvatar(await compressAvatarPhoto(photo));
      setAvatarError('');
      stopAvatarCamera();
    } catch (error) {
      setAvatarError(error instanceof Error ? error.message : 'Could not compress the profile photo.');
    }
  };
  const acceptTurnstileToken = useCallback((token: string) => {
    setTurnstileToken(token);
    if (token) setTurnstileError('');
  }, []);
  const handleTurnstileError = useCallback(() => {
    setTurnstileToken('');
    setTurnstileError('Could not load the anti-abuse challenge. Check the connection and try again.');
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        accounts: [],
        attendance: demo.attendance,
        audit: [],
      }));
      localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch (error) {
      console.error('Could not save school portal demo data to this browser.', error);
      setNotice('Could not save this demo change in browser storage.');
    }
  }, [demo]);

  const currentAccount = demo.accounts.find(
    (account) => account.id === currentAccountId && account.active
  );
  const isAdmin = currentAccount?.role === 'admin' || currentAccount?.role === 'superAdmin';
  const isStudent = currentAccount?.role === 'student';
  const currentClassId = currentAccount?.role === 'teacher' || currentAccount?.role === 'coUser' || currentAccount?.role === 'student'
    ? currentAccount.classId || ''
    : selectedClassId;
  const activeClass = currentAccount?.role === 'teacher' || currentAccount?.role === 'coUser' || currentAccount?.role === 'student'
    ? classes.find((cls) => cls.id === currentClassId)
    : classes.find((cls) => cls.id === currentClassId) || classes[0];
  const activeStudent =
    activeClass?.students.find((student) => student.id === currentAccount?.studentId);

  const loadAccounts = async (serverUrl: string) => {
    const users: Record<string, unknown>[] = [];
    let offset = 0;
    let hasMore = true;
    while (hasMore) {
      const page = await schoolServerRequest<{
        users: Record<string, unknown>[];
        hasMore: boolean;
        nextOffset: number | null;
      }>(serverUrl, `/api/admin/users?limit=50&offset=${offset}`);
      users.push(...page.users);
      hasMore = page.hasMore;
      if (page.nextOffset === null) break;
      offset = page.nextOffset;
    }
    return users.map(portalAccountFromApi);
  };

  const loadApprovals = async (serverUrl: string, append = false) => {
    const offset = append ? approvalsNextOffset : null;
    const result = await schoolServerRequest<{
      approvals: ApprovalEntry[];
      nextOffset: number | null;
    }>(
      serverUrl,
      `/api/approvals?limit=50${offset === null ? '' : `&offset=${offset}`}`
    );
    setApprovals((current) => append ? [...current, ...result.approvals] : result.approvals);
    setApprovalsNextOffset(result.nextOffset);
  };

  const loadAttendance = async (serverUrl: string) => {
    const records: Record<string, unknown>[] = [];
    let offset = 0;
    let hasMore = true;
    while (hasMore) {
      const page = await schoolServerRequest<{
        records: Record<string, unknown>[];
        hasMore: boolean;
        nextOffset: number | null;
      }>(serverUrl, `/api/portal/attendance?limit=50&offset=${offset}`);
      records.push(...page.records);
      hasMore = page.hasMore;
      if (page.nextOffset === null) break;
      offset = page.nextOffset;
    }
    const attendance = records.flatMap((record): AttendanceRecord[] => {
      const payload = record.payload as Record<string, unknown>;
      const rawStatus = payload.attendanceStatus ?? payload.status;
      if (!ATTENDANCE_STATUSES.includes(rawStatus as AttendanceStatus)) return [];
      return [{
        id: String(record.client_id),
        classId: String(record.class_id),
        studentId: String(record.student_id),
        subject: String(payload.subject || ''),
        date: String(payload.date || ''),
        slot: String(payload.slot || 'Class session'),
        status: rawStatus as AttendanceStatus,
        recordedBy: String(record.created_by || 'School server'),
        recordedById: String(record.created_by || ''),
        approved: payload.status !== 'draft' || Boolean(record.approved_by),
        approvedBy: typeof record.approved_by === 'string' ? record.approved_by : undefined,
      }];
    });
    setDemo((previous) => ({ ...previous, attendance }));
  };

  const loadAudit = async (serverUrl: string, append = false) => {
    const offset = append ? auditNextOffset : null;
    const result = await schoolServerRequest<{
      entries: AuditEntry[];
      nextOffset: number | null;
    }>(serverUrl, `/api/admin/audit?limit=50${offset === null ? '' : `&offset=${offset}`}`);
    setDemo((previous) => ({
      ...previous,
      audit: append ? [...previous.audit, ...result.entries] : result.entries,
    }));
    setAuditNextOffset(result.nextOffset);
  };

  useEffect(() => {
    if (
      !authenticatedUser ||
      currentAccountId !== authenticatedUser.id ||
      restoredAccountId.current === authenticatedUser.id
    ) return;
    restoredAccountId.current = authenticatedUser.id;
    let cancelled = false;
    const restoreSession = async () => {
      try {
        const serverUrl = settings.schoolServerUrl?.trim();
        if (!serverUrl) throw new Error('The school server URL is not configured.');
        const accounts = authenticatedUser.role === 'admin' || authenticatedUser.role === 'superAdmin'
          ? await loadAccounts(serverUrl)
          : [portalAccountFromAuth(authenticatedUser)];
        if (authenticatedUser.role === 'admin' || authenticatedUser.role === 'superAdmin') {
          await loadAudit(serverUrl);
        }
        await loadApprovals(serverUrl);
        await loadAttendance(serverUrl);
        if (cancelled) return;
        setDemo((previous) => ({ ...previous, accounts }));
        setPage(authenticatedUser.role === 'student' ? 'records' : 'dashboard');
      } catch (error) {
        if (!cancelled) {
          setNotice(error instanceof Error ? error.message : 'Could not restore the school session.');
        }
      }
    };
    void restoreSession();
    return () => {
      cancelled = true;
    };
  }, [authenticatedUser?.id, currentAccountId, settings.schoolServerUrl]);

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (TURNSTILE_SITE_KEY && !turnstileToken) {
      setLoginError('Complete the anti-abuse check before signing in.');
      return;
    }
    const serverUrl = settings.schoolServerUrl?.trim();
    if (!serverUrl) {
      setLoginError('Configure the School Server URL in Storage & Sync settings before signing in.');
      return;
    }
    setIsSigningIn(true);
    setLoginError('');
    try {
      const user = await loginSchoolServer(
        serverUrl,
        loginIdentifier.trim(),
        loginPassword,
        turnstileToken || undefined
      );
      if ((loginPortal === 'student') !== (user.role === 'student')) {
        logoutSchoolServer();
        throw new Error(
          loginPortal === 'student'
            ? 'This is not a student account. Use the Faculty Portal for faculty and staff accounts.'
            : 'Student accounts must sign in through the Student Portal.'
        );
      }
      let accounts = [portalAccountFromAuth(user)];
      if (user.role === 'admin' || user.role === 'superAdmin') {
        accounts = await loadAccounts(serverUrl);
        await loadAudit(serverUrl);
      }
      setDemo((previous) => ({ ...previous, accounts }));
      await loadApprovals(serverUrl);
      await loadAttendance(serverUrl);
      setCurrentAccountId(user.id);
      setPage(user.role === 'student' ? 'records' : 'dashboard');
      restoredAccountId.current = user.id;
      onAuthenticated(user);
      setLoginIdentifier('');
      setLoginPassword('');
      setTurnstileToken('');
    } catch (error) {
      logoutSchoolServer();
      setLoginError(error instanceof Error ? error.message : 'School server sign-in failed.');
      setTurnstileToken('');
      setTurnstileResetKey((current) => current + 1);
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleForgotPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const serverUrl = settings.schoolServerUrl?.trim();
    if (!serverUrl) {
      setForgotMessage('Password reset is unavailable. Contact the Technical/System Admin.');
      return;
    }
    setIsRequestingReset(true);
    setForgotMessage('');
    try {
      const result = await requestSchoolPasswordReset(serverUrl, forgotEmail.trim());
      setForgotMessage(result.message);
    } catch (error) {
      setForgotMessage(error instanceof Error
        ? error.message
        : 'Could not request a reset link. Contact the Technical/System Admin.');
    } finally {
      setIsRequestingReset(false);
    }
  };

  const handleEmailPasswordReset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (resetPassword !== confirmResetPassword) {
      setLoginError('New password and confirmation do not match.');
      return;
    }
    if (!isPasswordPolicySatisfied(resetPassword)) {
      setLoginError('Meet every password requirement before saving.');
      return;
    }
    const serverUrl = settings.schoolServerUrl?.trim();
    if (!serverUrl) {
      setLoginError('Password reset is unavailable. Contact the Technical/System Admin.');
      return;
    }
    setIsSavingReset(true);
    setLoginError('');
    try {
      await submitSchoolPasswordReset(serverUrl, passwordResetToken, resetPassword, confirmResetPassword);
      window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}`);
      setPasswordResetToken('');
      setResetPassword('');
      setConfirmResetPassword('');
      setForgotMessage('');
      setLoginError('Password updated. Sign in using your new password.');
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : 'The reset link is invalid or has expired.');
    } finally {
      setIsSavingReset(false);
    }
  };

  const signOut = () => {
    logoutSchoolServer();
    restoredAccountId.current = '';
    setCurrentAccountId('');
    setApprovals([]);
    setLoginPassword('');
    setNewPassword('');
    setPasswordResetValue('');
    setPasswordResetTarget(null);
    setDemo((previous) => ({ ...previous, accounts: [] }));
    setPage('dashboard');
    setNotice('');
    onSignedOut();
  };

  const pendingApprovalCount = approvals.filter((approval) => approval.status === 'PENDING_APPROVAL').length;
  const pages: { id: PortalPage; label: string; icon: React.ElementType }[] = isStudent
    ? [{ id: 'records', label: 'My records', icon: BookOpen }]
    : isAdmin
      ? [
          { id: 'dashboard', label: 'Overview', icon: Activity },
          { id: 'accounts', label: 'Accounts', icon: Users },
          ...(currentAccount?.role === 'admin'
            ? [{ id: 'approvals' as const, label: 'Approvals', icon: CheckCircle2 }]
            : []),
          { id: 'attendance', label: 'Attendance', icon: ClipboardCheck },
          { id: 'audit', label: 'Audit trail', icon: History },
        ]
      : currentAccount?.role === 'coUser'
        ? [
            { id: 'dashboard', label: 'Overview', icon: Activity },
            { id: 'attendance', label: 'Attendance draft', icon: ClipboardCheck },
            { id: 'supervision', label: 'My supervisor', icon: UserRound },
          ]
        : [
            { id: 'dashboard', label: 'Overview', icon: Activity },
            { id: 'attendance', label: 'Attendance', icon: ClipboardCheck },
            { id: 'scorebook', label: 'Scorebook', icon: GraduationCap },
            { id: 'supervision', label: 'OJT review', icon: UserRound },
          ];

  const visibleClass = activeClass;
  const visibleStudents = visibleClass?.students || [];
  const visibleSubject = visibleClass?.subjects.includes(selectedSubject)
    ? selectedSubject
    : visibleClass?.subjects[0] || '';
  const currentActivities = activities.filter(
    (activity) => activity.classId === visibleClass?.id && activity.subject === visibleSubject
  );
  const editableActivities = currentActivities;
  const selectedActivity =
    editableActivities.find((activity) => activity.id === selectedActivityId) || editableActivities[0];

  useEffect(() => {
    if (selectedActivity) {
      setSelectedActivityId(selectedActivity.id);
      setScoreJustification('');
      setScoreDraft(
        Object.fromEntries(
          Object.entries(selectedActivity.scores).map(([studentId, score]) => [
            studentId,
            score === null ? '' : String(score),
          ])
        )
      );
    } else {
      setSelectedActivityId('');
      setScoreDraft({});
    }
  }, [selectedActivity?.id]);

  const changeAttendance = async (studentId: string, status: AttendanceStatus) => {
    if (!activeClass || !currentAccount || isAdmin || isStudent) return;
    const serverUrl = settings.schoolServerUrl?.trim();
    if (!serverUrl) {
      setNotice('Configure the school server in Settings before recording attendance.');
      return;
    }
    const slot = SUBJECT_SCHEDULE[visibleSubject]?.time || 'Class session';
    const existing = demo.attendance.find(
      (entry) =>
        entry.classId === activeClass.id &&
        entry.studentId === studentId &&
        entry.subject === visibleSubject &&
        entry.date === attendanceDate &&
        entry.slot === slot
    );
    const isCoUser = currentAccount.role === 'coUser';
    if ((existing || isCoUser) && !attendanceJustification.trim()) {
      setNotice('Add a short justification before submitting this attendance edit for Principal review.');
      return;
    }
    setNotice('');
    try {
      const result = await schoolServerRequest<{
        results: Array<{ clientId: string; status: string }>;
      }>(serverUrl, '/api/sync/push', {
        method: 'POST',
        body: JSON.stringify({
          records: [{
            clientId: existing?.id || makeId('attendance'),
            entityType: 'attendance',
            classId: activeClass.id,
            studentId,
            payload: {
              status: isCoUser ? 'draft' : status,
              attendanceStatus: status,
              subject: visibleSubject,
              date: attendanceDate,
              slot,
            },
            clientUpdatedAt: new Date().toISOString(),
            isActive: true,
            justification: attendanceJustification.trim(),
          }],
        }),
      });
      const pushStatus = result.results[0]?.status;
      if (pushStatus === 'pendingApproval') {
        await loadApprovals(serverUrl);
        setNotice('Attendance draft submitted for Principal review; the official record is unchanged until approval.');
      } else if (pushStatus === 'accepted') {
        await loadAttendance(serverUrl);
        setNotice('Attendance saved to the school server.');
      } else if (pushStatus === 'stale') {
        await loadAttendance(serverUrl);
        setNotice('The attendance record changed on the server. The latest version has been loaded.');
      } else {
        throw new Error('The school server did not confirm the attendance update.');
      }
      setAttendanceJustification('');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Attendance could not be saved to the school server.');
    }
  };

  const createAccount = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (currentAccount?.role !== 'superAdmin') {
      setNotice('Only the Technical/System Admin can create accounts or assign roles.');
      return;
    }
    if (!newName.trim() || !newEmail.trim() || !newPassword) return;
    if (!isPasswordPolicySatisfied(newPassword)) {
      setNotice('Meet every password requirement before creating the account.');
      return;
    }
    if (newRole === 'coUser' && (!newClassId || !newSupervisorId)) {
      setNotice('Select a class and cooperating teacher for the Co-User.');
      return;
    }
    if (newRole === 'student' && !newStudentId) {
      setNotice('Link the student account to a student in the selected class.');
      return;
    }
    const serverUrl = settings.schoolServerUrl?.trim();
    if (!serverUrl) {
      setNotice('Configure the School Server URL before creating accounts.');
      return;
    }
    let createdUserId = '';
    try {
      const created = await schoolServerRequest<{ user: { id: string } }>(serverUrl, '/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          name: newName.trim(),
          email: newEmail.trim(),
          password: newPassword,
          role: newRole,
          classIds: ['teacher', 'coUser', 'student'].includes(newRole) ? [newClassId] : [],
          ...(newRole === 'student' ? { studentId: newStudentId } : {}),
          ...(newRole === 'coUser' ? { supervisorUserId: newSupervisorId } : {}),
        }),
      });
      createdUserId = created.user.id;
      if (newAvatar) await uploadSchoolAvatar(serverUrl, created.user.id, newAvatar);
      const accounts = await loadAccounts(serverUrl);
      setDemo((previous) => ({ ...previous, accounts }));
      await loadAudit(serverUrl);
      setNewName('');
      setNewEmail('');
      setNewPassword('');
      setNewAvatar('');
      setAvatarError('');
      setShowCreateForm(false);
      setNotice(newAvatar
        ? 'Account created and profile photo uploaded.'
        : 'Account created by the school server.');
    } catch (error) {
      if (createdUserId) {
        setNotice(`Account was created, but the photo or account list could not be confirmed: ${error instanceof Error ? error.message : 'request failed'}`);
      } else {
        setNotice(error instanceof Error ? error.message : 'Account creation failed.');
      }
    }
  };

  const setAccountActive = async (account: DemoAccount) => {
    if (currentAccount?.role !== 'superAdmin') {
      setNotice('Only the Technical/System Admin can archive or restore accounts.');
      return;
    }
    if (account.id === currentAccount.id) {
      setNotice('You cannot archive the account currently in use.');
      return;
    }
    if (account.active) {
      if (!archiveReason.trim()) {
        setNotice('Enter a reason before archiving this account.');
        return;
      }
    }
    const serverUrl = settings.schoolServerUrl?.trim();
    if (!serverUrl) {
      setNotice('Configure the School Server URL before changing accounts.');
      return;
    }
    try {
      await schoolServerRequest(serverUrl, `/api/admin/users/${encodeURIComponent(account.id)}`, {
        method: 'PATCH',
        body: JSON.stringify(account.active
          ? { isActive: false, reason: archiveReason.trim() }
          : { isActive: true }),
      });
      const accounts = await loadAccounts(serverUrl);
      setDemo((previous) => ({ ...previous, accounts }));
      await loadAudit(serverUrl);
      setArchiveTarget(null);
      setArchiveReason('');
      setNotice(account.active ? 'Account archived.' : 'Account restored.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Account update failed.');
    }
  };

  const updateAccountAvatar = async (account: DemoAccount, file?: File) => {
    if (!file) return;
    if (currentAccount?.role !== 'superAdmin') {
      setNotice('Only the Technical/System Admin can update profile photos.');
      return;
    }
    const serverUrl = settings.schoolServerUrl?.trim();
    if (!serverUrl) {
      setNotice('Configure the School Server URL before updating profile photos.');
      return;
    }
    try {
      const imageData = await compressAvatarPhoto(file);
      await uploadSchoolAvatar(serverUrl, account.id, imageData);
      signedAvatarCache.delete(account.id);
      setDemo((previous) => ({
        ...previous,
        accounts: previous.accounts.map((entry) => entry.id === account.id
          ? { ...entry, hasAvatar: true, avatarVersion: (entry.avatarVersion || 0) + 1 }
          : entry),
      }));
      setNotice(`Profile photo updated for ${account.name}.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Profile photo update failed.');
    }
  };

  const reviewApproval = async (approval: ApprovalEntry, decision: 'approve' | 'reject') => {
    if (currentAccount?.role !== 'admin') {
      setApprovalError('Only the Principal can review proposed edits.');
      return;
    }
    const serverUrl = settings.schoolServerUrl?.trim();
    if (!serverUrl) {
      setApprovalError('Configure the School Server URL before reviewing edits.');
      return;
    }
    const reason = approvalReasons[approval.id]?.trim() || '';
    if (decision === 'reject' && !reason) {
      setApprovalError('Enter a reason before rejecting a proposed edit.');
      return;
    }
    try {
      await schoolServerRequest(serverUrl, `/api/approvals/${encodeURIComponent(approval.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ decision, ...(reason ? { reason } : {}) }),
      });
      setApprovalError('');
      setApprovalReasons((previous) => {
        const next = { ...previous };
        delete next[approval.id];
        return next;
      });
      await loadApprovals(serverUrl);
      await loadAttendance(serverUrl);
      await loadAudit(serverUrl);
      setNotice(decision === 'approve' ? 'Edit approved and applied to the live record.' : 'Edit rejected; the live record was unchanged.');
    } catch (error) {
      setApprovalError(error instanceof Error ? error.message : 'Could not submit the Principal review.');
    }
  };

  const resetAccountPassword = async (event: FormEvent<HTMLFormElement>, account: DemoAccount) => {
    event.preventDefault();
    if (currentAccount?.role !== 'superAdmin') {
      setNotice('Only the Technical/System Admin can reset account passwords.');
      return;
    }
    if (!isPasswordPolicySatisfied(passwordResetValue)) {
      setNotice('Meet every password requirement before resetting the password.');
      return;
    }
    const serverUrl = settings.schoolServerUrl?.trim();
    if (!serverUrl) return;
    try {
      await schoolServerRequest(serverUrl, `/api/admin/users/${encodeURIComponent(account.id)}/password`, {
        method: 'PATCH',
        body: JSON.stringify({ password: passwordResetValue }),
      });
      setPasswordResetTarget(null);
      setPasswordResetValue('');
      await loadAudit(serverUrl);
      setNotice('Password reset. Existing sessions for that account have been invalidated.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Password reset failed.');
    }
  };

  const saveScores = () => {
    if (!selectedActivity || !currentAccount) return;
    const scores: Record<string, number | null> = {};
    for (const student of visibleStudents) {
      const raw = scoreDraft[student.id] ?? '';
      if (!raw.trim()) {
        scores[student.id] = null;
        continue;
      }
      const parsed = Number(raw);
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > selectedActivity.hps) {
        setNotice(`Scores must be between 0 and ${selectedActivity.hps}.`);
        return;
      }
      scores[student.id] = parsed;
    }
    const changed = Object.entries(scores).some(
      ([studentId, score]) => selectedActivity.scores[studentId] !== score
    );
    if (changed && !scoreJustification.trim()) {
      setNotice('Add a short justification before saving changed scores.');
      return;
    }
    onUpdateActivityScores(selectedActivity.id, scores, scoreJustification);
    setNotice('Scores saved on this device. Sync to submit eligible edits for Principal review.');
  };

  const studentTerms = useMemo(() => {
    if (!isStudent || !activeStudent || !activeClass) return [];
    return activeClass.subjects.map((subject) => {
      const configKey = `${activeClass.id}::${subject}`;
      const subjectExams = exams.filter(
        (exam) => exam.classId === activeClass.id && exam.subject === subject && exam.term === 'T1'
      );
      const subjectActivities = activities.filter(
        (activity) => activity.classId === activeClass.id && activity.subject === subject && activity.term === 'T1'
      );
      return {
        subject,
        grades: computeTermGrades(
          [activeStudent],
          subjectExams,
          papers,
          subjectActivities,
          subjectConfigs[configKey] || DEFAULT_SUBJECT_CONFIG
        )[0],
        exams: subjectExams,
        activities: subjectActivities,
        allExams: exams.filter((exam) => exam.classId === activeClass.id && exam.subject === subject),
        allActivities: activities.filter(
          (activity) => activity.classId === activeClass.id && activity.subject === subject
        ),
      };
    });
  }, [isStudent, activeStudent, activeClass, exams, papers, activities, subjectConfigs]);

  if (!currentAccount && passwordResetToken) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <h1 className="text-xl font-extrabold text-slate-950">Choose a new password</h1>
        <p className="mt-2 text-sm leading-6 text-slate-700">The reset link is single-use and expires after 30 minutes.</p>
        <form onSubmit={handleEmailPasswordReset} className="mt-5 space-y-3">
          <label className="block text-xs font-semibold text-slate-700">
            New password
            <input
              type="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              required
              value={resetPassword}
              onChange={(event) => { setResetPassword(event.target.value); setLoginError(''); }}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
            />
          </label>
          <PasswordStrengthChecklist password={resetPassword} />
          <label className="block text-xs font-semibold text-slate-700">
            Confirm new password
            <input
              type="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              required
              value={confirmResetPassword}
              onChange={(event) => { setConfirmResetPassword(event.target.value); setLoginError(''); }}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
            />
          </label>
          {loginError && <p role="alert" className="text-sm font-semibold text-rose-800">{loginError}</p>}
          <button
            type="submit"
            disabled={isSavingReset || !isPasswordPolicySatisfied(resetPassword) || resetPassword !== confirmResetPassword}
            className="min-h-11 w-full rounded-xl bg-emerald-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-950 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSavingReset ? 'Saving password…' : 'Save new password'}
          </button>
        </form>
      </div>
    );
  }

  if (!currentAccount && showForgotPassword) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <h1 className="text-xl font-extrabold text-slate-950">Forgot password?</h1>
        <p className="mt-2 text-sm leading-6 text-slate-700">
          Enter your school email. If it belongs to an active account, we&apos;ll email a single-use reset link.
          If no email arrives, contact your Technical/System Admin.
        </p>
        <form onSubmit={handleForgotPassword} className="mt-5 space-y-3">
          <label className="block text-xs font-semibold text-slate-700">
            School email
            <input
              type="email"
              autoComplete="email"
              maxLength={254}
              required
              value={forgotEmail}
              onChange={(event) => { setForgotEmail(event.target.value); setForgotMessage(''); }}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
            />
          </label>
          {forgotMessage && <p role="status" className="text-sm text-slate-700">{forgotMessage}</p>}
          <button
            type="submit"
            disabled={isRequestingReset}
            className="min-h-11 w-full rounded-xl bg-emerald-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-950 disabled:opacity-50"
          >
            {isRequestingReset ? 'Requesting link…' : 'Email reset link'}
          </button>
          <button
            type="button"
            onClick={() => { setShowForgotPassword(false); setForgotMessage(''); }}
            className="min-h-11 w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Back to sign in
          </button>
        </form>
      </div>
    );
  }

  if (!currentAccount) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <div>
              <p className="text-sm font-bold">School Server sign-in required</p>
              <p className="mt-1 text-xs leading-relaxed">
                No demo accounts or passwords are bundled in the app. Configure the School Server URL in Other Services.
                Passwords are sent only to that server over HTTPS and are not saved in this browser.
              </p>
            </div>
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-[1fr_1.2fr]">
          <form onSubmit={handleLogin} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-[#0E7C4A]">
              <School className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-slate-900">
                {loginPortal === 'student' ? 'Student Portal sign in' : 'Faculty Portal sign in'}
              </h1>
              <p className="mt-1 text-xs text-slate-600">{settings.schoolName} · School Server</p>
              <p className="mt-2 text-xs leading-5 text-slate-700">
                Your assigned role is detected automatically. Accounts are provisioned by the Technical/System Admin.
              </p>
            </div>
            <label className="block text-xs font-semibold text-slate-600">
                {loginPortal === 'student' ? 'Student ID or school email' : 'School email'}
              <input
                autoComplete="username"
                  autoFocus
                  type="text"
                required
                maxLength={254}
                  value={loginIdentifier}
                  onChange={(event) => { setLoginIdentifier(event.target.value); setLoginError(''); }}
                  placeholder={loginPortal === 'student' ? 'Student ID or email' : 'name@school.edu'}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-600">
              Password
                <span className="relative mt-1 block">
                  <input
                    autoComplete="current-password"
                    required
                    type={showLoginPassword ? 'text' : 'password'}
                    maxLength={72}
                    value={loginPassword}
                    onChange={(event) => { setLoginPassword(event.target.value); setLoginError(''); }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 pr-12 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword((visible) => !visible)}
                    aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                    className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center rounded-r-lg text-slate-700 hover:bg-slate-100"
                  >
                    {showLoginPassword
                      ? <EyeOff className="h-4 w-4" aria-hidden="true" />
                      : <Eye className="h-4 w-4" aria-hidden="true" />}
                  </button>
                </span>
            </label>
            <button
              type="button"
              onClick={() => {
                setForgotEmail(loginIdentifier.includes('@') ? loginIdentifier : '');
                setForgotMessage('');
                setShowForgotPassword(true);
                setLoginError('');
              }}
              className="text-sm font-bold text-emerald-900 underline underline-offset-2 hover:text-emerald-950"
            >
              Forgot password?
            </button>
            <TurnstileField
              siteKey={TURNSTILE_SITE_KEY}
              resetKey={turnstileResetKey}
              onToken={acceptTurnstileToken}
              onError={handleTurnstileError}
            />
            {turnstileError && <p role="alert" className="text-xs font-semibold text-rose-800">{turnstileError}</p>}
            {loginError && <p role="alert" className="text-xs font-semibold text-rose-700">{loginError}</p>}
            <button disabled={isSigningIn || Boolean(TURNSTILE_SITE_KEY && !turnstileToken)} type="submit" className="w-full rounded-xl bg-[#0E7C4A] px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50">
              {isSigningIn ? 'Signing in…' : 'Sign in'}
            </button>
            <button type="button" onClick={onExitPortal} className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50">
              Back to Login Portal
            </button>
          </form>
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="font-bold text-slate-900">Account access</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Accounts and role assignments are provisioned by the Technical/System Admin. Principals review and approve
              proposed academic edits. Contact your school administrator if you need access.
            </p>
          </section>
        </div>
      </div>
    );
  }

  const pendingAttendance = approvals.filter(
    (approval) => approval.entity_type === 'attendance' && approval.status === 'PENDING_APPROVAL'
  );

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
          <div>
            <p className="text-sm font-bold">Mixed demo and server-backed features</p>
            <p className="mt-1 text-xs leading-relaxed">
              Account access, roles, attendance, approvals, and audit records use the configured school server.
              The scorebook and computed grades remain local preview data and are not official server-backed records.
            </p>
          </div>
        </div>
      </div>

      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-[#0E7C4A]">
            <School className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold text-slate-900">School Portal</h1>
            <p className="text-xs text-slate-600">{settings.schoolName} · SY 2026–2027</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-600">{ROLE_LABELS[currentAccount.role]} · {currentAccount.name}</span>
          {['teacher', 'admin', 'superAdmin'].includes(currentAccount.role) && (
            <button
              type="button"
              onClick={onEnterWorkspace}
              className="rounded-lg bg-emerald-900 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-950"
            >
              Assessment workspace
            </button>
          )}
          <button
            type="button"
            onClick={onOpenStorageSettings}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-2 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
            title={`Last synced: ${settings.lastSyncedAt ? new Date(settings.lastSyncedAt).toLocaleString() : 'Never'}`}
          >
            <Cloud className="h-3.5 w-3.5 text-[#0E7C4A]" />
            {settings.storageMode === 'school' ? 'School Server' : settings.storageMode === 'drive' ? 'Google Drive' : 'Local Device'}
            {(settings.storageMode === 'school' || settings.storageMode === 'drive') && (
              <span className="rounded-full bg-amber-100 px-1.5 text-amber-800">{pendingSyncCount}</span>
            )}
          </button>
          <button type="button" onClick={signOut} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50">
            Sign out
          </button>
        </div>
      </header>

      {!isStudent && (
        <nav className="flex gap-2 overflow-x-auto pb-1" aria-label="School portal sections">
          {pages.map(({ id, label, icon: Icon }) => (
            <button
              type="button"
              key={id}
              onClick={() => { setPage(id); setNotice(''); }}
              className={`flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold ${
                page === id ? 'bg-[#0E7C4A] text-white' : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
              {id === 'approvals' && pendingApprovalCount > 0 && (
                <span className="rounded-full bg-amber-200 px-1.5 py-0.5 text-[10px] text-amber-900">{pendingApprovalCount}</span>
              )}
              {id === 'supervision' && pendingAttendance.length > 0 && (
                <span className="rounded-full bg-amber-200 px-1.5 py-0.5 text-[10px] text-amber-900">{pendingAttendance.length}</span>
              )}
            </button>
          ))}
        </nav>
      )}

      {notice && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </div>
      )}

      {page === 'records' && isStudent && (
        <StudentTransparencyView
          account={currentAccount}
          student={activeStudent}
          cls={activeClass}
          terms={studentTerms}
          attendance={demo.attendance.filter(
            (record) => record.studentId === activeStudent?.id && record.classId === activeClass?.id && record.approved
          )}
          papers={papers}
        />
      )}

      {page === 'dashboard' && !isStudent && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#0E7C4A]">{ROLE_LABELS[currentAccount.role]}</p>
              <h2 className="mt-1 text-2xl font-extrabold text-slate-900">Welcome, {currentAccount.name}</h2>
            </div>
            {activeClass && currentAccount.role !== 'teacher' && currentAccount.role !== 'coUser' && (
              <label className="text-xs font-semibold text-slate-600">
                Class
                <select
                  value={selectedClassId}
                  onChange={(event) => setSelectedClassId(event.target.value)}
                  className="ml-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {classes.map((cls) => <option key={cls.id} value={cls.id}>{cls.name}</option>)}
                </select>
              </label>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard label="Enrolled students" value={String(visibleStudents.length)} icon={Users} />
            <MetricCard label="Subjects" value={String(activeClass?.subjects.length || 0)} icon={BookOpen} />
            <MetricCard label="Recorded attendance" value={String(demo.attendance.filter((record) => record.classId === activeClass?.id).length)} icon={ClipboardCheck} />
            <MetricCard label="Pending OJT review" value={String(pendingAttendance.length)} icon={History} />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="font-bold text-slate-900">Class snapshot</h3>
              <p className="mt-1 text-xs text-slate-600">{activeClass?.name || 'No assigned class'}</p>
              <div className="mt-4 divide-y divide-slate-100">
                {(activeClass?.subjects || []).map((subject) => (
                  <div key={subject} className="flex items-center justify-between py-3 text-sm">
                    <span className="font-semibold text-slate-700">{subject}</span>
                    <span className="text-xs text-slate-600">{visibleStudents.length} learners · {exams.filter((exam) => exam.classId === activeClass?.id && exam.subject === subject).length} assessments</span>
                  </div>
                ))}
              </div>
            </section>
            <section className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-slate-900">Recent activity</h3>
                {isAdmin && (
                  <button type="button" onClick={() => setPage('audit')} className="text-xs font-bold text-[#0E7C4A] hover:underline">View audit trail</button>
                )}
              </div>
              <div className="mt-3 space-y-3">
                {demo.audit.slice(0, 4).map((entry) => (
                  <div key={entry.id} className="flex gap-3 text-xs">
                    <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
                    <div><p className="font-semibold text-slate-700">{entry.action}</p><p className="mt-0.5 text-slate-600">{entry.actor} · {new Date(entry.at).toLocaleString()}</p></div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {page === 'accounts' && isAdmin && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">Accounts</h2>
              <p className="mt-1 text-xs text-slate-600">Role assignment, account changes, and password resets are handled by the school server.</p>
            </div>
            {currentAccount.role === 'superAdmin' && (
              <button type="button" onClick={() => { setShowCreateForm(!showCreateForm); setNotice(''); }} className="inline-flex items-center gap-2 rounded-xl bg-[#0E7C4A] px-3.5 py-2.5 text-xs font-bold text-white hover:bg-emerald-700">
                <Plus className="h-4 w-4" /> Create account
              </button>
            )}
          </div>
          {showCreateForm && (
            <form onSubmit={createAccount} className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
              <label className="text-xs font-semibold text-slate-600">Full name<input required maxLength={160} value={newName} onChange={(event) => setNewName(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" /></label>
              <label className="text-xs font-semibold text-slate-600">Email<input required type="email" maxLength={254} value={newEmail} onChange={(event) => setNewEmail(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" /></label>
              <div>
                <label className="text-xs font-semibold text-slate-600">Temporary password
                  <input required minLength={8} maxLength={72} type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
                </label>
                <PasswordStrengthChecklist password={newPassword} />
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3 sm:col-span-2">
                <div className="flex flex-wrap items-center gap-3">
                  {newAvatar
                    ? <img src={newAvatar} alt={`${newName || 'New user'} - ${ROLE_LABELS[newRole]}`} className="h-16 w-16 rounded-full object-cover" />
                    : <div aria-label={`${ROLE_LABELS[newRole]} initials placeholder`} className={`flex h-16 w-16 items-center justify-center rounded-full text-lg font-extrabold text-white ${newRole === 'student' ? 'bg-amber-700' : newRole === 'coUser' ? 'bg-violet-800' : newRole === 'admin' ? 'bg-rose-800' : newRole === 'superAdmin' ? 'bg-slate-900' : 'bg-blue-800'}`}>
                        {(newName.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('')) || <Users className="h-6 w-6" aria-hidden="true" />}
                      </div>}
                  <label className="min-w-[220px] flex-1 text-xs font-semibold text-slate-700">
                    Profile photo (optional · JPEG, PNG, WebP · max 5 MB)
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={async (event) => {
                        const file = event.target.files?.[0];
                        if (!file) return;
                        try {
                          setNewAvatar(await compressAvatarPhoto(file));
                          setAvatarError('');
                        } catch (error) {
                          setAvatarError(error instanceof Error ? error.message : 'Could not process this photo.');
                        }
                        event.currentTarget.value = '';
                      }}
                      className="mt-1.5 block w-full text-xs"
                    />
                  </label>
                  {newAvatar && (
                    <button type="button" onClick={() => setNewAvatar('')} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700">
                      Remove preview
                    </button>
                  )}
                  {!avatarCameraActive
                    ? <button type="button" onClick={() => void startAvatarCamera()} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700">
                        <Camera className="h-4 w-4" aria-hidden="true" /> Use camera
                      </button>
                    : <button type="button" onClick={() => void captureAvatarPhoto()} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-900 px-3 py-2 text-xs font-bold text-white">
                        <ImagePlus className="h-4 w-4" aria-hidden="true" /> Capture photo
                      </button>}
                </div>
                {avatarCameraActive && (
                  <div className="mt-3 flex flex-wrap items-start gap-3">
                    <video ref={avatarVideoRef} autoPlay playsInline muted aria-label="Live profile photo camera preview" className="h-40 w-40 rounded-2xl bg-slate-900 object-cover" />
                    <button type="button" onClick={stopAvatarCamera} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700">Stop camera</button>
                  </div>
                )}
                {avatarError && <p role="alert" className="mt-2 text-xs font-semibold text-rose-800">{avatarError}</p>}
                <p className="mt-2 text-[11px] leading-5 text-slate-600">Cropped square and compressed to a WebP thumbnail (up to 50 KB); canvas re-encoding removes EXIF location metadata. Stored only when private server avatar storage is configured.</p>
              </div>
              <label className="text-xs font-semibold text-slate-600">Role<select value={newRole} onChange={(event) => setNewRole(event.target.value as PortalRole)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                {(['admin', 'teacher', 'coUser', 'student', 'superAdmin'] as PortalRole[]).map((role) => <option key={role} value={role}>{ROLE_LABELS[role]}</option>)}
              </select></label>
              {(newRole === 'teacher' || newRole === 'coUser' || newRole === 'student') && (
                <label className="text-xs font-semibold text-slate-600">Assigned class<select value={newClassId} onChange={(event) => { setNewClassId(event.target.value); setNewStudentId(''); }} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">{classes.map((cls) => <option key={cls.id} value={cls.id}>{cls.name}</option>)}</select></label>
              )}
              {newRole === 'student' && (
                <label className="text-xs font-semibold text-slate-600">Link to student<select required value={newStudentId} onChange={(event) => setNewStudentId(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"><option value="">Select student</option>{classes.find((cls) => cls.id === newClassId)?.students.map((student) => <option key={student.id} value={student.id}>{student.name}</option>)}</select></label>
              )}
              {newRole === 'coUser' && (
                <label className="text-xs font-semibold text-slate-600">Cooperating teacher<select required value={newSupervisorId} onChange={(event) => setNewSupervisorId(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"><option value="">Select teacher</option>{demo.accounts.filter((account) => account.active && account.role === 'teacher' && account.classId === newClassId).map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.name}</option>)}</select></label>
              )}
              <div className="flex items-end gap-2 sm:col-span-2"><button type="submit" className="rounded-lg bg-[#0E7C4A] px-4 py-2 text-xs font-bold text-white">Create account</button><button type="button" onClick={() => { stopAvatarCamera(); setShowCreateForm(false); }} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-600">Cancel</button></div>
            </form>
          )}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-xs">
              <thead><tr className="border-b border-slate-200 text-slate-600"><th className="py-3 pr-3 font-semibold">Account</th><th className="py-3 pr-3 font-semibold">Email</th><th className="py-3 pr-3 font-semibold">Role</th><th className="py-3 pr-3 font-semibold">Scope / supervisor</th><th className="py-3 pr-3 font-semibold">Status</th><th className="py-3 font-semibold">Action</th></tr></thead>
              <tbody className="divide-y divide-slate-100">{demo.accounts.slice(accountPage * 50, (accountPage + 1) * 50).map((account) => {
                const supervisor = demo.accounts.find((item) => item.id === account.supervisorId);
                const linkedClass = classes.find((cls) => cls.id === account.classId);
                return <tr key={account.id}>
                  <td className="py-3 pr-3"><span className="flex items-center gap-2 font-bold text-slate-800"><ProfileAvatar account={account} serverUrl={settings.schoolServerUrl || ''} />{account.name}</span></td>
                  <td className="py-3 pr-3 text-slate-600">{account.email}</td>
                  <td className="py-3 pr-3 text-slate-600">{ROLE_LABELS[account.role]}</td>
                  <td className="py-3 pr-3 text-slate-600">{linkedClass?.name || 'School-wide'}{supervisor && <span className="block text-slate-600">Supervisor: {supervisor.name}</span>}</td>
                  <td className="py-3 pr-3"><span className={`rounded-full px-2 py-1 font-bold ${account.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{account.active ? 'Active' : 'Archived'}</span></td>
                  <td className="py-3">
                    {currentAccount.role !== 'superAdmin' ? '—' : (
                      <div className="flex flex-col items-start gap-1.5">
                        <label className="cursor-pointer rounded-lg border border-slate-200 px-2.5 py-1.5 font-semibold text-slate-600 hover:bg-slate-50">
                          Update photo
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="sr-only"
                            aria-label={`Update profile photo for ${account.name}`}
                            onChange={(event) => {
                              void updateAccountAvatar(account, event.currentTarget.files?.[0]);
                              event.currentTarget.value = '';
                            }}
                          />
                        </label>
                        {passwordResetTarget === account.id ? (
                          <form onSubmit={(event) => void resetAccountPassword(event, account)} className="flex flex-wrap items-center gap-1">
                            <input
                              aria-label={`New password for ${account.name}`}
                              type="password"
                              autoComplete="new-password"
                              minLength={8}
                              maxLength={72}
                              required
                              value={passwordResetValue}
                              onChange={(event) => setPasswordResetValue(event.target.value)}
                              placeholder="New password"
                              className="w-32 rounded-md border border-slate-300 px-2 py-1.5"
                            />
                            <PasswordStrengthChecklist password={passwordResetValue} />
                            <button type="submit" className="rounded-md bg-[#0E7C4A] px-2 py-1.5 font-bold text-white">Save</button>
                            <button type="button" onClick={() => { setPasswordResetTarget(null); setPasswordResetValue(''); }} className="px-1 text-slate-600">Cancel</button>
                          </form>
                        ) : (
                          <button type="button" onClick={() => { setPasswordResetTarget(account.id); setPasswordResetValue(''); }} className="rounded-lg border border-slate-200 px-2.5 py-1.5 font-semibold text-slate-600 hover:bg-slate-50">Reset password</button>
                        )}
                        {archiveTarget === account.id ? (
                          <div className="flex items-center gap-1">
                            <input aria-label={`Archive reason for ${account.name}`} maxLength={500} value={archiveReason} onChange={(event) => setArchiveReason(event.target.value)} placeholder="Reason required" className="w-32 rounded-md border border-slate-300 px-2 py-1.5" />
                            <button type="button" onClick={() => void setAccountActive(account)} className="rounded-md bg-rose-600 px-2 py-1.5 font-bold text-white">Archive</button>
                            <button type="button" onClick={() => { setArchiveTarget(null); setArchiveReason(''); }} className="px-1 text-slate-600">Cancel</button>
                          </div>
                        ) : account.active ? (
                          <button type="button" onClick={() => { setArchiveTarget(account.id); setNotice(''); }} disabled={account.id === currentAccount.id} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40"><Archive className="h-3.5 w-3.5" /> Archive</button>
                        ) : (
                          <button type="button" onClick={() => void setAccountActive(account)} className="rounded-lg border border-emerald-200 px-2.5 py-1.5 font-semibold text-emerald-700 hover:bg-emerald-50">Restore</button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>;
              })}</tbody>
            </table>
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-3">
            <p className="text-xs text-slate-700">
              Showing {demo.accounts.length ? accountPage * 50 + 1 : 0}–{Math.min((accountPage + 1) * 50, demo.accounts.length)} of {demo.accounts.length} accounts
            </p>
            <div className="flex gap-2">
              <button type="button" disabled={accountPage === 0} onClick={() => setAccountPage((current) => Math.max(0, current - 1))} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-50">Previous</button>
              <button type="button" disabled={(accountPage + 1) * 50 >= demo.accounts.length} onClick={() => setAccountPage((current) => current + 1)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-50">Next</button>
            </div>
          </div>
        </section>
      )}

      {page === 'approvals' && currentAccount.role === 'admin' && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">Principal review queue</h2>
              <p className="mt-1 text-xs text-slate-600">The live record remains unchanged until you approve a proposal.</p>
            </div>
            <button
              type="button"
              onClick={() => settings.schoolServerUrl && loadApprovals(settings.schoolServerUrl)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Refresh queue
            </button>
          </div>
          {approvalError && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{approvalError}</p>}
          {pendingApprovalCount === 0 ? (
            <p className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-600">No edits are waiting for review.</p>
          ) : (
            <div className="space-y-4">
              {approvals.filter((approval) => approval.status === 'PENDING_APPROVAL').map((approval) => {
                const before = approval.before_snapshot;
                const proposed = approval.proposed_record;
                const beforePayload = before.payload ?? before;
                const afterPayload = proposed.payload ?? proposed;
                return (
                  <article key={approval.id} className="rounded-xl border border-amber-200 bg-amber-50/40 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-slate-900">{approval.entity_type} · {approval.client_id}</p>
                        <p className="mt-1 text-xs text-slate-600">
                          Submitted by {approval.editor_name} · {new Date(approval.submitted_at).toLocaleString()}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-600">
                          Class {approval.class_id}{approval.student_id ? ` · Student ${approval.student_id}` : ''}
                        </p>
                      </div>
                      <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-bold text-amber-900">PENDING_APPROVAL</span>
                    </div>
                    <p className="mt-3 text-xs"><span className="font-bold text-slate-700">Justification:</span> <span className="text-slate-600">{approval.justification}</span></p>
                    <div className="mt-3 grid gap-3 md:grid-cols-2">
                      <div>
                        <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-600">Before</p>
                        <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-white p-3 text-[11px] text-slate-700">{JSON.stringify(beforePayload, null, 2)}</pre>
                      </div>
                      <div>
                        <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-[#0E7C4A]">Proposed</p>
                        <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-white p-3 text-[11px] text-slate-700">{JSON.stringify(afterPayload, null, 2)}</pre>
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                      <input
                        aria-label={`Reason for rejecting ${approval.entity_type} ${approval.client_id}`}
                        maxLength={1000}
                        value={approvalReasons[approval.id] || ''}
                        onChange={(event) => setApprovalReasons((previous) => ({
                          ...previous,
                          [approval.id]: event.target.value,
                        }))}
                        placeholder="Rejection reason (required to reject)"
                        className="min-w-64 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                      />
                      <button type="button" onClick={() => void reviewApproval(approval, 'reject')} className="rounded-lg border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50">Reject</button>
                      <button type="button" onClick={() => void reviewApproval(approval, 'approve')} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700">Approve</button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
          {approvalsNextOffset !== null && settings.schoolServerUrl && (
            <button type="button" onClick={() => void loadApprovals(settings.schoolServerUrl!, true)} className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm font-bold text-slate-800 hover:bg-slate-50">
              Load next 50 review items
            </button>
          )}
        </section>
      )}

      {page === 'attendance' && !isStudent && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div><h2 className="text-lg font-extrabold text-slate-900">{currentAccount.role === 'coUser' ? 'Draft attendance' : 'Class attendance'}</h2><p className="mt-1 text-xs text-slate-600">{currentAccount.role === 'coUser' ? 'Entries remain pending until your cooperating teacher approves them.' : 'Attendance is shared with the linked student record.'}</p></div>
            <div className="flex flex-wrap gap-2">
              {isAdmin && (
                <label className="text-xs font-semibold text-slate-600">Class<select value={activeClass?.id || ''} onChange={(event) => setSelectedClassId(event.target.value)} className="ml-2 rounded-lg border border-slate-300 px-2 py-2">{classes.map((cls) => <option key={cls.id} value={cls.id}>{cls.name}</option>)}</select></label>
              )}
              <label className="text-xs font-semibold text-slate-600">Subject<select value={visibleSubject} onChange={(event) => setSelectedSubject(event.target.value)} className="ml-2 rounded-lg border border-slate-300 px-2 py-2">{(activeClass?.subjects || []).map((subject) => <option key={subject} value={subject}>{subject}</option>)}</select></label>
              <label className="text-xs font-semibold text-slate-600">Date<input type="date" value={attendanceDate} onChange={(event) => setAttendanceDate(event.target.value)} className="ml-2 rounded-lg border border-slate-300 px-2 py-2" /></label>
              {!isAdmin && !isStudent && <label className="text-xs font-semibold text-slate-600">Justification<input value={attendanceJustification} onChange={(event) => setAttendanceJustification(event.target.value)} maxLength={1000} placeholder="Required for edits and OJT submissions" className="ml-2 rounded-lg border border-slate-300 px-2 py-2" /></label>}
            </div>
          </div>
          {visibleStudents.length === 0 ? <p className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-600">No students are assigned to this class.</p> : (
            <div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left text-xs">
              <thead><tr className="border-b border-slate-200 text-slate-600"><th className="py-3 pr-3">Student</th>{ATTENDANCE_STATUSES.map((status) => <th key={status} className="px-2 py-3 text-center">{status}</th>)}<th className="py-3 text-right">Record state</th></tr></thead>
              <tbody className="divide-y divide-slate-100">{visibleStudents.slice(attendancePage * 50, (attendancePage + 1) * 50).map((student) => {
                const record = demo.attendance.find((item) => item.classId === activeClass?.id && item.studentId === student.id && item.subject === visibleSubject && item.date === attendanceDate);
                const pendingRecord = record && approvals.some((approval) => approval.entity_type === 'attendance' && approval.client_id === record.id && approval.status === 'PENDING_APPROVAL');
                return <tr key={student.id}><td className="py-3 pr-3"><p className="font-bold text-slate-800">{student.name}</p><p className="text-slate-600">No. {student.studentNo}</p></td>
                  {ATTENDANCE_STATUSES.map((status) => <td key={status} className="px-2 py-3 text-center"><button type="button" disabled={isAdmin || isStudent || Boolean(pendingRecord)} aria-label={`${status} for ${student.name}`} onClick={() => void changeAttendance(student.id, status)} className={`rounded-lg px-2.5 py-1.5 font-bold disabled:cursor-not-allowed disabled:opacity-50 ${record?.status === status ? status === 'Absent' ? 'bg-rose-100 text-rose-700' : status === 'Late' ? 'bg-amber-100 text-amber-800' : status === 'Excused' ? 'bg-slate-200 text-slate-700' : 'bg-emerald-100 text-emerald-700' : 'text-slate-600 hover:bg-slate-100'}`}>{record?.status === status ? <Check className="mx-auto h-3.5 w-3.5" /> : '—'}</button></td>)}
                  <td className="py-3 text-right text-slate-600">{pendingRecord ? 'Pending Principal review' : record ? `Recorded by ${record.recordedBy}` : 'Not recorded'}</td>
                </tr>;
              })}</tbody>
            </table></div>
          )}
          {visibleStudents.length > 50 && (
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-slate-700">Students {attendancePage * 50 + 1}–{Math.min((attendancePage + 1) * 50, visibleStudents.length)} of {visibleStudents.length}</span>
              <div className="flex gap-2">
                <button type="button" disabled={attendancePage === 0} onClick={() => setAttendancePage((value) => Math.max(0, value - 1))} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-50">Previous</button>
                <button type="button" disabled={(attendancePage + 1) * 50 >= visibleStudents.length} onClick={() => setAttendancePage((value) => value + 1)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-50">Next</button>
              </div>
            </div>
          )}
        </section>
      )}

      {page === 'scorebook' && currentAccount.role === 'teacher' && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div><h2 className="text-lg font-extrabold text-slate-900">Assessment scorebook</h2><p className="mt-1 text-xs text-slate-600">Manual activity scores update the linked student grade record.</p></div>
            <label className="text-xs font-semibold text-slate-600">Subject<select value={visibleSubject} onChange={(event) => setSelectedSubject(event.target.value)} className="ml-2 rounded-lg border border-slate-300 px-2 py-2">{(activeClass?.subjects || []).map((subject) => <option key={subject} value={subject}>{subject}</option>)}</select></label>
          </div>
          {editableActivities.length === 0 ? <p className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-600">No manual activities for this subject yet. Add one in the existing Class Record module.</p> : <>
            <label className="text-xs font-semibold text-slate-600">Activity<select value={selectedActivity?.id || ''} onChange={(event) => setSelectedActivityId(event.target.value)} className="ml-2 rounded-lg border border-slate-300 px-2 py-2">{editableActivities.map((activity) => <option key={activity.id} value={activity.id}>{activity.title} · {activity.hps} pts</option>)}</select></label>
            {selectedActivity && <div className="overflow-x-auto"><table className="w-full min-w-[520px] text-left text-xs">
              <thead><tr className="border-b border-slate-200 text-slate-600"><th className="py-3 pr-3">Student</th><th className="py-3 pr-3">Score / {selectedActivity.hps}</th><th className="py-3">Assessment component</th></tr></thead>
              <tbody className="divide-y divide-slate-100">{visibleStudents.slice(attendancePage * 50, (attendancePage + 1) * 50).map((student) => <tr key={student.id}><td className="py-2.5 pr-3 font-semibold text-slate-700">{student.name}</td><td className="py-2.5 pr-3"><input type="number" min="0" max={selectedActivity.hps} step="any" aria-label={`${student.name} score`} value={scoreDraft[student.id] ?? ''} onChange={(event) => setScoreDraft((previous) => ({ ...previous, [student.id]: event.target.value }))} className="w-28 rounded-lg border border-slate-300 px-3 py-2" /></td><td className="py-2.5 text-slate-600">{selectedActivity.component} · {selectedActivity.date}</td></tr>)}</tbody>
            </table><label className="mt-3 block text-xs font-semibold text-slate-600">Justification for score edits<textarea maxLength={1000} value={scoreJustification} onChange={(event) => setScoreJustification(event.target.value)} placeholder="Explain why these scores are being changed" className="mt-1 min-h-20 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" /></label><button type="button" onClick={saveScores} className="mt-4 rounded-xl bg-[#0E7C4A] px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700">Save scores</button></div>}
          </>}
        </section>
      )}

      {page === 'supervision' && currentAccount.role !== 'student' && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-extrabold text-slate-900">{currentAccount.role === 'coUser' ? 'Cooperating teacher' : 'Co-User review'}</h2>
          {currentAccount.role === 'coUser' ? (() => {
            const supervisor = demo.accounts.find((account) => account.id === currentAccount.supervisorId);
            return <div className="rounded-xl bg-slate-50 p-4"><p className="text-sm font-bold text-slate-800">{supervisor?.name || 'No cooperating teacher linked'}</p><p className="mt-1 text-xs text-slate-600">{activeClass?.name || 'No assigned class'} · Attendance edits are submitted to the Principal for review.</p></div>;
          })() : (
            <p className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-600">
              OJT attendance drafts and academic edits are reviewed in the Principal approval queue.
            </p>
          )}
        </section>
      )}

      {page === 'audit' && isAdmin && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-extrabold text-slate-900">Activity audit trail</h2>
          <p className="mt-1 text-xs text-slate-600">Server-backed audit entries are append-only and HMAC-verified when loaded.</p>
          <div className="mt-4 divide-y divide-slate-100">{demo.audit.map((entry) => <div key={entry.id} className="grid gap-1 py-3 sm:grid-cols-[170px_1fr]"><time className="text-xs text-slate-600">{new Date(entry.at).toLocaleString()}</time><div><p className="text-sm font-semibold text-slate-700">{entry.action}</p><p className="mt-0.5 text-xs text-slate-600">By {entry.actor}</p></div></div>)}</div>
          {auditNextOffset !== null && settings.schoolServerUrl && (
            <button type="button" onClick={() => void loadAudit(settings.schoolServerUrl!, true)} className="mt-4 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm font-bold text-slate-800 hover:bg-slate-50">
              Load next 50 audit entries
            </button>
          )}
        </section>
      )}

    </div>
  );
};

const MetricCard: React.FC<{ label: string; value: string; icon: React.ElementType }> = ({ label, value, icon: Icon }) => (
  <div className="rounded-2xl border border-slate-200 bg-white p-4">
    <div className="flex items-center justify-between"><span className="text-xs font-semibold text-slate-600">{label}</span><Icon className="h-4 w-4 text-[#0E7C4A]" /></div>
    <p className="mt-3 text-2xl font-extrabold text-slate-900">{value}</p>
  </div>
);

interface StudentTransparencyViewProps {
  account: DemoAccount;
  student: ClassGroup['students'][number] | undefined;
  cls: ClassGroup | undefined;
  terms: {
    subject: string;
    grades: ReturnType<typeof computeTermGrades>[number];
    exams: Exam[];
    activities: ManualActivity[];
    allExams: Exam[];
    allActivities: ManualActivity[];
  }[];
  attendance: AttendanceRecord[];
  papers: ScannedPaper[];
}

const StudentTransparencyView: React.FC<StudentTransparencyViewProps> = ({
  account,
  student,
  cls,
  terms,
  attendance,
  papers,
}) => {
  if (!student || !cls) {
    return <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-700">No student record is linked to this account yet. Contact the school administrator for help.</section>;
  }

  return (
    <div className="space-y-5">
      <header className="rounded-2xl bg-[#0E7C4A] p-5 text-white">
        <p className="text-xs font-bold uppercase tracking-wider text-white">Student transparency portal</p>
        <h2 className="mt-1 text-2xl font-extrabold">{student.name}</h2>
        <p className="mt-1 text-sm text-white">{cls.name} · Student No. {student.studentNo}</p>
        <p className="mt-3 text-xs text-white">Signed in as {account.name} · This demo shows only this linked student record.</p>
      </header>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h3 className="flex items-center gap-2 font-bold text-slate-900"><BookOpen className="h-4 w-4 text-[#0E7C4A]" /> Enrolled subjects &amp; class schedule</h3>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {cls.subjects.map((subject) => {
            const schedule = SUBJECT_SCHEDULE[subject] || { days: 'Schedule to be announced', dates: 'Current term', time: 'See school office', room: 'TBA' };
            return <div key={subject} className="rounded-xl border border-slate-100 bg-slate-50 p-4">
              <p className="font-bold text-slate-800">{subject}</p>
              <p className="mt-2 flex items-center gap-2 text-xs text-slate-600"><CalendarDays className="h-3.5 w-3.5 text-[#0E7C4A]" />{schedule.days} · {schedule.dates}</p>
              <p className="mt-1 text-xs text-slate-600">{schedule.time} · {schedule.room}</p>
            </div>;
          })}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h3 className="flex items-center gap-2 font-bold text-slate-900"><GraduationCap className="h-4 w-4 text-[#0E7C4A]" /> Subject grades · Term 1</h3>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {terms.map(({ subject, grades, exams: subjectExams, activities: subjectActivities }) => {
            const hasAssessment = subjectExams.length > 0 || subjectActivities.length > 0;
            return <div key={subject} className="rounded-xl border border-slate-100 p-4">
              <div className="flex items-start justify-between gap-2"><p className="font-bold text-slate-800">{subject}</p><span className="rounded-full bg-emerald-50 px-2.5 py-1 text-sm font-extrabold text-[#0E7C4A]">{hasAssessment ? grades.termGrade.toFixed(0) : '—'}</span></div>
              {hasAssessment ? <>
                <p className="mt-1 text-xs text-slate-600">{grades.descriptor} · {grades.passing ? 'Passing' : 'Needs improvement'}</p>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg bg-slate-50 p-2"><span className="text-slate-600">Written Work</span><p className="mt-1 font-bold text-slate-700">{grades.wwScore}/{grades.wwHps} · {grades.wwPS.toFixed(1)}% PS</p></div>
                  <div className="rounded-lg bg-slate-50 p-2"><span className="text-slate-600">Performance Tasks</span><p className="mt-1 font-bold text-slate-700">{grades.ptScore}/{grades.ptHps} · {grades.ptPS.toFixed(1)}% PS</p></div>
                  <div className="rounded-lg bg-slate-50 p-2"><span className="text-slate-600">Examination PS</span><p className="mt-1 font-bold text-slate-700">{grades.exPS.toFixed(1)}%</p></div>
                  <div className="rounded-lg bg-slate-50 p-2"><span className="text-slate-600">Initial Grade</span><p className="mt-1 font-bold text-slate-700">{grades.initialGrade.toFixed(1)}</p></div>
                </div>
              </> : <p className="mt-2 text-xs text-slate-600">No grades posted yet.</p>}
            </div>;
          })}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h3 className="font-bold text-slate-900">Assessment scores</h3>
        <p className="mt-1 text-xs text-slate-600">Your recorded quiz, activity, and exam scores.</p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-xs">
            <thead><tr className="border-b border-slate-200 text-slate-600"><th className="py-3 pr-3">Date</th><th className="py-3 pr-3">Subject / assessment</th><th className="py-3 pr-3">Component</th><th className="py-3 text-right">Score</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {terms.flatMap(({ subject, allExams, allActivities }) => [
                    ...allExams.map((exam) => {
                  const paper = papersForExam(exam.id, student.studentNo);
                  return { id: exam.id, date: exam.date, subject, title: exam.title, component: exam.component, score: paper ? `${paper.score} / ${paper.maxScore}` : 'Not recorded' };
                }),
                    ...allActivities.map((activity) => {
                  const score = activity.scores[student.id];
                  return { id: activity.id, date: activity.date, subject, title: activity.title, component: activity.component, score: typeof score === 'number' ? `${score} / ${activity.hps}` : 'Not recorded' };
                }),
              ]).sort((a, b) => b.date.localeCompare(a.date)).map((item) => (
                <tr key={`${item.subject}_${item.id}`}><td className="py-3 pr-3 text-slate-600">{item.date}</td><td className="py-3 pr-3"><p className="font-bold text-slate-700">{item.subject}</p><p className="text-slate-600">{item.title}</p></td><td className="py-3 pr-3 text-slate-600">{item.component}</td><td className="py-3 text-right font-bold text-slate-700">{item.score}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h3 className="font-bold text-slate-900">Attendance</h3>
        <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[500px] text-left text-xs">
          <thead><tr className="border-b border-slate-200 text-slate-600"><th className="py-3 pr-3">Date</th><th className="py-3 pr-3">Subject / session</th><th className="py-3 pr-3">Status</th><th className="py-3">Recorded by</th></tr></thead>
          <tbody className="divide-y divide-slate-100">{[...attendance].sort((a, b) => b.date.localeCompare(a.date)).map((record) => <tr key={record.id}><td className="py-3 pr-3 text-slate-600">{record.date}</td><td className="py-3 pr-3 font-semibold text-slate-700">{record.subject} · {record.slot}</td><td className="py-3 pr-3"><span className={`rounded-full px-2 py-1 font-bold ${record.status === 'Present' ? 'bg-emerald-50 text-emerald-700' : record.status === 'Late' ? 'bg-amber-50 text-amber-700' : record.status === 'Absent' ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-600'}`}>{record.status}</span></td><td className="py-3 text-slate-600">{record.recordedBy}</td></tr>)}
          {attendance.length === 0 && <tr><td colSpan={4} className="py-6 text-center text-slate-600">No attendance records posted.</td></tr>}</tbody>
        </table></div>
      </section>
    </div>
  );

  function papersForExam(examId: string, studentNo: string): ScannedPaper | undefined {
    return papers.find((paper) => paper.examId === examId && paper.studentNo === studentNo);
  }
};

