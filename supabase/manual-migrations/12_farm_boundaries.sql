-- ============================================================================
-- 12_farm_boundaries.sql (FUTURE MIGRATION — DO NOT APPLY DURING TESTING PHASE)
-- 4-H Club Calapan City Federation — Farm Boundary Tracing Persistence
-- Non-destructive migration for Supabase Dashboard -> SQL Editor.
-- Uses GeoJSON JSONB so no PostGIS extension is required.
-- ============================================================================

BEGIN;

ALTER TABLE public.farms
  ADD COLUMN IF NOT EXISTS boundary_geojson JSONB,
  ADD COLUMN IF NOT EXISTS estimated_area_sqm DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS estimated_area_hectares DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS boundary_public_visible BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS boundary_updated_at TIMESTAMPTZ;

COMMIT;
