-- 14_member_email_notifications.sql
-- Tracks non-OTP transactional email notifications (such as initial
-- membership approval) to prevent duplicate sends, record provider message IDs
-- and failure categories, and support bounded Super Admin retries.
-- Non-destructive: safe to run in Supabase Dashboard SQL Editor.

CREATE TABLE IF NOT EXISTS public.member_email_notifications (
  id SERIAL PRIMARY KEY,
  member_id INTEGER NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  notification_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'sending',
  provider_message_id TEXT,
  attempt_count INTEGER NOT NULL DEFAULT 1,
  failure_category TEXT,
  last_attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS member_email_notifications_member_type_idx
  ON public.member_email_notifications (member_id, notification_type);

CREATE INDEX IF NOT EXISTS member_email_notifications_status_idx
  ON public.member_email_notifications (status, last_attempted_at);

ALTER TABLE public.member_email_notifications ENABLE ROW LEVEL SECURITY;
