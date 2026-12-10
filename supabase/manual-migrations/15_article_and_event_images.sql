-- Manual non-destructive migration for multi-photo News Articles & Events galleries
-- Run in Supabase Dashboard SQL Editor before deploying multi-photo gallery writes.

CREATE TABLE IF NOT EXISTS public.article_images (
  id SERIAL PRIMARY KEY,
  article_id INTEGER NOT NULL REFERENCES public.articles(id) ON DELETE CASCADE,
  image_key TEXT NOT NULL,
  caption TEXT,
  alt_text TEXT,
  display_order INTEGER NOT NULL DEFAULT 0,
  is_cover BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS article_images_article_idx
  ON public.article_images (article_id, display_order);

CREATE INDEX IF NOT EXISTS article_images_key_idx
  ON public.article_images (image_key);

CREATE TABLE IF NOT EXISTS public.event_images (
  id SERIAL PRIMARY KEY,
  event_id INTEGER NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  image_key TEXT NOT NULL,
  caption TEXT,
  alt_text TEXT,
  display_order INTEGER NOT NULL DEFAULT 0,
  is_cover BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS event_images_event_idx
  ON public.event_images (event_id, display_order);

CREATE INDEX IF NOT EXISTS event_images_key_idx
  ON public.event_images (image_key);
