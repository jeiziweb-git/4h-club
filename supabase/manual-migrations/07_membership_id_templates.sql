-- ============================================================================
-- 07_membership_id_templates.sql
-- 4-H Club Calapan City Federation — Membership ID Template Studio
-- Non-destructive migration for Supabase Dashboard -> SQL Editor.
-- Preserves all existing tables and membership records.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.membership_id_templates (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL DEFAULT 'Official 4-H Membership ID',
  status TEXT NOT NULL DEFAULT 'draft',
  front_background_key TEXT,
  back_background_key TEXT,
  config JSONB NOT NULL,
  updated_by_admin_id INTEGER REFERENCES public.admin_users(id) ON DELETE SET NULL,
  activated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT membership_id_templates_status_chk CHECK (status IN ('draft', 'active'))
);

CREATE UNIQUE INDEX IF NOT EXISTS membership_id_templates_status_idx
  ON public.membership_id_templates (status);

COMMIT;
