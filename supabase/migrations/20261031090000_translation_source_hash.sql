-- What each cached translation was made from (a hash of the source words), so a
-- task, room or object edited after the invite is translated again instead of
-- showing the worker its old translation. Rows without a hash count as stale
-- and are translated once more on the next load.
--
-- Revert:
--   ALTER TABLE public.task_translations DROP COLUMN IF EXISTS source_hash;
--   ALTER TABLE public.room_translations DROP COLUMN IF EXISTS source_hash;
--   ALTER TABLE public.room_item_translations DROP COLUMN IF EXISTS source_hash;

ALTER TABLE public.task_translations ADD COLUMN IF NOT EXISTS source_hash TEXT;
ALTER TABLE public.room_translations ADD COLUMN IF NOT EXISTS source_hash TEXT;
ALTER TABLE public.room_item_translations ADD COLUMN IF NOT EXISTS source_hash TEXT;
