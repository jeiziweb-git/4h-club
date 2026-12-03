-- ============================================================================
-- 10_public_member_directory.sql
-- 4-H Club Calapan City Federation — Public 4-H Member Directory
-- Non-destructive migration for Supabase Dashboard -> SQL Editor.
-- Adds opt-in directory consent, opaque public slug, admin suppression, and
-- farm-member public verification/consent flags. Preserves all existing records
-- with public visibility OFF by default.
-- ============================================================================

BEGIN;

ALTER TABLE public.members
  ADD COLUMN IF NOT EXISTS public_directory_slug TEXT,
  ADD COLUMN IF NOT EXISTS public_directory_consent BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS public_directory_consent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS public_directory_withdrawn_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS public_directory_suppressed BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS public_directory_updated_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS members_public_directory_slug_idx
  ON public.members (public_directory_slug)
  WHERE public_directory_slug IS NOT NULL;

ALTER TABLE public.farm_member_links
  ADD COLUMN IF NOT EXISTS is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS public_consent BOOLEAN NOT NULL DEFAULT FALSE;

COMMIT;
