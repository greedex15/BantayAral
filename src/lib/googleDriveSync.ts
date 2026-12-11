import { AppState } from '../types';
import { decryptBackup, encryptBackup } from './backupCrypto';

const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const FOLDER_NAME = 'BantayAral_Data';

interface DriveFile {
  id: string;
  name: string;
  modifiedTime?: string;
}

interface GoogleTokenResponse {
  access_token: string;
  expires_in?: number;
  error?: string;
}

interface GoogleTokenClient {
  requestAccessToken: (options?: { prompt?: string }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (options: {
            client_id: string;
            scope: string;
            callback: (response: GoogleTokenResponse) => void;
            error_callback?: (error: { message?: string }) => void;
          }) => GoogleTokenClient;
        };
      };
    };
  }
}

let cachedToken = '';
let tokenExpiresAt = 0;
let cachedClientId = '';

function loadGoogleIdentity(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-google-identity]');
    if (existing) {
      if (existing.dataset.loaded === 'true') {
        resolve();
        return;
      }
      if (existing.dataset.failed === 'true') {
        reject(new Error('Could not load Google sign-in.'));
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Could not load Google sign-in.')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.dataset.googleIdentity = 'true';
    script.onload = () => {
      script.dataset.loaded = 'true';
      resolve();
    };
    script.onerror = () => {
      script.dataset.failed = 'true';
      reject(new Error('Could not load Google sign-in.'));
    };
    document.head.append(script);
  });
}

async function requestAccessToken(clientId: string): Promise<string> {
  if (cachedToken && cachedClientId === clientId && tokenExpiresAt > Date.now() + 60_000) return cachedToken;
  await loadGoogleIdentity();
  const initTokenClient = window.google?.accounts?.oauth2?.initTokenClient;
  if (!initTokenClient) throw new Error('Google Drive sign-in is unavailable in this browser.');

  return new Promise((resolve, reject) => {
    const client = initTokenClient({
      client_id: clientId,
      scope: DRIVE_SCOPE,
      callback: (response) => {
        if (response.error || !response.access_token) reject(new Error(response.error || 'Google authorization failed.'));
        else {
          cachedToken = response.access_token;
          cachedClientId = clientId;
          tokenExpiresAt = Date.now() + (response.expires_in || 3600) * 1000;
          resolve(cachedToken);
        }
      },
      error_callback: (error) => reject(new Error(error.message || 'Google authorization failed.')),
    });
    client.requestAccessToken({ prompt: '' });
  });
}

async function driveRequest<T>(token: string, path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${DRIVE_API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(init?.headers || {}) },
  });
  if (!response.ok) throw new Error(`Google Drive request failed (${response.status}).`);
  return response.json() as Promise<T>;
}

async function getDataFolder(token: string): Promise<string> {
  const query = encodeURIComponent(`name = '${FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`);
  const found = await driveRequest<{ files: DriveFile[] }>(
    token,
    `/files?q=${query}&fields=files(id,name)&pageSize=100`
  );
  if (found.files[0]) return found.files[0].id;

  const created = await driveRequest<DriveFile>(token, '/files?fields=id,name', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder' }),
  });
  return created.id;
}

async function readLatestSnapshot(token: string, folderId: string): Promise<string | undefined> {
  const query = encodeURIComponent(`'${folderId}' in parents and name contains 'snapshot-' and trashed = false`);
  const result = await driveRequest<{ files: DriveFile[] }>(
    token,
    `/files?q=${query}&orderBy=modifiedTime desc&fields=files(id,name,modifiedTime)&pageSize=1`
  );
  const file = result.files[0];
  if (!file) return undefined;
  const response = await fetch(`${DRIVE_API}/files/${encodeURIComponent(file.id)}?alt=media`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error(`Could not download Google Drive backup (${response.status}).`);
  return response.text();
}

async function uploadSnapshot(token: string, folderId: string, encryptedBackup: string): Promise<void> {
  const boundary = `bantayaral-${crypto.randomUUID()}`;
  const metadata = JSON.stringify({
    name: `snapshot-${new Date().toISOString()}.json`,
    mimeType: 'application/json',
    parents: [folderId],
  });
  const body = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    metadata,
    `--${boundary}`,
    'Content-Type: application/json',
    '',
    encryptedBackup,
    `--${boundary}--`,
  ].join('\r\n');
  const response = await fetch(`${UPLOAD_API}/files?uploadType=multipart`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body,
  });
  if (!response.ok) throw new Error(`Could not upload encrypted Google Drive snapshot (${response.status}).`);
}

export async function syncGoogleDriveSnapshot(
  clientId: string,
  passphrase: string,
  currentState: AppState,
  merge: (current: AppState, incoming: AppState) => AppState
): Promise<{ state: AppState; syncedAt: string }> {
  if (!clientId.trim()) throw new Error('Enter a Google OAuth client ID before connecting Drive.');
  const token = await requestAccessToken(clientId.trim());
  const folderId = await getDataFolder(token);
  const encryptedRemote = await readLatestSnapshot(token, folderId);
  let merged = currentState;
  if (encryptedRemote) {
    const decrypted = await decryptBackup(encryptedRemote, passphrase);
    const parsed: unknown = JSON.parse(decrypted);
    if (!parsed || typeof parsed !== 'object' || !Array.isArray((parsed as AppState).classes)) {
      throw new Error('The Google Drive snapshot is not a valid BantayAral backup.');
    }
    merged = merge(currentState, parsed as AppState);
  }
  const snapshot = await encryptBackup(JSON.stringify(merged), passphrase);
  await uploadSnapshot(token, folderId, snapshot);
  return { state: merged, syncedAt: new Date().toISOString() };
}
