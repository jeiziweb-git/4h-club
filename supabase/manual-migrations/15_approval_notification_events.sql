-- 15_approval_notification_events.sql
-- Upgrades member_email_notifications from one-per-member deduplication
-- to per-approval-event deduplication so reapprovals and Super Admin
-- resends preserve prior notification history without blocking future events.
-- Non-destructive: safe to run in Supabase Dashboard SQL Editor.

ALTER TABLE public.member_email_notifications
  ADD COLUMN IF NOT EXISTS event_key TEXT NOT NULL DEFAULT 'legacy',
  ADD COLUMN IF NOT EXISTS approval_record_id INTEGER;

UPDATE public.member_email_notifications
SET event_key = CONCAT('legacy-', id)
WHERE event_key = 'legacy';

DROP INDEX IF EXISTS public.member_email_notifications_member_type_idx;

CREATE UNIQUE INDEX IF NOT EXISTS member_email_notifications_member_type_event_idx
  ON public.member_email_notifications (member_id, notification_type, event_key);

CREATE INDEX IF NOT EXISTS member_email_notifications_member_latest_idx
  ON public.member_email_notifications (member_id, notification_type, last_attempted_at DESC);
