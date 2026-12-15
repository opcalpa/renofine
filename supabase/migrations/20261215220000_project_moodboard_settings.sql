-- The moodboard's background and spacing belong to the project, not to whoever opens it (BACKLOG
-- photos-kept-as-before-2026-12-15, Carl 15 dec): until now they were per person in profiles.ui_preferences,
-- so two people saw the same board in two colours. Shape: { "bg": "#ffffff", "gap": true, "gapSize": 8 }.
-- Written through the projects update policy that already holds (the owner).
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS moodboard_settings jsonb NOT NULL DEFAULT '{}'::jsonb;
