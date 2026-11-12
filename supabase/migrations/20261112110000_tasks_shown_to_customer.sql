-- A photo sent to a worker from the site (kilen 12 nov) is the firm's work order, not news for the
-- customer: their view ("Denna vecka") leaves it out. Not a secret (no RLS): it only keeps noise away.
ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS shown_to_customer boolean NOT NULL DEFAULT true;
