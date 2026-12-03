-- ============================================================================
-- 09_member_photo_review.sql
-- 4-H Club Calapan City Federation — Accountless Member ID Photo Review
-- Non-destructive migration for Supabase Dashboard -> SQL Editor.
-- Adds pending photo review columns to public.members while preserving all
-- existing approved profile_image_key values and membership records.
-- ============================================================================

BEGIN;

ALTER TABLE public.members
  ADD COLUMN IF NOT EXISTS pending_profile_image_key TEXT,
  ADD COLUMN IF NOT EXISTS photo_review_status TEXT NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS photo_review_notes TEXT,
  ADD COLUMN IF NOT EXISTS photo_submitted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS photo_reviewed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS photo_reviewed_by_admin_id INTEGER REFERENCES public.admin_users(id) ON DELETE SET NULL;

ALTER TABLE public.members
  DROP CONSTRAINT IF EXISTS members_photo_review_status_chk;

ALTER TABLE public.members
  ADD CONSTRAINT members_photo_review_status_chk
  CHECK (photo_review_status IN ('none', 'pending', 'approved', 'rejected'));

COMMIT;
