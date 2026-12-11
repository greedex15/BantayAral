import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canManageAccounts,
  canReviewApproval,
  canModifyExistingRecord,
  canReadRecord,
  canWriteRecord,
  projectRecordForStudent,
} from './authorization.mjs';

const classRecord = { school_id: 'school-a', class_id: 'class-a', entity_type: 'score', student_id: 'student-a' };

test('students cannot write records and can only read their own student-scoped results', () => {
  const student = { role: 'student', schoolId: 'school-a', studentId: 'student-a', classIds: ['class-a'] };
  assert.equal(canWriteRecord(student, { entityType: 'score', classId: 'class-a', payload: {} }), false);
  assert.equal(canReadRecord(student, classRecord), true);
  assert.equal(canReadRecord(student, { ...classRecord, student_id: 'student-b' }), false);
});

test('teachers are limited to assigned class scopes', () => {
  const teacher = { role: 'teacher', schoolId: 'school-a', classIds: ['class-a'] };
  assert.equal(canWriteRecord(teacher, { entityType: 'score', classId: 'class-a', studentId: 'student-a', payload: {} }), true);
  assert.equal(canWriteRecord(teacher, { entityType: 'score', classId: 'class-a', payload: {} }), false);
  assert.equal(canWriteRecord(teacher, { entityType: 'score', classId: 'class-b', payload: {} }), false);
});

test('co-users can only submit unapproved draft attendance and scores in their linked class', () => {
  const coUser = { id: 'co-user-a', role: 'coUser', schoolId: 'school-a', classIds: ['class-a'] };
  assert.equal(canWriteRecord(coUser, { entityType: 'attendance', classId: 'class-a', studentId: 'student-a', payload: { status: 'draft' } }), true);
  assert.equal(canWriteRecord(coUser, { entityType: 'score', classId: 'class-a', studentId: 'student-a', payload: { status: 'draft', approved: true } }), false);
  assert.equal(canWriteRecord(coUser, { entityType: 'exam', classId: 'class-a', payload: { status: 'draft' } }), false);
  assert.equal(canModifyExistingRecord(coUser, { created_by: 'co-user-a', approved_by: null, payload: { status: 'draft' } }), true);
  assert.equal(canModifyExistingRecord(coUser, { created_by: 'teacher-a', approved_by: null, payload: { status: 'draft' } }), false);
  assert.equal(canModifyExistingRecord(coUser, { created_by: 'co-user-a', approved_by: 'teacher-a', payload: { status: 'draft' } }), false);
});

test('school administrators cannot read records belonging to another school', () => {
  const admin = { role: 'admin', schoolId: 'school-a', classIds: [] };
  assert.equal(canReadRecord(admin, classRecord), true);
  assert.equal(canReadRecord(admin, { ...classRecord, school_id: 'school-b' }), false);
  assert.equal(canWriteRecord(admin, { entityType: 'class', classId: 'class-a', payload: {} }), true);
});

test('only the Technical/System Admin can manage accounts and roles', () => {
  assert.equal(canManageAccounts({ role: 'superAdmin' }), true);
  for (const role of ['admin', 'teacher', 'coUser', 'student']) {
    assert.equal(canManageAccounts({ role }), false);
  }
});

test('only a different Principal can review a proposed edit', () => {
  const approval = { edited_by: 'teacher-a' };
  assert.equal(canReviewApproval({ id: 'principal-a', role: 'admin' }, approval), true);
  assert.equal(canReviewApproval({ id: 'teacher-a', role: 'admin' }, approval), false);
  assert.equal(canReviewApproval({ id: 'system-a', role: 'superAdmin' }, approval), false);
});

test('Technical/System Admin cannot write academic sync records', () => {
  assert.equal(canWriteRecord(
    { role: 'superAdmin', classIds: ['class-a'] },
    { entityType: 'score', classId: 'class-a', studentId: 'student-a', payload: {} }
  ), false);
});

test('student projections omit other students and answer keys from class and exam payloads', () => {
  const classProjection = projectRecordForStudent({
    ...classRecord,
    entity_type: 'class',
    payload: { id: 'class-a', name: 'Grade 7', students: [{ id: 'student-b' }], secret: 'private' },
  });
  const examProjection = projectRecordForStudent({
    ...classRecord,
    entity_type: 'exam',
    payload: { id: 'exam-a', title: 'Quiz', keysBySet: { A: ['A'] }, notedBy: 'Teacher' },
  });
  assert.deepEqual(classProjection.payload, { id: 'class-a', name: 'Grade 7' });
  assert.deepEqual(examProjection.payload, { id: 'exam-a', title: 'Quiz' });
});
