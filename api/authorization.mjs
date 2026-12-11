export const ENTITY_TYPES = new Set([
  'class',
  'student',
  'enrollment',
  'exam',
  'attendance',
  'score',
  'grade',
  'activity',
]);

const CO_USER_WRITE_TYPES = new Set(['attendance', 'score']);

export function canManageAccounts(user) {
  return user.role === 'superAdmin';
}

export function canReviewApproval(user, approval) {
  return user.role === 'admin' && user.id !== approval.edited_by;
}

export function canReadRecord(user, record) {
  if (user.role === 'admin' || user.role === 'superAdmin') {
    return record.school_id === user.schoolId;
  }

  if (!user.classIds.includes(record.class_id)) return false;

  if (user.role === 'student') {
    if (['class', 'exam', 'enrollment'].includes(record.entity_type)) return true;
    return record.student_id === user.studentId;
  }

  return user.role === 'teacher' || user.role === 'coUser';
}

export function canWriteRecord(user, record) {
  if (!ENTITY_TYPES.has(record.entityType)) return false;
  if (!record.classId) return false;
  if (user.role === 'admin') return true;
  if (user.role === 'superAdmin') return false;
  if (!user.classIds.includes(record.classId)) return false;
  if (
    ['student', 'enrollment', 'attendance', 'score', 'grade'].includes(record.entityType) &&
    !record.studentId
  ) {
    return false;
  }
  if (user.role === 'student') return false;
  if (user.role === 'teacher') return true;

  return (
    user.role === 'coUser' &&
    CO_USER_WRITE_TYPES.has(record.entityType) &&
    record.payload?.status === 'draft' &&
    record.payload?.approved !== true &&
    record.payload?.approvedBy == null &&
    record.payload?.approved_by == null
  );
}

export function canModifyExistingRecord(user, existing) {
  if (user.role !== 'coUser') return true;
  return (
    existing.created_by === user.id &&
    existing.approved_by == null &&
    existing.payload?.status === 'draft'
  );
}

const STUDENT_FIELDS = {
  class: ['id', 'name', 'schoolName', 'subjects', 'is_active', 'archived_at'],
  student: ['id', 'studentNo', 'name', 'lrnOrId', 'is_active', 'archived_at'],
  enrollment: ['id', 'classId', 'subject', 'schedule', 'days', 'time', 'room', 'is_active'],
  exam: ['id', 'title', 'classId', 'subject', 'date', 'term', 'component', 'itemCount'],
  attendance: ['date', 'subject', 'slot', 'status', 'approved'],
  score: [
    'kind',
    'examId',
    'studentNo',
    'set',
    'scannedAt',
    'items',
    'score',
    'maxScore',
    'percentage',
    'passed',
    'needsReviewCount',
    'activityId',
    'studentId',
  ],
  grade: [
    'kind',
    'subject',
    'term',
    'studentId',
    'wwScore',
    'wwHps',
    'wwPS',
    'wwWS',
    'ptScore',
    'ptHps',
    'ptPS',
    'ptWS',
    'st1PS',
    'st2PS',
    'tePS',
    'exPS',
    'exWS',
    'initialGrade',
    'termGrade',
    'missingCount',
    'descriptor',
    'passing',
  ],
  activity: ['title', 'subject', 'date', 'component', 'term', 'hps'],
};

export function projectRecordForStudent(record) {
  const allowedFields = STUDENT_FIELDS[record.entity_type];
  if (!allowedFields) return record;
  const payload = Object.fromEntries(
    Object.entries(record.payload || {}).filter(([key]) => allowedFields.includes(key))
  );
  return { ...record, payload };
}
