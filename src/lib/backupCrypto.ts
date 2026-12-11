const FORMAT = 'BantayAral encrypted backup';
const ITERATIONS = 310_000;

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array {
  return Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
}

async function deriveKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptBackup(plaintext: string, passphrase: string): Promise<string> {
  if (passphrase.length < 12) throw new Error('Use a backup passphrase with at least 12 characters.');
  if (passphrase.length > 1024) throw new Error('Backup passphrase must be 1024 characters or fewer.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt);
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(plaintext));
  return JSON.stringify({
    format: FORMAT,
    version: 1,
    salt: toBase64(salt),
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(ciphertext)),
  });
}

export async function decryptBackup(input: string, passphrase: string): Promise<string> {
  if (passphrase.length > 1024) throw new Error('Backup passphrase must be 1024 characters or fewer.');
  let envelope: unknown;
  try {
    envelope = JSON.parse(input);
  } catch {
    throw new Error('This is not a valid encrypted BantayAral backup.');
  }
  const data = envelope as { format?: string; version?: number; salt?: string; iv?: string; ciphertext?: string };
  if (data.format !== FORMAT || data.version !== 1 || !data.salt || !data.iv || !data.ciphertext) {
    throw new Error('This backup format is not supported.');
  }
  try {
    const key = await deriveKey(passphrase, fromBase64(data.salt));
    const cleartext = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(data.iv) },
      key,
      fromBase64(data.ciphertext)
    );
    return new TextDecoder().decode(cleartext);
  } catch {
    throw new Error('Could not decrypt backup. Check the passphrase and try again.');
  }
}
