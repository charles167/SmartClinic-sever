-- SmartClinic Database Schema
-- Run: psql "$DATABASE_URL" -f src/db/schema.sql

-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ─── Users ────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  email         TEXT        UNIQUE NOT NULL,
  password_hash TEXT        NOT NULL,
  name          TEXT        NOT NULL,
  role          TEXT        NOT NULL CHECK (role IN ('student', 'doctor', 'admin')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── Student profiles ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS students (
  id          UUID    PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  matric_no   TEXT    UNIQUE NOT NULL,
  department  TEXT    NOT NULL,
  level       INTEGER NOT NULL,
  phone       TEXT,
  status      TEXT    NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended'))
);

-- ─── Doctor profiles ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS doctors (
  id              UUID          PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  specialization  TEXT          NOT NULL,
  phone           TEXT,
  availability    TEXT          NOT NULL DEFAULT 'online' CHECK (availability IN ('online', 'busy', 'offline')),
  rating          NUMERIC(3,2)  NOT NULL DEFAULT 5.00,
  status          TEXT          NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'suspended'))
);

-- ─── Complaints ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS complaints (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id   UUID        NOT NULL REFERENCES users(id),
  student_name TEXT        NOT NULL,
  description  TEXT        NOT NULL,
  symptoms     TEXT[]      NOT NULL DEFAULT '{}',
  priority     TEXT        NOT NULL CHECK (priority IN ('urgent', 'moderate', 'low')),
  status       TEXT        NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'resolved')),
  ai_analysis  TEXT,
  doctor_id    UUID        REFERENCES users(id),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── Appointments ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS appointments (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id   UUID        NOT NULL REFERENCES users(id),
  student_name TEXT        NOT NULL,
  doctor_id    UUID        NOT NULL REFERENCES users(id),
  doctor_name  TEXT        NOT NULL,
  date         DATE        NOT NULL,
  time         TEXT        NOT NULL,
  status       TEXT        NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'completed', 'rejected')),
  reason       TEXT        NOT NULL,
  notes        TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── Prescriptions ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS prescriptions (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id   UUID        NOT NULL REFERENCES users(id),
  student_name TEXT        NOT NULL,
  doctor_id    UUID        NOT NULL REFERENCES users(id),
  doctor_name  TEXT        NOT NULL,
  diagnosis    TEXT        NOT NULL DEFAULT '',
  notes        TEXT,
  drugs        JSONB       NOT NULL DEFAULT '[]',
  issued_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- Migrate old columns if schema was applied before this change
ALTER TABLE prescriptions ADD COLUMN IF NOT EXISTS diagnosis TEXT NOT NULL DEFAULT '';
ALTER TABLE prescriptions ADD COLUMN IF NOT EXISTS notes TEXT;
ALTER TABLE prescriptions ADD COLUMN IF NOT EXISTS drugs JSONB NOT NULL DEFAULT '[]';
ALTER TABLE prescriptions DROP COLUMN IF EXISTS medication;
ALTER TABLE prescriptions DROP COLUMN IF EXISTS dosage;
ALTER TABLE prescriptions DROP COLUMN IF EXISTS frequency;
ALTER TABLE prescriptions DROP COLUMN IF EXISTS duration;
ALTER TABLE prescriptions DROP COLUMN IF EXISTS instructions;

-- ─── Medical records ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS medical_records (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id  UUID        NOT NULL REFERENCES users(id),
  title       TEXT        NOT NULL,
  category    TEXT        NOT NULL,
  description TEXT        NOT NULL,
  date        DATE        NOT NULL,
  doctor_name TEXT,
  attachments TEXT[]      NOT NULL DEFAULT '{}',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── Presence ───────────────────────────────────────────────────────────────
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_seen TIMESTAMPTZ DEFAULT NOW();

-- ─── Conversations ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS conversations (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_a UUID        NOT NULL REFERENCES users(id),
  participant_b UUID        NOT NULL REFERENCES users(id),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (participant_a, participant_b)
);

-- ─── Messages ─────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS messages (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID        NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id       UUID        NOT NULL REFERENCES users(id),
  content         TEXT        NOT NULL,
  is_read         BOOLEAN     NOT NULL DEFAULT FALSE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── Indexes ──────────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_complaints_student   ON complaints(student_id);
CREATE INDEX IF NOT EXISTS idx_complaints_doctor    ON complaints(doctor_id);
CREATE INDEX IF NOT EXISTS idx_appointments_student ON appointments(student_id);
CREATE INDEX IF NOT EXISTS idx_appointments_doctor  ON appointments(doctor_id);
CREATE INDEX IF NOT EXISTS idx_prescriptions_student ON prescriptions(student_id);
CREATE INDEX IF NOT EXISTS idx_prescriptions_doctor  ON prescriptions(doctor_id);
CREATE INDEX IF NOT EXISTS idx_medical_records_student ON medical_records(student_id);
CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id);
CREATE INDEX IF NOT EXISTS idx_conversations_a ON conversations(participant_a);
CREATE INDEX IF NOT EXISTS idx_conversations_b ON conversations(participant_b);
