-- ============================================================================
-- 13_member_programs_and_registries.sql
-- 4-H Club Calapan City Federation — Program Beneficiary & Agricultural Registries
-- Non-destructive migration for Supabase Dashboard -> SQL Editor.
-- Adds private admin-only fields for 4-H/DA programs received and RSBSA/NCFRS
-- registration status while preserving all existing member records.
-- ============================================================================

BEGIN;

ALTER TABLE public.members
  ADD COLUMN IF NOT EXISTS programs_received JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS rsbsa_registered BOOLEAN,
  ADD COLUMN IF NOT EXISTS ncfrs_registered BOOLEAN;

COMMIT;
