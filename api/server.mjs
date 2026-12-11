import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import cors from 'cors';
import express from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import helmet from 'helmet';
import jwt from 'jsonwebtoken';
import nodemailer from 'nodemailer';
import pg from 'pg';
import { z } from 'zod';
import { getPasswordPolicyError } from './passwordPolicy.mjs';
import {
  buildPasswordResetUrl,
  createPasswordResetToken,
  hashPasswordResetToken,
  normalizePasswordResetOrigin,
} from './passwordResetTokens.mjs';
import {
  canManageAccounts,
  canReviewApproval,
  canModifyExistingRecord,
  canReadRecord,
  canWriteRecord,
  projectRecordForStudent,
  ENTITY_TYPES,
} from './authorization.mjs';
import { canonicalJson, signIntegrity, verifyIntegrity } from './integrity.mjs';

const { Pool } = pg;
const PORT = Number(process.env.API_PORT || 3000);
const JWT_SECRET = process.env.JWT_SECRET || '';
const HMAC_SECRET = process.env.HMAC_SECRET || '';
const TURNSTILE_SECRET_KEY = process.env.TURNSTILE_SECRET_KEY || '';
const SUPABASE_URL = process.env.SUPABASE_URL || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const DATABASE_URL = process.env.DATABASE_URL || '';
const PASSWORD_RESET_ORIGIN = process.env.PASSWORD_RESET_ORIGIN || process.env.CLIENT_ORIGIN || '';
const SMTP_HOST = process.env.SMTP_HOST || '';
const SMTP_PORT = Number(process.env.SMTP_PORT || 587);
const SMTP_USER = process.env.SMTP_USER || '';
const SMTP_PASSWORD = process.env.SMTP_PASSWORD || '';
const SMTP_FROM = process.env.SMTP_FROM || '';
const app = express();
const pool = new Pool({ connectionString: DATABASE_URL, max: 40 });
const DUMMY_PASSWORD_HASH = bcrypt.hashSync(randomUUID(), 12);
const resetMailer = SMTP_HOST && SMTP_USER && SMTP_PASSWORD && SMTP_FROM &&
  Number.isInteger(SMTP_PORT) && SMTP_PORT > 0 && SMTP_PORT < 65536
  ? nodemailer.createTransport({
      host: SMTP_HOST,
      port: SMTP_PORT,
      secure: SMTP_PORT === 465,
      requireTLS: SMTP_PORT !== 465 &&
        (process.env.NODE_ENV === 'production' || process.env.SMTP_REQUIRE_TLS !== 'false'),
      auth: { user: SMTP_USER, pass: SMTP_PASSWORD },
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 8000,
    })
  : null;

if (JWT_SECRET.length < 32) throw new Error('JWT_SECRET must be at least 32 characters.');
if (HMAC_SECRET.length < 32) throw new Error('HMAC_SECRET must be at least 32 characters.');
if (HMAC_SECRET === JWT_SECRET) throw new Error('HMAC_SECRET must be different from JWT_SECRET.');
if (!DATABASE_URL) throw new Error('DATABASE_URL is required.');

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", 'https://accounts.google.com', 'https://challenges.cloudflare.com'],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
      connectSrc: ["'self'", 'https:', 'https://challenges.cloudflare.com'],
      frameSrc: ["'self'", 'https://accounts.google.com', 'https://challenges.cloudflare.com'],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      frameAncestors: ["'none'"],
      formAction: ["'self'"],
    },
  },
  hsts: { maxAge: 31_536_000, includeSubDomains: false },
}));
app.use(cors({ origin: process.env.CLIENT_ORIGIN || false, credentials: false }));
app.use(express.json({ limit: '2mb' }));
app.use('/api', (req, res, next) => {
  const localHost = ['localhost', '127.0.0.1', '::1'].includes(req.hostname);
  if (req.secure || localHost) return next();
  return sendError(res, 426, 'HTTPS is required for school server requests.');
});
app.use('/api/auth/login', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
}));
app.use('/api/auth/forgot-password', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
}));
app.use('/api/auth/reset-password', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
}));
app.use('/api/auth/login', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => String(req.body?.email || req.ip).trim().toLowerCase(),
}));
app.use('/api/sync', rateLimit({
  windowMs: 60 * 1000,
  limit: 3000,
  standardHeaders: true,
  legacyHeaders: false,
}));
app.use('/api/sync', authenticate, rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.user?.id || ipKeyGenerator(req.ip),
}));

const loginSchema = z.object({
  email: safeText(254),
  password: z.string().min(1).max(72).refine((value) => Buffer.byteLength(value, 'utf8') <= 72),
  turnstileToken: z.string().max(4096).optional(),
}).strict();
const userSchema = z.object({
  email: z.string().email().max(254),
  name: safeText(160),
  password: z.string().min(8).max(72).refine((value) => getPasswordPolicyError(value) === null),
  role: z.enum(['student', 'teacher', 'coUser', 'admin', 'superAdmin']),
  studentId: safeText(160).optional(),
  supervisorUserId: z.string().uuid().optional(),
  classIds: z.array(z.string().trim().min(1).max(160).refine(isSafeText)).max(500).default([]),
}).strict();
const passwordResetSchema = z.object({
  password: z.string().min(8).max(72).refine((value) => getPasswordPolicyError(value) === null),
}).strict();
const forgotPasswordSchema = z.object({
  email: z.string().email().max(254),
}).strict();
const emailPasswordResetSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  password: z.string().min(8).max(72).refine((value) => getPasswordPolicyError(value) === null),
  confirmPassword: z.string().min(1).max(72),
}).strict().refine((value) => value.password === value.confirmPassword, {
  path: ['confirmPassword'],
  message: 'New password and confirmation do not match.',
});
const avatarUploadSchema = z.object({
  userId: z.string().uuid(),
  imageData: z.string().max(80_000).regex(/^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/),
}).strict();
const accountUpdateSchema = z.object({
  isActive: z.boolean().optional(),
  role: z.enum(['student', 'teacher', 'coUser', 'admin', 'superAdmin']).optional(),
  studentId: safeText(160).nullable().optional(),
  supervisorUserId: z.string().uuid().nullable().optional(),
  classIds: z.array(z.string().trim().min(1).max(160).refine(isSafeText)).max(500).optional(),
  reason: safeText(500).optional(),
}).strict().refine((input) => Object.keys(input).length > 0);
const syncRecordSchema = z.object({
  clientId: z.string().min(1).max(200),
  entityType: z.string().refine((value) => ENTITY_TYPES.has(value) && value !== 'grade'),
  classId: z.string().min(1).max(160),
  studentId: z.string().max(160).optional().nullable(),
  payload: z.record(z.string().max(120).refine(isSafeText), z.unknown())
    .superRefine(validatePayload)
    .transform((payload) => {
      const clean = { ...payload };
      delete clean.is_active;
      delete clean.archived_at;
      return clean;
    }),
  clientUpdatedAt: z.string().datetime({ offset: true }),
  isActive: z.boolean().default(true),
  justification: safeText(1000).optional().default(''),
}).strict();

function isSafeText(value) {
  return !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(value);
}

function safeText(maxLength) {
  return z.string().trim().min(1).max(maxLength).refine(isSafeText);
}

function validatePayload(payload, context) {
  const json = JSON.stringify(payload);
  if (Buffer.byteLength(json, 'utf8') > 64_000) {
    context.addIssue({ code: 'custom', message: 'Record payload exceeds the allowed size.' });
    return;
  }
  const inspect = (value, depth = 0) => {
    if (depth > 8) return false;
    if (typeof value === 'string') return value.length <= 4000 && isSafeText(value);
    if (Array.isArray(value)) return value.length <= 1000 && value.every((item) => inspect(item, depth + 1));
    if (value && typeof value === 'object') {
      return Object.entries(value).every(([key, item]) =>
        key.length <= 120 && isSafeText(key) && inspect(item, depth + 1)
      );
    }
    return value === null || ['boolean', 'number'].includes(typeof value);
  };
  if (!inspect(payload)) context.addIssue({ code: 'custom', message: 'Record payload contains invalid text or structure.' });
  const reservedFields = [
    'approvedBy', 'approved_by', 'createdBy', 'created_by', 'updatedBy', 'updated_by',
    'recordHash', 'record_hash', 'syncVersion', 'sync_version', 'schoolId', 'school_id',
    'role', 'approved',
  ];
  if (reservedFields.some((field) => Object.hasOwn(payload, field))) {
    context.addIssue({ code: 'custom', message: 'Record payload contains server-managed fields.' });
  }
  const score = payload.score;
  const maxScore = payload.maxScore ?? payload.max_score;
  if (score !== undefined && maxScore !== undefined) {
    const percentage = payload.percentage;
    if (
      typeof score !== 'number' ||
      typeof maxScore !== 'number' ||
      !Number.isFinite(score) ||
      !Number.isFinite(maxScore) ||
      maxScore <= 0 ||
      score < 0 ||
      score > maxScore ||
      typeof percentage !== 'number' ||
      !Number.isFinite(percentage) ||
      Math.abs(percentage - (score / maxScore) * 100) > 0.01
    ) {
      context.addIssue({ code: 'custom', message: 'Score totals are invalid or inconsistent.' });
    }
  }
}

function timestamp(value) {
  return value ? new Date(value).toISOString() : null;
}

function recordIntegrityMaterial(record) {
  return {
    schoolId: record.school_id,
    clientId: record.client_id,
    entityType: record.entity_type,
    classId: record.class_id,
    studentId: record.student_id,
    payload: record.payload,
    updatedAt: timestamp(record.updated_at),
    clientUpdatedAt: timestamp(record.client_updated_at),
    syncVersion: Number(record.sync_version),
    createdBy: record.created_by,
    updatedBy: record.updated_by,
    approvedBy: record.approved_by,
    isActive: record.is_active,
    archivedAt: timestamp(record.archived_at),
  };
}

function auditIntegrityMaterial(entry) {
  return {
    id: entry.id,
    schoolId: entry.school_id,
    actorId: entry.actor_id,
    action: entry.action,
    entityType: entry.entity_type,
    clientId: entry.client_id,
    occurredAt: timestamp(entry.occurred_at),
  };
}

function approvalIntegrityMaterial(entry) {
  return {
    id: entry.id,
    schoolId: entry.school_id,
    recordId: entry.record_id,
    entityType: entry.entity_type,
    clientId: entry.client_id,
    classId: entry.class_id,
    studentId: entry.student_id,
    beforeSnapshot: entry.before_snapshot,
    proposedRecord: entry.proposed_record,
    editedBy: entry.edited_by,
    submittedAt: timestamp(entry.submitted_at),
    justification: entry.justification,
    status: entry.status,
    reviewedBy: entry.reviewed_by,
    reviewedAt: timestamp(entry.reviewed_at),
    reviewReason: entry.review_reason,
  };
}

function versionIntegrityMaterial(version) {
  return {
    id: version.id,
    recordId: version.record_id,
    schoolId: version.school_id,
    syncVersion: Number(version.sync_version),
    snapshot: version.snapshot,
    recordedAt: timestamp(version.recorded_at),
  };
}

async function writeAudit(db, { schoolId, actorId, action, entityType = null, clientId = null }) {
  const entry = {
    id: randomUUID(),
    school_id: schoolId,
    actor_id: actorId,
    action,
    entity_type: entityType,
    client_id: clientId,
    occurred_at: new Date(),
  };
  await db.query(
    `INSERT INTO audit_logs (id, school_id, actor_id, action, entity_type, client_id, occurred_at, integrity_hash)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      entry.id,
      entry.school_id,
      entry.actor_id,
      entry.action,
      entry.entity_type,
      entry.client_id,
      entry.occurred_at,
      signIntegrity(auditIntegrityMaterial(entry), HMAC_SECRET),
    ]
  );
}

async function writeRecordVersion(db, { recordId, schoolId, syncVersion, snapshot }) {
  const version = {
    id: randomUUID(),
    record_id: recordId,
    school_id: schoolId,
    sync_version: Number(syncVersion),
    snapshot,
    recorded_at: new Date(),
  };
  await db.query(
    `INSERT INTO sync_record_versions (
       id, record_id, school_id, sync_version, snapshot, recorded_at, integrity_hash
     ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      version.id,
      version.record_id,
      version.school_id,
      version.sync_version,
      JSON.stringify(version.snapshot),
      version.recorded_at,
      signIntegrity(versionIntegrityMaterial(version), HMAC_SECRET),
    ]
  );
}

async function writeSecurityEvent(req, event) {
  const entry = {
    id: randomUUID(),
    school_id: req.user?.schoolId || null,
    actor_id: req.user?.id || null,
    event,
    request_path: req.path.slice(0, 500),
    occurred_at: new Date(),
  };
  await pool.query(
    `INSERT INTO security_events (id, school_id, actor_id, event, request_path, occurred_at, integrity_hash)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      entry.id,
      entry.school_id,
      entry.actor_id,
      entry.event,
      entry.request_path,
      entry.occurred_at,
      signIntegrity(entry, HMAC_SECRET),
    ]
  );
  if (entry.school_id && entry.actor_id) {
    await writeAudit(pool, {
      schoolId: entry.school_id,
      actorId: entry.actor_id,
      action: `Security event: ${event}`,
    });
  }
}

async function forbidden(req, res, message, event = 'Forbidden authorization attempt') {
  await writeSecurityEvent(req, event);
  return sendError(res, 403, message);
}

async function backfillIntegrityHashes() {
  const records = await pool.query('SELECT * FROM sync_records WHERE record_hash IS NULL ORDER BY id');
  for (const record of records.rows) {
    await pool.query(
      'UPDATE sync_records SET record_hash = $2 WHERE id = $1 AND record_hash IS NULL',
      [record.id, signIntegrity(recordIntegrityMaterial(record), HMAC_SECRET)]
    );
  }
  const entries = await pool.query('SELECT * FROM audit_logs WHERE integrity_hash IS NULL ORDER BY id');
  for (const entry of entries.rows) {
    await pool.query(
      'UPDATE audit_logs SET integrity_hash = $2 WHERE id = $1 AND integrity_hash IS NULL',
      [entry.id, signIntegrity(auditIntegrityMaterial(entry), HMAC_SECRET)]
    );
  }
  const versions = await pool.query(
    'SELECT * FROM sync_record_versions WHERE integrity_hash IS NULL ORDER BY id'
  );
  for (const version of versions.rows) {
    await pool.query(
      'UPDATE sync_record_versions SET integrity_hash = $2 WHERE id = $1 AND integrity_hash IS NULL',
      [version.id, signIntegrity(versionIntegrityMaterial(version), HMAC_SECRET)]
    );
  }
}

async function validateScoreRecord(db, schoolId, actorId, record) {
  if (record.entityType !== 'score') return true;
  if (!record.studentId) return false;
  const student = await db.query(
    `SELECT payload FROM sync_records
     WHERE school_id = $1 AND entity_type = 'student' AND client_id = $2
       AND class_id = $3 AND is_active = true`,
    [schoolId, record.studentId, record.classId]
  );
  if (student.rowCount === 0) return false;

  if (record.payload.kind === 'paper') {
    const examId = record.payload.examId;
    const set = record.payload.set;
    if (typeof examId !== 'string' || !['A', 'B', 'C', 'D'].includes(String(set))) return false;
    const pendingExam = await db.query(
      `SELECT proposal.proposed_record->'payload' AS payload
       FROM pending_approvals proposal
       WHERE proposal.school_id = $1 AND proposal.entity_type = 'exam'
         AND proposal.client_id = $2 AND proposal.edited_by = $3
         AND proposal.status = 'PENDING_APPROVAL'
       ORDER BY proposal.submitted_at DESC LIMIT 1`,
      [schoolId, examId, actorId]
    );
    const examResult = pendingExam.rowCount
      ? pendingExam
      : await db.query(
          `SELECT payload FROM sync_records
           WHERE school_id = $1 AND entity_type = 'exam' AND client_id = $2
             AND class_id = $3 AND is_active = true`,
          [schoolId, examId, record.classId]
        );
    if (examResult.rowCount === 0) return false;
    const exam = examResult.rows[0].payload;
    const keys = exam.keysBySet?.[set] || exam.keysBySet?.A;
    if (
      !Number.isSafeInteger(exam.itemCount) ||
      exam.itemCount < 1 ||
      exam.itemCount > 1000 ||
      !Number.isFinite(exam.passingRate) ||
      !Array.isArray(keys) ||
      !Array.isArray(record.payload.items) ||
      typeof record.payload.score !== 'number' ||
      typeof record.payload.maxScore !== 'number' ||
      typeof record.payload.percentage !== 'number' ||
      typeof record.payload.needsReviewCount !== 'number' ||
      typeof record.payload.passed !== 'boolean'
    ) return false;
    if (keys.some((entry) =>
      !Number.isSafeInteger(entry?.item) ||
      typeof entry.points !== 'number' ||
      !Number.isFinite(entry.points) ||
      entry.points < 0 ||
      !Array.isArray(entry.answers) ||
      !entry.answers.every((answer) => typeof answer === 'string') ||
      typeof entry.bonus !== 'boolean'
    )) return false;
    if (record.payload.studentNo !== student.rows[0].payload.studentNo) return false;
    const keyByItem = new Map(keys.map((entry) => [entry.item, entry]));
    let score = 0;
    let maxScore = 0;
    let needsReviewCount = 0;
    for (let itemNo = 1; itemNo <= exam.itemCount; itemNo += 1) {
      const answer = keyByItem.get(itemNo);
      const points = typeof answer?.points === 'number' ? answer.points : 1;
      maxScore += points;
      const scanned = record.payload.items.find((item) => item?.item === itemNo);
      if (!scanned) continue;
      if (scanned.status === 'review' && !Array.isArray(scanned.manualOverride)) needsReviewCount += 1;
      const selected = Array.isArray(scanned.manualOverride)
        ? scanned.manualOverride
        : scanned.selected;
      if (!Array.isArray(selected) || !selected.every((answer) => typeof answer === 'string')) return false;
      if (answer?.bonus) score += points;
      else if (
        Array.isArray(selected) &&
        selected.length === 1 &&
        answer?.answers?.includes(selected[0])
      ) score += points;
    }
    const percentage = maxScore > 0 ? (score / maxScore) * 100 : 0;
    return (
      record.payload.score === score &&
      record.payload.maxScore === maxScore &&
      record.payload.needsReviewCount === needsReviewCount &&
      record.payload.percentage === percentage &&
      record.payload.passed === (percentage >= Number(exam.passingRate))
    );
  }

  if (record.payload.kind === 'activity') {
    const activityId = record.payload.activityId;
    if (typeof activityId !== 'string' || record.payload.studentId !== record.studentId) return false;
    const activity = await db.query(
      `SELECT payload FROM sync_records
       WHERE school_id = $1 AND entity_type = 'activity' AND client_id = $2
         AND class_id = $3 AND is_active = true`,
      [schoolId, activityId, record.classId]
    );
    if (activity.rowCount === 0) return false;
    const score = record.payload.score;
    return typeof score === 'number' &&
      Number.isFinite(score) &&
      score >= 0 &&
      score <= Number(activity.rows[0].payload.hps);
  }
  return false;
}

app.get('/api/admin/users', authenticate, async (req, res) => {
  if (!['admin', 'superAdmin'].includes(req.user.role)) {
    return forbidden(req, res, 'Administrator access required.', 'Unauthorized account directory access');
  }
  const requestedLimit = Number(req.query.limit);
  const requestedOffset = Number(req.query.offset);
  const limit = Number.isSafeInteger(requestedLimit) && requestedLimit > 0
    ? Math.min(50, requestedLimit)
    : 50;
  const offset = Number.isSafeInteger(requestedOffset) && requestedOffset >= 0
    ? requestedOffset
    : 0;
  const result = await pool.query(
    `SELECT u.id, u.email, u.name, u.role, u.student_id, u.supervisor_user_id,
            (u.avatar_path IS NOT NULL) AS has_avatar,
            u.is_active, u.archived_at,
            COALESCE(array_agg(s.class_id) FILTER (WHERE s.class_id IS NOT NULL AND s.is_active), '{}') AS class_ids
     FROM users u
     LEFT JOIN user_class_scopes s ON s.user_id = u.id
     WHERE u.school_id = $1
     GROUP BY u.id
     ORDER BY u.name
     LIMIT $2 OFFSET $3`,
    [req.user.schoolId, limit + 1, offset]
  );
  return res.json({
    users: result.rows.slice(0, limit),
    hasMore: result.rows.length > limit,
    nextOffset: result.rows.length > limit ? offset + limit : null,
  });
});

app.patch('/api/admin/users/:id', authenticate, async (req, res) => {
  if (!canManageAccounts(req.user)) {
    return forbidden(req, res, 'Only a super administrator can modify accounts or roles.', 'Unauthorized account modification attempt');
  }
  const parsedId = z.string().uuid().safeParse(req.params.id);
  if (!parsedId.success) return sendError(res, 400, 'Invalid user ID.');
  const input = accountUpdateSchema.safeParse(req.body);
  if (!input.success) return sendError(res, 400, 'Invalid account update.');
  if (input.data.isActive === false && !input.data.reason) {
    return sendError(res, 400, 'A reason is required before archiving an account.');
  }
  if (input.data.isActive === false && parsedId.data === req.user.id) {
    return sendError(res, 409, 'You cannot archive the account currently in use.');
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT id FROM schools WHERE id = $1 FOR UPDATE', [req.user.schoolId]);
    const target = await client.query(
      'SELECT id, role, is_active FROM users WHERE id = $1 AND school_id = $2 FOR UPDATE',
      [parsedId.data, req.user.schoolId]
    );
    if (!target.rows[0]) {
      await client.query('ROLLBACK');
      return sendError(res, 404, 'User not found.');
    }
    const role = input.data.role ?? target.rows[0].role;
    const isActive = input.data.isActive ?? target.rows[0].is_active;
    const classIdsResult = await client.query(
      'SELECT class_id FROM user_class_scopes WHERE user_id = $1 AND is_active = true ORDER BY class_id',
      [parsedId.data]
    );
    const classIds = [...new Set(input.data.classIds ?? classIdsResult.rows.map((scope) => scope.class_id))];
    const studentId = role === 'student'
      ? input.data.studentId ?? target.rows[0].student_id
      : null;
    const supervisorUserId = role === 'coUser'
      ? input.data.supervisorUserId ?? target.rows[0].supervisor_user_id
      : null;

    if (role === 'student' && !studentId) {
      await client.query('ROLLBACK');
      return sendError(res, 400, 'Student ID is required for student accounts.');
    }
    if (role === 'coUser' && !supervisorUserId) {
      await client.query('ROLLBACK');
      return sendError(res, 400, 'A cooperating teacher is required for co-user accounts.');
    }
    if (role === 'coUser') {
      const supervisor = await client.query(
        `SELECT id FROM users
         WHERE id = $1 AND school_id = $2 AND role = 'teacher' AND is_active = true`,
        [supervisorUserId, req.user.schoolId]
      );
      if (supervisor.rowCount === 0) {
        await client.query('ROLLBACK');
        return sendError(res, 400, 'Cooperating teacher must be an active teacher in this school.');
      }
      const supervisorScopes = await client.query(
        'SELECT class_id FROM user_class_scopes WHERE user_id = $1 AND is_active = true',
        [supervisorUserId]
      );
      const allowedClasses = new Set(supervisorScopes.rows.map((scope) => scope.class_id));
      if (classIds.some((classId) => !allowedClasses.has(classId))) {
        await client.query('ROLLBACK');
        return sendError(res, 400, 'Co-user class scopes must be assigned to the cooperating teacher.');
      }
    }
    if (!isActive && target.rows[0].role === 'superAdmin') {
      const activeAdmins = await client.query(
        `SELECT count(*)::int AS count FROM users
         WHERE school_id = $1 AND role = 'superAdmin' AND is_active = true`,
        [req.user.schoolId]
      );
      if (activeAdmins.rows[0].count <= 1) {
        await client.query('ROLLBACK');
        return sendError(res, 409, 'The last active super administrator cannot be archived.');
      }
    }
    const updated = await client.query(
      `UPDATE users SET is_active = $2, role = $3, student_id = $4, supervisor_user_id = $5,
       archived_at = CASE WHEN $2 THEN NULL ELSE COALESCE(archived_at, now()) END,
       updated_at = now(), sync_version = sync_version + 1, updated_by = $6
       WHERE id = $1
       RETURNING id, email, name, role, student_id, supervisor_user_id, is_active, archived_at`,
      [parsedId.data, isActive, role, studentId, supervisorUserId, req.user.id]
    );
    if (input.data.classIds || input.data.role) {
      await client.query(
        'UPDATE user_class_scopes SET is_active = false, archived_at = now() WHERE user_id = $1',
        [parsedId.data]
      );
      for (const classId of classIds) {
        await client.query(
          `INSERT INTO user_class_scopes (user_id, class_id, is_active, archived_at)
           VALUES ($1, $2, true, NULL)
           ON CONFLICT (user_id, class_id) DO UPDATE SET is_active = true, archived_at = NULL`,
          [parsedId.data, classId]
        );
      }
    }
    const actions = [
      input.data.role && input.data.role !== target.rows[0].role ? `Changed role to ${role}` : '',
      input.data.isActive === false ? `Archived account: ${input.data.reason}` : '',
      input.data.isActive === true && !target.rows[0].is_active ? 'Reactivated account' : '',
      input.data.classIds ? 'Updated class scopes' : '',
    ].filter(Boolean);
    await writeAudit(client, {
      schoolId: req.user.schoolId,
      actorId: req.user.id,
      action: actions.join('; ') || 'Updated account profile',
      entityType: 'user',
      clientId: parsedId.data,
    });
    await client.query('COMMIT');
    return res.json({ user: updated.rows[0] });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
});

app.patch('/api/admin/users/:id/password', authenticate, async (req, res) => {
  if (!canManageAccounts(req.user)) {
    return forbidden(req, res, 'Only a super administrator can reset account passwords.', 'Unauthorized password reset attempt');
  }
  const parsedId = z.string().uuid().safeParse(req.params.id);
  if (!parsedId.success) return sendError(res, 400, 'Invalid user ID.');
  const passwordError = getPasswordPolicyError(req.body?.password);
  if (passwordError) return sendError(res, 400, passwordError);
  const parsed = passwordResetSchema.safeParse(req.body);
  if (!parsed.success) return sendError(res, 400, 'Invalid password.');
  const passwordHash = await bcrypt.hash(parsed.data.password, 12);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const updated = await client.query(
      `UPDATE users SET password_hash = $3, updated_at = now(), sync_version = sync_version + 1, updated_by = $4
       WHERE id = $1 AND school_id = $2
       RETURNING id`,
      [parsedId.data, req.user.schoolId, passwordHash, req.user.id]
    );
    if (!updated.rows[0]) {
      await client.query('ROLLBACK');
      return sendError(res, 404, 'User not found.');
    }
    await writeAudit(client, {
      schoolId: req.user.schoolId,
      actorId: req.user.id,
      action: 'Reset account password',
      entityType: 'user',
      clientId: parsedId.data,
    });
    await client.query('COMMIT');
    return res.json({ ok: true });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
});

function sendError(res, status, message) {
  return res.status(status).json({ error: message });
}

async function initializeDatabase() {
  const schema = await readFile(new URL('./schema.sql', import.meta.url), 'utf8');
  await pool.query(schema);
  await backfillIntegrityHashes();

  const schoolName = process.env.BOOTSTRAP_SCHOOL_NAME?.trim();
  const adminEmail = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  const adminName = process.env.BOOTSTRAP_ADMIN_NAME?.trim();
  if (!schoolName || !adminEmail || !adminPassword || !adminName) {
    throw new Error('Bootstrap school and admin environment variables are required.');
  }
  if (
    adminPassword.length < 8 ||
    adminPassword.length > 72 ||
    getPasswordPolicyError(adminPassword)
  ) {
    throw new Error(`Invalid BOOTSTRAP_ADMIN_PASSWORD: ${getPasswordPolicyError(adminPassword) || 'password must be 8 to 72 UTF-8 bytes.'}`);
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    let school = await client.query('SELECT id FROM schools WHERE name = $1 ORDER BY created_at LIMIT 1', [schoolName]);
    if (school.rowCount === 0) {
      school = await client.query('INSERT INTO schools (name) VALUES ($1) RETURNING id', [schoolName]);
    }

    const existing = await client.query(
      'SELECT id FROM users WHERE school_id = $1 AND email = $2',
      [school.rows[0].id, adminEmail]
    );
    if (existing.rowCount === 0) {
      const passwordHash = await bcrypt.hash(adminPassword, 12);
      const created = await client.query(
        `INSERT INTO users (school_id, email, name, password_hash, role)
         VALUES ($1, $2, $3, $4, 'superAdmin') RETURNING id`,
        [school.rows[0].id, adminEmail, adminName, passwordHash]
      );
      await writeAudit(client, {
        schoolId: school.rows[0].id,
        actorId: created.rows[0].id,
        action: 'Bootstrapped first super administrator account',
        entityType: 'user',
        clientId: created.rows[0].id,
      });
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function authenticate(req, res, next) {
  const authorization = req.header('authorization') || '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  if (!token) {
    await writeSecurityEvent(req, 'Unauthenticated API access attempt');
    return sendError(res, 401, 'Authentication required.');
  }

  let claims;
  try {
    claims = jwt.verify(token, JWT_SECRET, {
      algorithms: ['HS256'],
      issuer: 'bantayaral-school-server',
    });
  } catch {
    await writeSecurityEvent(req, 'Invalid or expired access token');
    return sendError(res, 401, 'Invalid or expired access token.');
  }
  if (typeof claims !== 'object' || typeof claims.sub !== 'string') {
    await writeSecurityEvent(req, 'Malformed access token claims');
    return sendError(res, 401, 'Invalid access token.');
  }
  const result = await pool.query(
    `SELECT id, school_id, email, name, role, student_id, supervisor_user_id, is_active, sync_version
     FROM users WHERE id = $1`,
    [claims.sub]
  );
  const row = result.rows[0];
  if (
    !row ||
    !row.is_active ||
    claims.role !== row.role ||
    claims.schoolId !== row.school_id ||
    claims.authVersion !== Number(row.sync_version)
  ) {
    await writeSecurityEvent(req, 'Access token claims do not match an active account');
    return sendError(res, 401, 'Account is inactive or its access claims have changed.');
  }

  if (row.role === 'coUser') {
    const supervisor = await pool.query(
      `SELECT id FROM users
       WHERE id = $1 AND school_id = $2 AND role = 'teacher' AND is_active = true`,
      [row.supervisor_user_id, row.school_id]
    );
    if (supervisor.rowCount === 0) {
      req.user = { id: row.id, schoolId: row.school_id };
      await writeSecurityEvent(req, 'Co-user account has no active cooperating teacher');
      return sendError(res, 403, 'The cooperating teacher account is inactive.');
    }
  }
  const scopeResult = row.role === 'coUser'
    ? await pool.query(
        `SELECT scope.class_id FROM user_class_scopes scope
         INNER JOIN user_class_scopes supervisor_scope
           ON supervisor_scope.class_id = scope.class_id
         WHERE scope.user_id = $1 AND scope.is_active = true
           AND supervisor_scope.user_id = $2 AND supervisor_scope.is_active = true
         ORDER BY scope.class_id`,
        [row.id, row.supervisor_user_id]
      )
    : await pool.query(
        'SELECT class_id FROM user_class_scopes WHERE user_id = $1 AND is_active = true ORDER BY class_id',
        [row.id]
      );
  req.user = {
    id: row.id,
    schoolId: row.school_id,
    email: row.email,
    name: row.name,
    role: row.role,
    studentId: row.student_id,
    supervisorUserId: row.supervisor_user_id,
    classIds: scopeResult.rows.map((scope) => scope.class_id),
  };
  return next();
}

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    return res.json({ status: 'ok' });
  } catch {
    return sendError(res, 503, 'Database unavailable.');
  }
});

async function verifyTurnstile(token, remoteIp) {
  if (!TURNSTILE_SECRET_KEY) return true;
  if (!token) return false;
  const body = new URLSearchParams({
    secret: TURNSTILE_SECRET_KEY,
    response: token,
    remoteip: remoteIp,
  });
  const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Turnstile verification returned HTTP ${response.status}.`);
  const result = await response.json();
  return result.success === true;
}

app.post('/api/auth/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return sendError(res, 400, 'Enter a valid account ID/email and password.');

  try {
    if (!(await verifyTurnstile(parsed.data.turnstileToken, req.ip))) {
      await writeSecurityEvent(req, 'Turnstile login verification failed');
      return sendError(res, 403, 'Complete the anti-abuse challenge and try again.');
    }
  } catch {
    await writeSecurityEvent(req, 'Turnstile login verification unavailable');
    return sendError(res, 503, 'Anti-abuse verification is temporarily unavailable.');
  }

  const identifier = parsed.data.email.trim();
  const isEmail = identifier.includes('@');
  const result = await pool.query(
    `SELECT id, school_id, email, name, role, student_id, password_hash, is_active, sync_version
     FROM users
     WHERE ${isEmail ? 'lower(email) = $1' : "role = 'student' AND student_id = $1"}`,
    [isEmail ? identifier.toLowerCase() : identifier]
  );
  const row = result.rows[0];
  const passwordMatches = await bcrypt.compare(
    parsed.data.password,
    row?.password_hash || DUMMY_PASSWORD_HASH
  );
  if (!row || !row.is_active || !passwordMatches) {
    await writeSecurityEvent(req, 'Invalid sign-in attempt');
    return sendError(res, 401, 'Incorrect account ID/email or password.');
  }

  const token = jwt.sign(
    { role: row.role, schoolId: row.school_id, authVersion: Number(row.sync_version) },
    JWT_SECRET,
    { subject: row.id, expiresIn: '8h', issuer: 'bantayaral-school-server' }
  );
  return res.json({
    token,
    expiresIn: 28800,
    user: {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
      studentId: row.student_id,
    },
  });
});

app.post('/api/auth/forgot-password', async (req, res) => {
  const parsed = forgotPasswordSchema.safeParse(req.body);
  if (!parsed.success) return sendError(res, 400, 'Enter a valid school email address.');
  if (!resetMailer || !PASSWORD_RESET_ORIGIN) {
    return sendError(res, 503, 'Password reset email is not configured. Contact the Technical/System Admin.');
  }
  let resetOrigin;
  try {
    resetOrigin = normalizePasswordResetOrigin(PASSWORD_RESET_ORIGIN);
  } catch {
    return sendError(res, 503, 'Password reset email is not configured. Contact the Technical/System Admin.');
  }

  const client = await pool.connect();
  let resetUser;
  let rawToken;
  let tokenHash;
  try {
    await client.query('BEGIN');
    const result = await client.query(
      'SELECT id, school_id, email FROM users WHERE lower(email) = $1 AND is_active = true FOR UPDATE',
      [parsed.data.email.trim().toLowerCase()]
    );
    resetUser = result.rows[0];
    if (!resetUser) {
      await client.query('ROLLBACK');
      return res.status(202).json({
        message: 'If an active account uses that email, a secure reset link will be sent.',
      });
    }

    rawToken = createPasswordResetToken();
    tokenHash = hashPasswordResetToken(rawToken);
    await client.query(
      'UPDATE password_reset_tokens SET used_at = now() WHERE user_id = $1 AND used_at IS NULL',
      [resetUser.id]
    );
    await client.query(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
       VALUES ($1, $2, now() + interval '30 minutes')`,
      [resetUser.id, tokenHash]
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }

  const resetUrl = buildPasswordResetUrl(resetOrigin, rawToken);
  setImmediate(() => {
    void resetMailer.sendMail({
      from: SMTP_FROM,
      to: resetUser.email,
      subject: 'Reset your BantayAral password',
      text: `Use this one-time link within 30 minutes to choose a new BantayAral password: ${resetUrl}\n\nIf you did not request this, ignore this email.`,
      html: `<p>Use this one-time link within 30 minutes to choose a new BantayAral password:</p><p><a href="${resetUrl}">Reset password</a></p><p>If you did not request this, ignore this email.</p>`,
    }).catch(async (error) => {
      const code = error && typeof error === 'object' && 'code' in error
        ? String(error.code).slice(0, 40)
        : 'unknown';
      console.error('Password reset email delivery failed.', { code });
      try {
        await pool.query(
          'UPDATE password_reset_tokens SET used_at = now() WHERE token_hash = $1 AND used_at IS NULL',
          [tokenHash]
        );
      } catch {
        console.error('Could not invalidate an undelivered password reset token.');
      }
    });
  });
  return res.status(202).json({
    message: 'If an active account uses that email, a secure reset link will be sent.',
  });
});

app.post('/api/auth/reset-password', async (req, res) => {
  if (req.body?.password !== req.body?.confirmPassword) {
    return sendError(res, 400, 'New password and confirmation do not match.');
  }
  const passwordError = getPasswordPolicyError(req.body?.password);
  if (passwordError) return sendError(res, 400, passwordError);
  const parsed = emailPasswordResetSchema.safeParse(req.body);
  if (!parsed.success) return sendError(res, 400, 'The reset link is invalid or has expired.');
  const tokenHash = hashPasswordResetToken(parsed.data.token);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `SELECT reset.id AS reset_id, account.id AS user_id, account.school_id
       FROM password_reset_tokens reset
       JOIN users account ON account.id = reset.user_id
       WHERE reset.token_hash = $1 AND reset.used_at IS NULL
         AND reset.expires_at > now() AND account.is_active = true
       FOR UPDATE OF reset, account`,
      [tokenHash]
    );
    const reset = result.rows[0];
    if (!reset) {
      await client.query('ROLLBACK');
      return sendError(res, 400, 'The reset link is invalid or has expired.');
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    await client.query(
      `UPDATE users
       SET password_hash = $2, updated_at = now(), sync_version = sync_version + 1, updated_by = $1
       WHERE id = $1`,
      [reset.user_id, passwordHash]
    );
    await client.query(
      'UPDATE password_reset_tokens SET used_at = now() WHERE user_id = $1 AND used_at IS NULL',
      [reset.user_id]
    );
    await writeAudit(client, {
      schoolId: reset.school_id,
      actorId: reset.user_id,
      action: 'Reset account password using a single-use email link',
      entityType: 'user',
      clientId: reset.user_id,
    });
    await client.query('COMMIT');
    return res.json({ ok: true });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
});

app.get('/api/auth/me', authenticate, (req, res) => {
  return res.json({ user: req.user });
});

app.post('/api/admin/upload-avatar', authenticate, async (req, res) => {
  if (!canManageAccounts(req.user)) {
    return forbidden(req, res, 'Only a super administrator can upload profile photos.', 'Unauthorized avatar upload attempt');
  }
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return sendError(res, 503, 'Private avatar storage is not configured on this server.');
  }
  const parsed = avatarUploadSchema.safeParse(req.body);
  if (!parsed.success) return sendError(res, 400, 'Upload a compressed WebP photo under 50 KB.');
  const target = await pool.query(
    'SELECT role FROM users WHERE id = $1 AND school_id = $2',
    [parsed.data.userId, req.user.schoolId]
  );
  if (!target.rows[0]) return sendError(res, 404, 'User account not found.');

  const image = Buffer.from(parsed.data.imageData.slice('data:image/webp;base64,'.length), 'base64');
  if (
    image.length < 16 ||
    image.length > 50 * 1024 ||
    image.toString('ascii', 0, 4) !== 'RIFF' ||
    image.toString('ascii', 8, 12) !== 'WEBP'
  ) {
    return sendError(res, 400, 'The uploaded bytes are not a valid WebP thumbnail under 50 KB.');
  }
  let storageOrigin;
  try {
    storageOrigin = new URL(SUPABASE_URL);
  } catch {
    return sendError(res, 503, 'Private avatar storage URL is invalid.');
  }
  if (storageOrigin.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(storageOrigin.hostname)) {
    return sendError(res, 503, 'Private avatar storage must use HTTPS.');
  }
  const objectPath = `${target.rows[0].role}/${parsed.data.userId}/${randomUUID()}.webp`;
  try {
    const upload = await fetch(
      `${storageOrigin.origin}/storage/v1/object/user-avatars/${objectPath}`,
      {
        method: 'POST',
        headers: {
          apikey: SUPABASE_SERVICE_ROLE_KEY,
          Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
          'Content-Type': 'image/webp',
          'x-upsert': 'false',
        },
        body: image,
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!upload.ok) return sendError(res, 502, 'The private avatar provider did not accept the upload.');
    await pool.query(
      'UPDATE users SET avatar_path = $1, updated_at = now(), updated_by = $2 WHERE id = $3 AND school_id = $4',
      [objectPath, req.user.id, parsed.data.userId, req.user.schoolId]
    );
    await writeAudit(pool, {
      schoolId: req.user.schoolId,
      actorId: req.user.id,
      action: `Updated profile photo for ${target.rows[0].role} account`,
      entityType: 'user_avatar',
      clientId: parsed.data.userId,
    });
    return res.json({ uploaded: true });
  } catch {
    return sendError(res, 502, 'The private avatar provider is unavailable. The account photo was not confirmed.');
  }
});

app.get('/api/avatars/:userId', authenticate, async (req, res) => {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    return sendError(res, 503, 'Private avatar storage is not configured on this server.');
  }
  const parsedId = z.string().uuid().safeParse(req.params.userId);
  if (!parsedId.success) return sendError(res, 400, 'Invalid user ID.');
  const result = await pool.query(
    `SELECT id, role, avatar_path FROM users WHERE id = $1 AND school_id = $2 AND is_active = true`,
    [parsedId.data, req.user.schoolId]
  );
  const target = result.rows[0];
  if (!target?.avatar_path) return sendError(res, 404, 'Profile photo not found.');
  const expectedAvatarPath = new RegExp(
    `^${target.role}/${target.id}/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\\.webp$`,
    'i'
  );
  if (!expectedAvatarPath.test(target.avatar_path)) {
    await writeSecurityEvent(req, 'Invalid profile avatar path detected');
    return sendError(res, 409, 'The saved profile photo reference is invalid.');
  }
  let allowed = req.user.id === target.id || ['admin', 'superAdmin'].includes(req.user.role);
  if (!allowed && ['teacher', 'coUser'].includes(req.user.role) && target.role === 'student') {
    const scope = await pool.query(
      `SELECT 1 FROM user_class_scopes viewer
       JOIN user_class_scopes student ON student.class_id = viewer.class_id
       WHERE viewer.user_id = $1 AND viewer.is_active = true
         AND student.user_id = $2 AND student.is_active = true
       LIMIT 1`,
      [req.user.id, target.id]
    );
    allowed = scope.rowCount > 0;
  }
  if (!allowed) {
    return forbidden(req, res, 'You are not allowed to view this profile photo.', 'Unauthorized avatar access attempt');
  }
  try {
    const storageOrigin = new URL(SUPABASE_URL);
    const signed = await fetch(
      `${storageOrigin.origin}/storage/v1/object/sign/user-avatars/${target.avatar_path}`,
      {
        method: 'POST',
        headers: {
          apikey: SUPABASE_SERVICE_ROLE_KEY,
          Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ expiresIn: 300 }),
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!signed.ok) return sendError(res, 502, 'Could not retrieve the private profile photo.');
    const signedResult = await signed.json();
    const signedPath = typeof signedResult.signedURL === 'string' ? signedResult.signedURL : '';
    if (!signedPath.startsWith('/object/sign/user-avatars/')) {
      return sendError(res, 502, 'The private profile photo provider returned an invalid URL.');
    }
    return res.json({
      url: new URL(`/storage/v1${signedPath}`, storageOrigin.origin).toString(),
      expiresIn: 300,
    });
  } catch {
    return sendError(res, 502, 'The private avatar provider is unavailable.');
  }
});

app.post('/api/admin/users', authenticate, async (req, res) => {
  if (!canManageAccounts(req.user)) {
    return forbidden(req, res, 'Only a super administrator can create accounts or assign roles.', 'Unauthorized account creation attempt');
  }
  const passwordError = getPasswordPolicyError(req.body?.password);
  if (passwordError) return sendError(res, 400, passwordError);
  const parsed = userSchema.safeParse(req.body);
  if (!parsed.success) return sendError(res, 400, 'Invalid user details.');
  const input = parsed.data;
  if (input.role === 'student' && !input.studentId) return sendError(res, 400, 'Student ID is required for student accounts.');
  if (input.role === 'coUser' && !input.supervisorUserId) return sendError(res, 400, 'A cooperating teacher is required for co-user accounts.');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (input.role === 'coUser') {
      const supervisor = await client.query(
        `SELECT id FROM users
         WHERE id = $1 AND school_id = $2 AND role = 'teacher' AND is_active = true`,
        [input.supervisorUserId, req.user.schoolId]
      );
      if (supervisor.rowCount === 0) {
        await client.query('ROLLBACK');
        return sendError(res, 400, 'Cooperating teacher must be an active teacher in this school.');
      }
      const supervisorScopes = await client.query(
        'SELECT class_id FROM user_class_scopes WHERE user_id = $1 AND is_active = true',
        [input.supervisorUserId]
      );
      const allowedClasses = new Set(supervisorScopes.rows.map((scope) => scope.class_id));
      if (input.classIds.some((classId) => !allowedClasses.has(classId))) {
        await client.query('ROLLBACK');
        return sendError(res, 400, 'Co-user class scopes must be assigned to the cooperating teacher.');
      }
    }

    const inserted = await client.query(
      `INSERT INTO users (school_id, email, name, password_hash, role, student_id, supervisor_user_id, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, email, name, role, student_id, supervisor_user_id, is_active`,
      [
        req.user.schoolId,
        input.email.trim().toLowerCase(),
        input.name,
        await bcrypt.hash(input.password, 12),
        input.role,
        input.studentId || null,
        input.supervisorUserId || null,
        req.user.id,
      ]
    );
    const user = inserted.rows[0];
    for (const classId of new Set(input.classIds)) {
      await client.query(
        `INSERT INTO user_class_scopes (user_id, class_id, is_active)
         VALUES ($1, $2, true)`,
        [user.id, classId]
      );
    }
    await writeAudit(client, {
      schoolId: req.user.schoolId,
      actorId: req.user.id,
      action: `Created ${input.role} account`,
      entityType: 'user',
      clientId: user.id,
    });
    await client.query('COMMIT');
    return res.status(201).json({ user: { ...user, classIds: [...new Set(input.classIds)] } });
  } catch (error) {
    await client.query('ROLLBACK');
    if (error?.code === '23505') return sendError(res, 409, 'An account with that email already exists.');
    throw error;
  } finally {
    client.release();
  }
});

app.get('/api/admin/records/:id/versions', authenticate, async (req, res) => {
  if (!['admin', 'superAdmin'].includes(req.user.role)) {
    return forbidden(req, res, 'Administrator access required.', 'Unauthorized record history access');
  }
  const recordId = z.string().uuid().safeParse(req.params.id);
  if (!recordId.success) return sendError(res, 400, 'Invalid record ID.');
  const result = await pool.query(
    `SELECT id, record_id, school_id, sync_version, snapshot, recorded_at, integrity_hash
     FROM sync_record_versions
     WHERE record_id = $1 AND school_id = $2
     ORDER BY sync_version DESC LIMIT 100`,
    [recordId.data, req.user.schoolId]
  );
  for (const version of result.rows) {
    if (!verifyIntegrity(versionIntegrityMaterial(version), version.integrity_hash, HMAC_SECRET)) {
      await writeSecurityEvent(req, 'Record version integrity verification failed');
      return sendError(res, 409, 'A record version failed integrity verification.');
    }
  }
  return res.json({
    versions: result.rows.map(({ integrity_hash: _integrityHash, ...version }) => version),
  });
});

app.get('/api/admin/audit', authenticate, async (req, res) => {
  if (!['admin', 'superAdmin'].includes(req.user.role)) {
    return forbidden(req, res, 'Administrator access required.', 'Unauthorized audit log access');
  }
  const limitValue = req.query.limit === undefined ? 100 : Number(req.query.limit);
  const offsetValue = req.query.offset === undefined ? 0 : Number(req.query.offset);
  if (
    !Number.isSafeInteger(limitValue) || limitValue < 1 || limitValue > 50 ||
    !Number.isSafeInteger(offsetValue) || offsetValue < 0
  ) {
    return sendError(res, 400, 'Invalid audit pagination values.');
  }
  const result = await pool.query(
    `SELECT audit.id, audit.school_id, audit.actor_id, users.name AS actor,
            audit.action, audit.entity_type, audit.client_id, audit.occurred_at,
            audit.integrity_hash
     FROM audit_logs audit
     INNER JOIN users ON users.id = audit.actor_id
     WHERE audit.school_id = $1
     ORDER BY audit.occurred_at DESC, audit.id DESC
     LIMIT $2 OFFSET $3`,
    [req.user.schoolId, limitValue + 1, offsetValue]
  );
  const rows = result.rows.slice(0, limitValue);
  for (const entry of rows) {
    if (!verifyIntegrity(auditIntegrityMaterial(entry), entry.integrity_hash, HMAC_SECRET)) {
      await writeSecurityEvent(req, 'Audit log integrity verification failed');
      return sendError(res, 409, 'An audit entry failed integrity verification.');
    }
  }
  return res.json({
    entries: rows.map((entry) => ({
      id: entry.id,
      actor: entry.actor,
      action: entry.action,
      entityType: entry.entity_type,
      clientId: entry.client_id,
      at: entry.occurred_at,
    })),
    hasMore: result.rows.length > limitValue,
    nextOffset: result.rows.length > limitValue ? offsetValue + limitValue : null,
  });
});

app.get('/api/portal/attendance', authenticate, async (req, res) => {
  const limit = req.query.limit === undefined ? 100 : Number(req.query.limit);
  const offset = req.query.offset === undefined ? 0 : Number(req.query.offset);
  if (
    !Number.isSafeInteger(limit) || limit < 1 || limit > 50 ||
    !Number.isSafeInteger(offset) || offset < 0
  ) return sendError(res, 400, 'Invalid attendance pagination values.');

  let result;
  if (['admin', 'superAdmin'].includes(req.user.role)) {
    result = await pool.query(
      `SELECT id, school_id, client_id, entity_type, class_id, student_id, payload,
              updated_at, client_updated_at, sync_version, created_by, approved_by,
              updated_by, record_hash, is_active, archived_at
       FROM sync_records
       WHERE school_id = $1 AND entity_type = 'attendance' AND is_active = true
       ORDER BY updated_at DESC, id DESC LIMIT $2 OFFSET $3`,
      [req.user.schoolId, limit + 1, offset]
    );
  } else if (req.user.classIds.length === 0) {
    return res.json({ records: [], hasMore: false, nextOffset: null });
  } else if (req.user.role === 'student') {
    result = await pool.query(
      `SELECT id, school_id, client_id, entity_type, class_id, student_id, payload,
              updated_at, client_updated_at, sync_version, created_by, approved_by,
              updated_by, record_hash, is_active, archived_at
       FROM sync_records
       WHERE school_id = $1 AND entity_type = 'attendance' AND is_active = true
         AND class_id = ANY($2::text[]) AND student_id = $3
       ORDER BY updated_at DESC, id DESC LIMIT $4 OFFSET $5`,
      [req.user.schoolId, req.user.classIds, req.user.studentId, limit + 1, offset]
    );
  } else {
    result = await pool.query(
      `SELECT id, school_id, client_id, entity_type, class_id, student_id, payload,
              updated_at, client_updated_at, sync_version, created_by, approved_by,
              updated_by, record_hash, is_active, archived_at
       FROM sync_records
       WHERE school_id = $1 AND entity_type = 'attendance' AND is_active = true
         AND class_id = ANY($2::text[])
       ORDER BY updated_at DESC, id DESC LIMIT $3 OFFSET $4`,
      [req.user.schoolId, req.user.classIds, limit + 1, offset]
    );
  }
  const rows = result.rows.slice(0, limit);
  for (const record of rows) {
    if (!canReadRecord(req.user, record)) continue;
    if (!verifyIntegrity(recordIntegrityMaterial(record), record.record_hash, HMAC_SECRET)) {
      await writeSecurityEvent(req, 'Attendance integrity verification failed');
      return sendError(res, 409, 'An attendance record failed integrity verification.');
    }
  }
  return res.json({
    records: rows.filter((record) => canReadRecord(req.user, record)),
    hasMore: result.rows.length > limit,
    nextOffset: result.rows.length > limit ? offset + limit : null,
  });
});

app.get('/api/approvals', authenticate, async (req, res) => {
  const isPrincipal = req.user.role === 'admin';
  const limit = req.query.limit === undefined ? 50 : Number(req.query.limit);
  const offset = req.query.offset === undefined ? 0 : Number(req.query.offset);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50 || !Number.isSafeInteger(offset) || offset < 0) {
    return sendError(res, 400, 'Invalid approval pagination values.');
  }
  const result = await pool.query(
    `SELECT proposal.*, editor.name AS editor_name
     FROM pending_approvals proposal
     INNER JOIN users editor ON editor.id = proposal.edited_by
     WHERE proposal.school_id = $1
       AND ${isPrincipal ? "proposal.status = 'PENDING_APPROVAL'" : 'proposal.edited_by = $2'}
     ORDER BY proposal.submitted_at DESC, proposal.id DESC
     LIMIT $${isPrincipal ? 2 : 3} OFFSET $${isPrincipal ? 3 : 4}`,
    isPrincipal ? [req.user.schoolId, limit + 1, offset] : [req.user.schoolId, req.user.id, limit + 1, offset]
  );
  const valid = [];
  for (const proposal of result.rows) {
    if (!verifyIntegrity(approvalIntegrityMaterial(proposal), proposal.integrity_hash, HMAC_SECRET)) {
      await writeSecurityEvent(req, 'Pending approval integrity verification failed');
      return sendError(res, 409, 'An approval record failed integrity verification.');
    }
    valid.push(proposal);
  }
  return res.json({
    approvals: valid.slice(0, limit),
    hasMore: valid.length > limit,
    nextOffset: valid.length > limit ? offset + limit : null,
  });
});

app.patch('/api/approvals/:id', authenticate, async (req, res) => {
  if (req.user.role !== 'admin') {
    return forbidden(req, res, 'Only the Principal can approve or reject proposed edits.', 'Unauthorized approval decision attempt');
  }
  const id = z.string().uuid().safeParse(req.params.id);
  if (!id.success) return sendError(res, 400, 'Invalid approval ID.');
  const decision = z.object({
    decision: z.enum(['approve', 'reject']),
    reason: safeText(1000).optional(),
  }).strict().safeParse(req.body);
  if (!decision.success) return sendError(res, 400, 'Choose approve or reject and provide a valid reason.');
  if (decision.data.decision === 'reject' && !decision.data.reason) {
    return sendError(res, 400, 'A reason is required when rejecting an edit.');
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `SELECT * FROM pending_approvals
       WHERE id = $1 AND school_id = $2
       FOR UPDATE`,
      [id.data, req.user.schoolId]
    );
    const proposal = result.rows[0];
    if (!proposal) {
      await client.query('ROLLBACK');
      return sendError(res, 404, 'Pending edit not found.');
    }
    if (!verifyIntegrity(approvalIntegrityMaterial(proposal), proposal.integrity_hash, HMAC_SECRET)) {
      await client.query('ROLLBACK');
      await writeSecurityEvent(req, 'Pending approval integrity verification failed');
      return sendError(res, 409, 'The proposed edit failed integrity verification.');
    }
    if (proposal.status !== 'PENDING_APPROVAL') {
      await client.query('ROLLBACK');
      return sendError(res, 409, 'This edit has already been reviewed.');
    }
    if (!canReviewApproval(req.user, proposal)) {
      await client.query('ROLLBACK');
      return forbidden(req, res, 'Only a different Principal can approve or reject this edit.', 'Unauthorized approval decision attempt');
    }

    const reviewedAt = new Date();
    const nextStatus = decision.data.decision === 'approve' ? 'APPROVED' : 'REJECTED';
    const reviewReason = decision.data.reason || null;
    if (nextStatus === 'APPROVED') {
      const proposed = proposal.proposed_record;
      const approvedPayload = proposed.entityType === 'attendance' && proposed.payload.status === 'draft'
        ? { ...proposed.payload, status: proposed.payload.attendanceStatus, approved: true }
        : proposed.payload;
      let saved;
      if (proposal.record_id) {
        const live = await client.query(
          `SELECT * FROM sync_records WHERE id = $1 AND school_id = $2 FOR UPDATE`,
          [proposal.record_id, req.user.schoolId]
        );
        const liveRecord = live.rows[0];
        if (!liveRecord || !verifyIntegrity(recordIntegrityMaterial(liveRecord), liveRecord.record_hash, HMAC_SECRET)) {
          await client.query('ROLLBACK');
          await writeSecurityEvent(req, 'Live record integrity verification failed during approval');
          return sendError(res, 409, 'The live record failed integrity verification.');
        }
        if (Number(proposal.before_snapshot.syncVersion) !== Number(liveRecord.sync_version)) {
          await client.query('ROLLBACK');
          return sendError(res, 409, 'The live record changed after this edit was submitted. Review the latest version first.');
        }
        saved = await client.query(
          `UPDATE sync_records SET class_id = $2, student_id = $3, payload = $4,
             client_updated_at = $5, updated_at = now(), sync_version = sync_version + 1,
             updated_by = $6, approved_by = $7, is_active = $8,
             archived_at = CASE WHEN $8 THEN NULL ELSE now() END
           WHERE id = $1
           RETURNING *`,
          [
            proposal.record_id,
            proposed.classId,
            proposed.studentId || null,
            JSON.stringify(approvedPayload),
            proposed.clientUpdatedAt,
            proposal.edited_by,
            req.user.id,
            proposed.isActive,
          ]
        );
      } else {
        const duplicate = await client.query(
          `SELECT id FROM sync_records
           WHERE school_id = $1 AND entity_type = $2 AND client_id = $3
           FOR UPDATE`,
          [req.user.schoolId, proposal.entity_type, proposal.client_id]
        );
        if (duplicate.rowCount > 0) {
          await client.query('ROLLBACK');
          return sendError(res, 409, 'A record with this ID already exists; review the live version instead.');
        }
        saved = await client.query(
          `INSERT INTO sync_records (
             school_id, client_id, entity_type, class_id, student_id, payload,
             client_updated_at, sync_version, created_by, updated_by, approved_by,
             is_active, archived_at
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, 1, $8, $8, $9, $10, $11)
             ON CONFLICT (school_id, entity_type, client_id) DO NOTHING
           RETURNING *`,
          [
            req.user.schoolId,
            proposed.clientId,
            proposed.entityType,
            proposed.classId,
            proposed.studentId || null,
            JSON.stringify(approvedPayload),
            proposed.clientUpdatedAt,
            proposal.edited_by,
            req.user.id,
            proposed.isActive,
            proposed.isActive ? null : reviewedAt,
          ]
        );
        if (saved.rowCount === 0) {
          await client.query('ROLLBACK');
          return sendError(res, 409, 'A record with this ID already exists; review the live version instead.');
        }
      }
      const record = saved.rows[0];
      const recordHash = signIntegrity(recordIntegrityMaterial(record), HMAC_SECRET);
      record.record_hash = recordHash;
      await client.query('UPDATE sync_records SET record_hash = $2 WHERE id = $1', [record.id, recordHash]);
      await writeRecordVersion(client, {
        recordId: record.id,
        schoolId: req.user.schoolId,
        syncVersion: record.sync_version,
        snapshot: { ...recordIntegrityMaterial(record), recordHash },
      });
    }

    const updatedProposal = {
      ...proposal,
      status: nextStatus,
      reviewed_by: req.user.id,
      reviewed_at: reviewedAt,
      review_reason: reviewReason,
    };
    const approvalHash = signIntegrity(approvalIntegrityMaterial(updatedProposal), HMAC_SECRET);
    await client.query(
      `UPDATE pending_approvals
       SET status = $2, reviewed_by = $3, reviewed_at = $4, review_reason = $5, integrity_hash = $6
       WHERE id = $1`,
      [proposal.id, nextStatus, req.user.id, reviewedAt, reviewReason, approvalHash]
    );
    await writeAudit(client, {
      schoolId: req.user.schoolId,
      actorId: req.user.id,
      action: nextStatus === 'APPROVED' ? 'Approved proposed record edit' : 'Rejected proposed record edit',
      entityType: proposal.entity_type,
      clientId: proposal.client_id,
    });
    await client.query('COMMIT');
    return res.json({ id: proposal.id, status: nextStatus, reviewedAt });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
});

app.post('/api/sync/push', authenticate, async (req, res) => {
  const records = z.array(syncRecordSchema).min(1).max(100).safeParse(req.body?.records);
  if (!records.success) return sendError(res, 400, 'Sync batch is invalid or exceeds 100 records.');
  if (req.user.role === 'student') {
    return forbidden(req, res, 'Student accounts are read-only.', 'Unauthorized student write attempt');
  }
  if (req.user.role === 'superAdmin') {
    return forbidden(req, res, 'Technical administrators cannot edit academic records.', 'Unauthorized system-admin academic edit');
  }

  const client = await pool.connect();
  const results = [];
  try {
    await client.query('BEGIN');
    const priority = { class: 0, student: 1, enrollment: 2, exam: 3, activity: 4, attendance: 5, score: 6, grade: 7 };
    const orderedRecords = [...records.data].sort((a, b) => priority[a.entityType] - priority[b.entityType]);
    for (const record of orderedRecords) {
      if (!canWriteRecord(req.user, record)) {
        await client.query('ROLLBACK');
        return forbidden(req, res, `Not authorized to write ${record.entityType} in this class.`);
      }

      const candidateTime = new Date(record.clientUpdatedAt);
      if (candidateTime.getTime() > Date.now() + 5 * 60 * 1000) {
        await client.query('ROLLBACK');
        return sendError(res, 400, 'A client update timestamp is too far in the future.');
      }
      const existing = await client.query(
        `SELECT *
         FROM sync_records
         WHERE school_id = $1 AND entity_type = $2 AND client_id = $3
         FOR UPDATE`,
        [req.user.schoolId, record.entityType, record.clientId]
      );
      const previous = existing.rows[0];
      if (previous && !verifyIntegrity(recordIntegrityMaterial(previous), previous.record_hash, HMAC_SECRET)) {
        await client.query('ROLLBACK');
        await writeSecurityEvent(req, 'Live record integrity verification failed during sync push');
        return sendError(res, 409, 'A live record failed integrity verification.');
      }
      if (previous && !canModifyExistingRecord(req.user, previous)) {
        await client.query('ROLLBACK');
        return forbidden(req, res, 'Co-users may only submit edits to their own unapproved draft records.');
      }
      if (previous && candidateTime < new Date(previous.client_updated_at)) {
        await writeAudit(client, {
          schoolId: req.user.schoolId,
          actorId: req.user.id,
          action: 'Ignored stale sync push',
          entityType: record.entityType,
          clientId: record.clientId,
        });
        results.push({ clientId: record.clientId, entityType: record.entityType, status: 'stale', syncVersion: Number(previous.sync_version) });
        continue;
      }

      if (record.entityType === 'student' && record.studentId && record.studentId !== record.clientId) {
        await client.query('ROLLBACK');
        await writeSecurityEvent(req, 'Student record ID mismatch');
        return sendError(res, 400, 'Student record ID does not match its linked student ID.');
      }
      if (
        record.studentId &&
        !['student', 'class'].includes(record.entityType)
      ) {
        const student = await client.query(
          `SELECT id FROM sync_records
           WHERE school_id = $1 AND entity_type = 'student' AND client_id = $2
             AND class_id = $3 AND is_active = true`,
          [req.user.schoolId, record.studentId, record.classId]
        );
        if (student.rowCount === 0) {
          await client.query('ROLLBACK');
          await writeSecurityEvent(req, 'Record references a student outside its class');
          return sendError(res, 400, 'Student does not belong to the selected class.');
        }
      }
      if (!(await validateScoreRecord(client, req.user.schoolId, req.user.id, record))) {
        await client.query('ROLLBACK');
        await writeSecurityEvent(req, 'Score total or student association failed server validation');
        return sendError(res, 400, 'Score data does not match the linked exam or activity.');
      }

      const proposedRecord = {
        clientId: record.clientId,
        entityType: record.entityType,
        classId: record.classId,
        studentId: record.studentId || null,
        payload: record.payload,
        clientUpdatedAt: candidateTime.toISOString(),
        isActive: record.isActive,
      };
      const changed = Boolean(previous && (
        previous.class_id !== record.classId ||
        previous.student_id !== (record.studentId || null) ||
        canonicalJson(previous.payload) !== canonicalJson(record.payload) ||
        previous.is_active !== record.isActive
      ));
      const newCoUserAttendanceDraft =
        !previous &&
        req.user.role === 'coUser' &&
        record.entityType === 'attendance' &&
        record.payload.status === 'draft';
      const requiresPrincipalApproval =
        (changed && ['teacher', 'coUser'].includes(req.user.role)) || newCoUserAttendanceDraft;
      if (requiresPrincipalApproval && !record.justification.trim()) {
        await client.query('ROLLBACK');
        return sendError(res, 400, 'A justification is required for edits awaiting Principal review.');
      }
      if (requiresPrincipalApproval) {
        const proposal = {
          id: randomUUID(),
          school_id: req.user.schoolId,
          record_id: previous?.id || null,
          entity_type: record.entityType,
          client_id: record.clientId,
          class_id: record.classId,
          student_id: record.studentId || null,
          before_snapshot: previous
            ? { ...recordIntegrityMaterial(previous), recordHash: previous.record_hash }
            : { syncVersion: 0, recordHash: null },
          proposed_record: proposedRecord,
          edited_by: req.user.id,
          submitted_at: new Date(),
          justification: record.justification,
          status: 'PENDING_APPROVAL',
          reviewed_by: null,
          reviewed_at: null,
          review_reason: null,
        };
        const proposalHash = signIntegrity(approvalIntegrityMaterial(proposal), HMAC_SECRET);
        await client.query(
          `INSERT INTO pending_approvals (
             id, school_id, record_id, entity_type, client_id, class_id, student_id,
             before_snapshot, proposed_record, edited_by, submitted_at, justification,
             status, integrity_hash
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
          [
            proposal.id,
            proposal.school_id,
            proposal.record_id,
            proposal.entity_type,
            proposal.client_id,
            proposal.class_id,
            proposal.student_id,
            JSON.stringify(proposal.before_snapshot),
            JSON.stringify(proposal.proposed_record),
            proposal.edited_by,
            proposal.submitted_at,
            proposal.justification,
            proposal.status,
            proposalHash,
          ]
        );
        await writeAudit(client, {
          schoolId: req.user.schoolId,
          actorId: req.user.id,
          action: 'Submitted record edit for Principal review',
          entityType: record.entityType,
          clientId: record.clientId,
        });
        results.push({
          clientId: record.clientId,
          entityType: record.entityType,
          status: 'pendingApproval',
          approvalId: proposal.id,
        });
        continue;
      }

      const archivedAt = record.isActive ? null : new Date();
      const approvedBy =
        req.user.role === 'admin' ? req.user.id : null;
      const stored = await client.query(
        `INSERT INTO sync_records (
           school_id, client_id, entity_type, class_id, student_id, payload,
           client_updated_at, sync_version, created_by, approved_by, updated_by,
           is_active, archived_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, 1, $8, $9, $8, $10, $11)
         ON CONFLICT (school_id, entity_type, client_id) DO UPDATE SET
           class_id = EXCLUDED.class_id,
           student_id = EXCLUDED.student_id,
           payload = EXCLUDED.payload,
           updated_at = now(),
           client_updated_at = EXCLUDED.client_updated_at,
           sync_version = sync_records.sync_version + 1,
           approved_by = EXCLUDED.approved_by,
           updated_by = EXCLUDED.updated_by,
           is_active = EXCLUDED.is_active,
           archived_at = EXCLUDED.archived_at
         RETURNING *`,
        [
          req.user.schoolId,
          record.clientId,
          record.entityType,
          record.classId,
          record.studentId || null,
          JSON.stringify(record.payload),
          candidateTime,
          req.user.id,
          approvedBy,
          record.isActive,
          archivedAt,
        ]
      );
      const recordHash = signIntegrity(recordIntegrityMaterial(stored.rows[0]), HMAC_SECRET);
      const signed = await client.query(
        'UPDATE sync_records SET record_hash = $2 WHERE id = $1 RETURNING *',
        [stored.rows[0].id, recordHash]
      );
      await writeRecordVersion(client, {
        recordId: signed.rows[0].id,
        schoolId: req.user.schoolId,
        syncVersion: signed.rows[0].sync_version,
        snapshot: { ...recordIntegrityMaterial(signed.rows[0]), recordHash },
      });
      await writeAudit(client, {
        schoolId: req.user.schoolId,
        actorId: req.user.id,
        action: record.isActive ? (previous ? 'Updated record' : 'Created record') : 'Archived record',
        entityType: record.entityType,
        clientId: record.clientId,
      });
      results.push({
        clientId: record.clientId,
        entityType: record.entityType,
        status: 'accepted',
        id: signed.rows[0].id,
        syncVersion: Number(signed.rows[0].sync_version),
        updatedAt: signed.rows[0].updated_at,
      });
    }
    await client.query('COMMIT');
    return res.json({ results });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
});

app.get('/api/sync/pull', authenticate, async (req, res) => {
  const parsedSince = req.query.since === undefined
    ? undefined
    : z.string().datetime({ offset: true }).safeParse(req.query.since);
  if (parsedSince && !parsedSince.success) return sendError(res, 400, 'Invalid sync cursor.');
  const since = parsedSince?.success ? new Date(parsedSince.data) : new Date(0);

  let query;
  let params;
  if (['admin', 'superAdmin'].includes(req.user.role)) {
    query = `SELECT * FROM sync_records WHERE school_id = $1 AND updated_at > $2 ORDER BY updated_at, id LIMIT 5000`;
    params = [req.user.schoolId, since];
  } else if (req.user.classIds.length === 0) {
    return res.json({ records: [], audit: [], cursor: new Date().toISOString() });
  } else if (req.user.role === 'student') {
    query = `SELECT * FROM sync_records
             WHERE school_id = $1 AND updated_at > $2
               AND class_id = ANY($3::text[])
               AND (
                 (entity_type IN ('class', 'exam', 'enrollment'))
                 OR student_id = $4
               )
             ORDER BY updated_at, id LIMIT 5000`;
    params = [req.user.schoolId, since, req.user.classIds, req.user.studentId];
  } else {
    query = `SELECT * FROM sync_records
             WHERE school_id = $1 AND updated_at > $2 AND class_id = ANY($3::text[])
             ORDER BY updated_at, id LIMIT 5000`;
    params = [req.user.schoolId, since, req.user.classIds];
  }

  const result = await pool.query(query, params);
  const visibleRows = result.rows.filter((record) => canReadRecord(req.user, record));
  for (const record of visibleRows) {
    if (!verifyIntegrity(recordIntegrityMaterial(record), record.record_hash, HMAC_SECRET)) {
      await writeSecurityEvent(req, 'Live record integrity verification failed during sync pull');
      return sendError(res, 409, 'A record failed integrity verification and was withheld.');
    }
  }
  const records = visibleRows.map((record) =>
    req.user.role === 'student' ? projectRecordForStudent(record) : record
  );
  let audit = [];
  if (['admin', 'superAdmin'].includes(req.user.role)) {
    const auditResult = await pool.query(
      `SELECT id, school_id, actor_id, action, entity_type, client_id, occurred_at, integrity_hash
       FROM audit_logs WHERE school_id = $1 AND occurred_at > $2
       ORDER BY occurred_at, id LIMIT 5000`,
      [req.user.schoolId, since]
    );
    for (const entry of auditResult.rows) {
      if (!verifyIntegrity(auditIntegrityMaterial(entry), entry.integrity_hash, HMAC_SECRET)) {
        await writeSecurityEvent(req, 'Audit log integrity verification failed during sync pull');
        return sendError(res, 409, 'An audit entry failed integrity verification.');
      }
    }
    audit = auditResult.rows.map(({ integrity_hash: _integrityHash, school_id: _schoolId, ...entry }) => entry);
  }
  const times = [
    ...records.map((record) => new Date(record.updated_at).toISOString()),
    ...audit.map((entry) => new Date(entry.occurred_at).toISOString()),
  ];
  const cursor = times.sort().at(-1) || since.toISOString();
  return res.json({ records, audit, cursor });
});

app.use((error, _req, res, _next) => {
  if (error?.type === 'entity.too.large') return sendError(res, 413, 'Request body is too large.');
  if (error?.type === 'entity.parse.failed') return sendError(res, 400, 'Request body must be valid JSON.');
  console.error('API request failed:', error?.code || 'unexpected_error');
  if (res.headersSent) return;
  return sendError(res, 500, 'The request could not be completed.');
});

async function start() {
  await initializeDatabase();
  const server = createServer(app);
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`BantayAral API listening on ${PORT}`);
  });

  const close = async () => {
    server.close();
    await pool.end();
    process.exit(0);
  };
  process.on('SIGTERM', close);
  process.on('SIGINT', close);
}

if (process.env.NODE_ENV !== 'test') {
  start().catch((error) => {
    console.error('Could not start BantayAral API:', error);
    process.exitCode = 1;
  });
}

export { app, pool };
