import { createHash, randomBytes } from 'node:crypto';

export function createPasswordResetToken() {
  return randomBytes(32).toString('base64url');
}

export function hashPasswordResetToken(token) {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

export function normalizePasswordResetOrigin(origin) {
  const parsed = new URL(origin);
  const localHost = ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname);
  if (
    (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && localHost)) ||
    parsed.username ||
    parsed.password ||
    parsed.pathname !== '/' ||
    parsed.search ||
    parsed.hash
  ) {
    throw new Error('Password reset origin must be an HTTPS origin without a path or credentials.');
  }
  return parsed.origin;
}

export function buildPasswordResetUrl(origin, token) {
  const url = new URL(normalizePasswordResetOrigin(origin));
  url.hash = new URLSearchParams({ resetToken: token }).toString();
  return url.toString();
}
