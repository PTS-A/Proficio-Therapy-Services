-- =============================================================================
-- CREDORA ENHANCEMENT MIGRATION (Idempotent & Non-Destructive)
-- Adds dedicated tables for Individual/Group Notes, Assignments, Reminder
-- Delivery History (with duplicate-send protection), Saved Analytics/Reports,
-- and additive tracking columns on audit_logs.
-- Reuses all existing CREDORA tables untouched.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. UNIFIED NOTES (Individual & Group)
CREATE TABLE IF NOT EXISTS public.notes (
  id TEXT PRIMARY KEY,
  scope TEXT NOT NULL CHECK (scope IN ('individual', 'group')),
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed')),
  reminder_date DATE,
  reminder_time TEXT DEFAULT '09:00',
  reminder_recipients TEXT[] DEFAULT '{}'::text[],
  email_reminder_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  created_by_user_id TEXT,
  created_by_name TEXT,
  created_by_email TEXT,
  completed_at TIMESTAMPTZ,
  completed_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.notes ADD COLUMN IF NOT EXISTS reminder_time TEXT DEFAULT '09:00';
ALTER TABLE public.notes ADD COLUMN IF NOT EXISTS reminder_recipients TEXT[] DEFAULT '{}'::text[];

CREATE INDEX IF NOT EXISTS idx_notes_status ON public.notes (status);
CREATE INDEX IF NOT EXISTS idx_notes_scope ON public.notes (scope);
CREATE INDEX IF NOT EXISTS idx_notes_reminder_date ON public.notes (reminder_date);
CREATE INDEX IF NOT EXISTS idx_notes_created_at ON public.notes (created_at DESC);

-- 2. NOTE ASSIGNMENTS (Employees, Entities, Payers, Designations, Locations)
CREATE TABLE IF NOT EXISTS public.note_assignments (
  id TEXT PRIMARY KEY,
  note_id TEXT NOT NULL REFERENCES public.notes(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK (target_type IN ('employee', 'entity', 'payer', 'designation', 'location', 'group')),
  target_id TEXT NOT NULL,
  target_label TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_note_assignments_note_id ON public.note_assignments (note_id);
CREATE INDEX IF NOT EXISTS idx_note_assignments_target ON public.note_assignments (target_type, target_id);

-- 3. NOTE REMINDER DELIVERY LOGS (Duplicate-email prevention via UNIQUE key)
CREATE TABLE IF NOT EXISTS public.note_reminder_logs (
  id TEXT PRIMARY KEY,
  note_id TEXT NOT NULL REFERENCES public.notes(id) ON DELETE CASCADE,
  reminder_window TEXT NOT NULL CHECK (reminder_window IN ('two_day_before', 'same_day')),
  recipient_email TEXT NOT NULL,
  delivery_status TEXT NOT NULL CHECK (delivery_status IN ('sent', 'simulated', 'skipped', 'failed')),
  provider_message_id TEXT,
  error_message TEXT,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (note_id, reminder_window, recipient_email)
);

CREATE INDEX IF NOT EXISTS idx_note_reminder_logs_note_id ON public.note_reminder_logs (note_id);
CREATE INDEX IF NOT EXISTS idx_note_reminder_logs_sent_at ON public.note_reminder_logs (sent_at DESC);

-- 4. SAVED INFOGRAPHIC & AI REPORT METADATA
CREATE TABLE IF NOT EXISTS public.saved_analytics_reports (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('infographic', 'ai_report')),
  period_mode TEXT NOT NULL CHECK (period_mode IN ('day', 'month', 'year', 'custom')),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  title TEXT NOT NULL,
  summary_snapshot TEXT NOT NULL DEFAULT '',
  metrics_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by TEXT,
  created_by_email TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_saved_analytics_kind ON public.saved_analytics_reports (kind);
CREATE INDEX IF NOT EXISTS idx_saved_analytics_dates ON public.saved_analytics_reports (start_date, end_date);
CREATE INDEX IF NOT EXISTS idx_saved_analytics_created_at ON public.saved_analytics_reports (created_at DESC);

-- 5. ADDITIVE METADATA COLUMNS ON EXISTING audit_logs (Non-destructive)
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS module_source TEXT;
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS activity_type TEXT;
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS record_ref_type TEXT;
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS record_ref_id TEXT;
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS employee_id TEXT;
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS entity_id TEXT;
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS payer_id TEXT;

CREATE INDEX IF NOT EXISTS idx_audit_logs_module_source ON public.audit_logs (module_source);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at_desc ON public.audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_employee_id ON public.audit_logs (employee_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity_id ON public.audit_logs (entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_payer_id ON public.audit_logs (payer_id);

-- 6. ROW LEVEL SECURITY POLICIES (Permissive for authenticated/service access matching existing app posture)
ALTER TABLE public.notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.note_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.note_reminder_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_analytics_reports ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'notes' AND policyname = 'notes_access_policy') THEN
    CREATE POLICY notes_access_policy ON public.notes FOR ALL USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'note_assignments' AND policyname = 'note_assignments_access_policy') THEN
    CREATE POLICY note_assignments_access_policy ON public.note_assignments FOR ALL USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'note_reminder_logs' AND policyname = 'note_reminder_logs_access_policy') THEN
    CREATE POLICY note_reminder_logs_access_policy ON public.note_reminder_logs FOR ALL USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'saved_analytics_reports' AND policyname = 'saved_analytics_reports_access_policy') THEN
    CREATE POLICY saved_analytics_reports_access_policy ON public.saved_analytics_reports FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;
