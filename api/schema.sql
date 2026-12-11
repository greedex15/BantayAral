CREATE TABLE IF NOT EXISTS schools (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id),
  email text NOT NULL,
  name text NOT NULL,
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('student', 'teacher', 'coUser', 'admin', 'superAdmin')),
  student_id text,
  supervisor_user_id uuid REFERENCES users(id),
  is_active boolean NOT NULL DEFAULT true,
  archived_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  sync_version bigint NOT NULL DEFAULT 1,
  created_by uuid REFERENCES users(id),
  updated_by uuid REFERENCES users(id),
  approved_by uuid REFERENCES users(id),
  avatar_path text,
  UNIQUE (school_id, email)
);

CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique_idx ON users (lower(email));
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_path text;
CREATE UNIQUE INDEX IF NOT EXISTS users_student_id_unique_idx
  ON users (school_id, student_id) WHERE role = 'student' AND student_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id),
  token_hash text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  used_at timestamptz
);
CREATE INDEX IF NOT EXISTS password_reset_tokens_user_active_idx
  ON password_reset_tokens (user_id, expires_at) WHERE used_at IS NULL;

CREATE TABLE IF NOT EXISTS user_class_scopes (
  user_id uuid NOT NULL REFERENCES users(id),
  class_id text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  archived_at timestamptz,
  PRIMARY KEY (user_id, class_id)
);
ALTER TABLE user_class_scopes ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;
ALTER TABLE user_class_scopes ADD COLUMN IF NOT EXISTS archived_at timestamptz;
CREATE INDEX IF NOT EXISTS user_class_scopes_class_user_idx
  ON user_class_scopes (class_id, user_id);

CREATE TABLE IF NOT EXISTS sync_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id),
  client_id text NOT NULL,
  entity_type text NOT NULL CHECK (entity_type IN (
    'class', 'student', 'enrollment', 'exam', 'attendance', 'score', 'grade', 'activity'
  )),
  class_id text NOT NULL,
  student_id text,
  payload jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  client_updated_at timestamptz NOT NULL,
  sync_version bigint NOT NULL DEFAULT 1,
  created_by uuid NOT NULL REFERENCES users(id),
  approved_by uuid REFERENCES users(id),
  updated_by uuid REFERENCES users(id),
  record_hash text,
  is_active boolean NOT NULL DEFAULT true,
  archived_at timestamptz,
  UNIQUE (school_id, entity_type, client_id)
);

ALTER TABLE sync_records ADD COLUMN IF NOT EXISTS updated_by uuid REFERENCES users(id);
ALTER TABLE sync_records ADD COLUMN IF NOT EXISTS record_hash text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_by uuid REFERENCES users(id);

CREATE INDEX IF NOT EXISTS sync_records_class_updated_idx
  ON sync_records (school_id, class_id, updated_at);
CREATE INDEX IF NOT EXISTS sync_records_student_updated_idx
  ON sync_records (school_id, student_id, updated_at);
CREATE INDEX IF NOT EXISTS sync_records_school_updated_idx
  ON sync_records (school_id, updated_at);
CREATE INDEX IF NOT EXISTS sync_records_student_class_updated_idx
  ON sync_records (student_id, class_id, updated_at);
CREATE INDEX IF NOT EXISTS sync_records_updated_idx
  ON sync_records (updated_at);

CREATE TABLE IF NOT EXISTS sync_record_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  record_id uuid REFERENCES sync_records(id),
  school_id uuid NOT NULL REFERENCES schools(id),
  sync_version bigint NOT NULL,
  snapshot jsonb NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  integrity_hash text,
  UNIQUE (record_id, sync_version)
);
ALTER TABLE sync_record_versions ADD COLUMN IF NOT EXISTS integrity_hash text;

CREATE INDEX IF NOT EXISTS sync_record_versions_school_time_idx
  ON sync_record_versions (school_id, recorded_at);

CREATE TABLE IF NOT EXISTS audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id),
  actor_id uuid NOT NULL REFERENCES users(id),
  action text NOT NULL,
  entity_type text,
  client_id text,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  integrity_hash text
);
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS integrity_hash text;

CREATE TABLE IF NOT EXISTS pending_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id),
  record_id uuid REFERENCES sync_records(id),
  entity_type text NOT NULL CHECK (entity_type IN (
    'class', 'student', 'enrollment', 'exam', 'attendance', 'score', 'grade', 'activity'
  )),
  client_id text NOT NULL,
  class_id text NOT NULL,
  student_id text,
  before_snapshot jsonb NOT NULL,
  proposed_record jsonb NOT NULL,
  edited_by uuid NOT NULL REFERENCES users(id),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  justification text NOT NULL,
  status text NOT NULL DEFAULT 'PENDING_APPROVAL'
    CHECK (status IN ('PENDING_APPROVAL', 'APPROVED', 'REJECTED')),
  reviewed_by uuid REFERENCES users(id),
  reviewed_at timestamptz,
  review_reason text,
  integrity_hash text NOT NULL
);
ALTER TABLE pending_approvals ALTER COLUMN record_id DROP NOT NULL;
CREATE INDEX IF NOT EXISTS pending_approvals_school_status_idx
  ON pending_approvals (school_id, status, submitted_at);
CREATE INDEX IF NOT EXISTS pending_approvals_status_submitted_idx
  ON pending_approvals (status, submitted_at);

CREATE TABLE IF NOT EXISTS security_events (
  id uuid PRIMARY KEY,
  school_id uuid REFERENCES schools(id),
  actor_id uuid REFERENCES users(id),
  event text NOT NULL,
  request_path text NOT NULL,
  occurred_at timestamptz NOT NULL,
  integrity_hash text NOT NULL
);
CREATE INDEX IF NOT EXISTS security_events_school_time_idx
  ON security_events (school_id, occurred_at);

CREATE INDEX IF NOT EXISTS audit_logs_school_time_idx
  ON audit_logs (school_id, occurred_at);

CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME IN ('audit_logs', 'sync_record_versions')
     AND TG_OP = 'UPDATE'
     AND OLD.integrity_hash IS NULL
     AND NEW.integrity_hash IS NOT NULL
     AND (to_jsonb(OLD) - 'integrity_hash') = (to_jsonb(NEW) - 'integrity_hash') THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'audit logs are immutable';
END;
$$;

DROP TRIGGER IF EXISTS audit_logs_immutable ON audit_logs;
CREATE TRIGGER audit_logs_immutable
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();

DROP TRIGGER IF EXISTS sync_record_versions_immutable ON sync_record_versions;
CREATE TRIGGER sync_record_versions_immutable
  BEFORE UPDATE OR DELETE ON sync_record_versions
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();

CREATE OR REPLACE FUNCTION prevent_record_hard_delete()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'records must be archived, not deleted';
END;
$$;
DROP TRIGGER IF EXISTS sync_records_no_delete ON sync_records;
CREATE TRIGGER sync_records_no_delete
  BEFORE DELETE ON sync_records
  FOR EACH ROW EXECUTE FUNCTION prevent_record_hard_delete();

DROP TRIGGER IF EXISTS security_events_immutable ON security_events;
CREATE TRIGGER security_events_immutable
  BEFORE UPDATE OR DELETE ON security_events
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();

CREATE OR REPLACE FUNCTION protect_pending_approval()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'approval records cannot be deleted';
  END IF;
  IF OLD.status = 'PENDING_APPROVAL'
     AND NEW.status IN ('APPROVED', 'REJECTED')
     AND (to_jsonb(OLD) - ARRAY['status', 'reviewed_by', 'reviewed_at', 'review_reason', 'integrity_hash'])
       = (to_jsonb(NEW) - ARRAY['status', 'reviewed_by', 'reviewed_at', 'review_reason', 'integrity_hash']) THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'approval proposals are immutable';
END;
$$;
DROP TRIGGER IF EXISTS pending_approvals_protected ON pending_approvals;
CREATE TRIGGER pending_approvals_protected
  BEFORE UPDATE OR DELETE ON pending_approvals
  FOR EACH ROW EXECUTE FUNCTION protect_pending_approval();

CREATE OR REPLACE FUNCTION prevent_user_hard_delete()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'user accounts must be archived, not deleted';
END;
$$;
DROP TRIGGER IF EXISTS users_no_delete ON users;
CREATE TRIGGER users_no_delete
  BEFORE DELETE ON users
  FOR EACH ROW EXECUTE FUNCTION prevent_user_hard_delete();
