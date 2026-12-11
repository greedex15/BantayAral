import { AppSettings, AppState } from '../types';
import {
  acknowledgeSyncRecords,
  getSyncQueueCount,
  getLastSync,
  getQueuedSyncRecords,
} from './localDatabase';

export interface SchoolAuthUser {
  id: string;
  email: string;
  name: string;
  role: 'student' | 'teacher' | 'coUser' | 'admin' | 'superAdmin';
  studentId?: string;
  supervisorUserId?: string;
  classIds: string[];
}

interface SyncResult {
  records: Array<Record<string, unknown>>;
  syncedCount: number;
  pendingCount: number;
  syncedAt: string;
}

let cachedToken = '';
let tokenExpiresAt = 0;
let cachedServerUrl = '';
let sessionExpirationTimer: number | undefined;

export const SCHOOL_SESSION_EXPIRED_EVENT = 'bantayaral:school-session-expired';
export const SCHOOL_SESSION_CHANGED_EVENT = 'bantayaral:school-session-changed';

function clearSchoolSession(notifyExpired: boolean): void {
  const hadSession = Boolean(cachedToken);
  cachedToken = '';
  tokenExpiresAt = 0;
  cachedServerUrl = '';
  if (sessionExpirationTimer !== undefined) {
    window.clearTimeout(sessionExpirationTimer);
    sessionExpirationTimer = undefined;
  }
  if (hadSession) {
    window.dispatchEvent(new Event(SCHOOL_SESSION_CHANGED_EVENT));
    if (notifyExpired) window.dispatchEvent(new Event(SCHOOL_SESSION_EXPIRED_EVENT));
  }
}

export function hasSchoolSyncSession(serverUrl?: string): boolean {
  return Boolean(
    cachedToken &&
      tokenExpiresAt > Date.now() + 60_000 &&
      (!serverUrl || cachedServerUrl === serverUrl.replace(/\/+$/, ''))
  );
}

function validateServerUrl(serverUrl: string): string {
  const parsedUrl = new URL(serverUrl);
  if (parsedUrl.protocol !== 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(parsedUrl.hostname)) {
    throw new Error('Use HTTPS for school server sign-in and sync. Plain HTTP is allowed only on this device for development.');
  }
  return parsedUrl.toString().replace(/\/+$/, '');
}

async function apiRequest<T>(baseUrl: string, path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${baseUrl.replace(/\/+$/, '')}${path}`, {
    ...init,
    signal: init?.signal || AbortSignal.timeout(8_000),
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  if (!response.ok) {
    if (response.status === 401) {
      clearSchoolSession(true);
    }
    let message = `School server returned ${response.status}.`;
    try {
      const body = (await response.json()) as { error?: string };
      message = body.error || message;
    } catch {
      // Keep the HTTP status as the surfaced failure.
    }
    throw new Error(message);
  }
  return response.json() as Promise<T>;
}

export async function loginSchoolServer(
  serverUrl: string,
  identifier: string,
  password: string,
  turnstileToken?: string
): Promise<SchoolAuthUser> {
  const normalizedUrl = validateServerUrl(serverUrl.trim());
  const login = await apiRequest<{ token: string; expiresIn: number }>(normalizedUrl, '/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: identifier, password, ...(turnstileToken ? { turnstileToken } : {}) }),
  });
  cachedToken = login.token;
  tokenExpiresAt = Date.now() + login.expiresIn * 1000;
  cachedServerUrl = normalizedUrl;
  if (sessionExpirationTimer !== undefined) window.clearTimeout(sessionExpirationTimer);
  sessionExpirationTimer = window.setTimeout(
    () => clearSchoolSession(true),
    Math.max(0, tokenExpiresAt - Date.now())
  );
  const result = await schoolServerRequest<{ user: SchoolAuthUser }>(
    normalizedUrl,
    '/api/auth/me'
  );
  window.dispatchEvent(new Event(SCHOOL_SESSION_CHANGED_EVENT));
  return result.user;
}

export function logoutSchoolServer(): void {
  clearSchoolSession(false);
}

export async function requestSchoolPasswordReset(
  serverUrl: string,
  email: string
): Promise<{ message: string }> {
  const normalizedUrl = validateServerUrl(serverUrl.trim());
  return apiRequest(normalizedUrl, '/api/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export async function submitSchoolPasswordReset(
  serverUrl: string,
  token: string,
  password: string,
  confirmPassword: string
): Promise<void> {
  const normalizedUrl = validateServerUrl(serverUrl.trim());
  await apiRequest(normalizedUrl, '/api/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ token, password, confirmPassword }),
  });
}

export async function uploadSchoolAvatar(
  serverUrl: string,
  userId: string,
  imageData: string
): Promise<void> {
  await schoolServerRequest<void>(serverUrl, '/api/admin/upload-avatar', {
    method: 'POST',
    body: JSON.stringify({ userId, imageData }),
  });
}

export async function schoolServerRequest<T>(
  serverUrl: string,
  path: string,
  init?: RequestInit
): Promise<T> {
  const normalizedUrl = validateServerUrl(serverUrl.trim());
  if (!hasSchoolSyncSession(normalizedUrl)) throw new Error('Sign in to your school server first.');
  return apiRequest<T>(normalizedUrl, path, {
    ...init,
    headers: {
      ...(init?.headers || {}),
      Authorization: `Bearer ${cachedToken}`,
    },
  });
}

export async function syncSchoolServer(
  settings: AppSettings,
  state: AppState,
  email: string,
  password: string
): Promise<SyncResult> {
  const serverUrl = settings.schoolServerUrl?.trim();
  if (!serverUrl) throw new Error('Enter your school server address in Storage & Sync settings.');
  if (email && password) {
    await loginSchoolServer(serverUrl, email, password);
  }
  const normalizedUrl = validateServerUrl(serverUrl);
  const token = cachedToken;
  if (!token || tokenExpiresAt <= Date.now() || cachedServerUrl !== normalizedUrl) {
    throw new Error('Sign in to your school server before syncing.');
  }
  const auth = await schoolServerRequest<{ user: SchoolAuthUser }>(normalizedUrl, '/api/auth/me');
  const user = auth.user;
  const queued = await getQueuedSyncRecords();
  const computedGrades = queued.filter((record) => record.entityType === 'grade');
  await acknowledgeSyncRecords(computedGrades);
  const eligible = ['student', 'superAdmin'].includes(user.role)
    ? []
    : queued.filter((record) => record.entityType !== 'grade').filter((record) => {
        if (
          !['admin', 'superAdmin'].includes(user.role) &&
          !user.classIds.includes(record.classId)
        ) return false;
        if (user.role === 'coUser') {
          return (
            ['attendance', 'score'].includes(record.entityType) &&
            record.payload.status === 'draft' &&
            record.payload.approved !== true
          );
        }
        return true;
      });

  const acknowledged: typeof queued = [];
  for (let start = 0; start < eligible.length; start += 50) {
    const batch = eligible.slice(start, start + 50);
    const pushed = await schoolServerRequest<{
      results: Array<{ clientId: string; entityType: string; status: string }>;
    }>(normalizedUrl, '/api/sync/push', {
      method: 'POST',
      body: JSON.stringify({
        records: batch.map(({ id: _id, queuedAt: _queuedAt, ...record }) => record),
      }),
    });
    const acceptedKeys = new Set(
      pushed.results
        .filter((result) =>
          ['accepted', 'stale', 'pendingApproval'].includes(result.status)
        )
        .map((result) => `${result.entityType}:${result.clientId}`)
    );
    acknowledged.push(...batch.filter((record) => acceptedKeys.has(record.id)));
  }
  await acknowledgeSyncRecords(acknowledged);

  const since = await getLastSync();
  const pulled = await schoolServerRequest<{
    records: Array<Record<string, unknown>>;
    cursor: string;
  }>(normalizedUrl, `/api/sync/pull${since ? `?since=${encodeURIComponent(since)}` : ''}`);
  const pendingCount = await getSyncQueueCount();
  return {
    records: pulled.records,
    syncedCount: acknowledged.length + pulled.records.length,
    pendingCount,
    syncedAt: pulled.cursor,
  };
}
