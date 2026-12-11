import test from 'node:test';
import assert from 'node:assert/strict';
import { signIntegrity, verifyIntegrity } from './integrity.mjs';

test('integrity signatures are stable across object key ordering', () => {
  const first = { payload: { score: 8, studentId: 'student-a' }, version: 3 };
  const reordered = { version: 3, payload: { studentId: 'student-a', score: 8 } };
  const signature = signIntegrity(first, 'test-secret-with-more-than-32-characters');
  assert.equal(verifyIntegrity(reordered, signature, 'test-secret-with-more-than-32-characters'), true);
});

test('integrity signatures reject changed values and malformed signatures', () => {
  const value = { score: 8, approvedBy: 'principal-a' };
  const signature = signIntegrity(value, 'test-secret-with-more-than-32-characters');
  assert.equal(verifyIntegrity({ ...value, score: 9 }, signature, 'test-secret-with-more-than-32-characters'), false);
  assert.equal(verifyIntegrity(value, 'not-a-signature', 'test-secret-with-more-than-32-characters'), false);
});
