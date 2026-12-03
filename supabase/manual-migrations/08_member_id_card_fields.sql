-- ============================================================================
-- 08_member_id_card_fields.sql
-- 4-H Club Calapan City Federation — Official Membership ID Member Fields
-- Non-destructive migration for Supabase Dashboard -> SQL Editor.
-- Adds structured name parts, sex assigned at birth, and emergency contact
-- columns to public.members while preserving all existing member records.
-- ============================================================================

BEGIN;

ALTER TABLE public.members
  ADD COLUMN IF NOT EXISTS first_name TEXT,
  ADD COLUMN IF NOT EXISTS middle_name TEXT,
  ADD COLUMN IF NOT EXISTS last_name TEXT,
  ADD COLUMN IF NOT EXISTS sex_assigned_at_birth TEXT,
  ADD COLUMN IF NOT EXISTS emergency_contact_name TEXT,
  ADD COLUMN IF NOT EXISTS emergency_contact_number TEXT,
  ADD COLUMN IF NOT EXISTS emergency_contact_address TEXT;

COMMIT;
