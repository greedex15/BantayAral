import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPasswordResetUrl,
  createPasswordResetToken,
  hashPasswordResetToken,
  normalizePasswordResetOrigin,
} from './passwordResetTokens.mjs';

test('creates high-entropy URL-safe tokens and stores only a deterministic hash', () => {
  const token = createPasswordResetToken();
  assert.match(token, /^[A-Za-z0-9_-]{43}$/);
  const hash = hashPasswordResetToken(token);
  assert.match(hash, /^[a-f0-9]{64}$/);
  assert.notEqual(hash, token);
  assert.equal(hashPasswordResetToken(token), hash);
});

test('builds a fragment link and rejects non-HTTPS production origins', () => {
  assert.equal(
    buildPasswordResetUrl('https://school.example.edu', 'safe_token'),
    'https://school.example.edu/#resetToken=safe_token'
  );
  assert.equal(normalizePasswordResetOrigin('http://127.0.0.1:5173'), 'http://127.0.0.1:5173');
  assert.throws(() => normalizePasswordResetOrigin('http://school.example.edu'));
  assert.throws(() => normalizePasswordResetOrigin('https://school.example.edu/path'));
});
