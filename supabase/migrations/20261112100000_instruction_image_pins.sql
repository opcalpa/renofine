-- Numbered pins on an instruction image (kilen d, 12 nov): where on the photo each
-- numbered line of the description applies. [{ "x": 0..1, "y": 0..1 }], number = index + 1.
ALTER TABLE public.worker_invite_instruction_images
  ADD COLUMN IF NOT EXISTS pins jsonb NOT NULL DEFAULT '[]'::jsonb;
