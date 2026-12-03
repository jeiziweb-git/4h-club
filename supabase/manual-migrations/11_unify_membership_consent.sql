-- ============================================================================
-- 11_unify_membership_consent.sql
-- 4-H Club Calapan City Federation — Unified Membership Terms & Directory Consent
-- Non-destructive migration for Supabase Dashboard -> SQL Editor.
-- Adds terms version and public directory consent source/basis metadata to
-- existing public.members table while preserving all existing records.
-- ============================================================================

BEGIN;

ALTER TABLE public.members
  ADD COLUMN IF NOT EXISTS terms_version TEXT,
  ADD COLUMN IF NOT EXISTS public_directory_consent_source TEXT,
  ADD COLUMN IF NOT EXISTS public_directory_consent_basis TEXT,
  ADD COLUMN IF NOT EXISTS public_directory_recorded_by_admin_id INTEGER
    REFERENCES public.admin_users(id) ON DELETE SET NULL;

-- Backfill terms_version for existing members who already accepted privacy_consent
UPDATE public.members
SET terms_version = '2026-v1'
WHERE privacy_consent = TRUE
  AND terms_version IS NULL;

COMMIT;
