import test from 'node:test';
import assert from 'node:assert/strict';
import { getPasswordPolicyError, meetsPasswordPolicy } from './passwordPolicy.mjs';

test('accepts a password meeting every policy requirement', () => {
  assert.equal(meetsPasswordPolicy('Bantay123!'), true);
  assert.equal(getPasswordPolicyError('Bantay123!'), null);
});

test('rejects a password for each missing complexity requirement', () => {
  assert.match(getPasswordPolicyError('Ab1!xyz'), /at least 8 characters/);
  assert.match(getPasswordPolicyError('bantay123!'), /uppercase letter/);
  assert.match(getPasswordPolicyError('BANTAY123!'), /lowercase letter/);
  assert.match(getPasswordPolicyError('Bantayaral!'), /number/);
  assert.match(getPasswordPolicyError('Bantayaral12'), /special character/);
});

test('rejects passwords over bcrypt byte limit and missing values', () => {
  assert.equal(getPasswordPolicyError(`Aa1!${'b'.repeat(68)}`), null);
  assert.match(getPasswordPolicyError(`Bantay123!${'a'.repeat(64)}`), /72 UTF-8 bytes/);
  assert.equal(getPasswordPolicyError(''), 'Password is required.');
});
