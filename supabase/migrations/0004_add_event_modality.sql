-- Additive migration: add explicit event_modality column to public.event_briefs
-- Safe for existing rows: defaults to 'online' and constrains values to online, in_person, hybrid.

ALTER TABLE public.event_briefs
  ADD COLUMN IF NOT EXISTS event_modality text NOT NULL DEFAULT 'online';

ALTER TABLE public.event_briefs
  DROP CONSTRAINT IF EXISTS event_briefs_event_modality_check;

ALTER TABLE public.event_briefs
  ADD CONSTRAINT event_briefs_event_modality_check
  CHECK (event_modality IN ('online', 'in_person', 'hybrid'));
