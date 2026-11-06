-- Arbetets tråd har en adress och tre läsare (docs/beslut-fable-2026-11-06-trad.md).
--
-- 1. `internal`: firmans egna låsta rader. `visible_to_client = false` betydde både "firmans interna" och
--    "hantverkarens, inte kundens"; hantverkaren läser allt om jobbet utom det här.
-- 2. En adress, task_id: rader som bara bar entity_type/entity_id = 'task' får task_id, och rader med bara
--    task_id får tvillingen, så både nya och gamla läsare hittar hela tråden under övergången.
-- Idempotent: kan köras igen utan att ändra något mer.

ALTER TABLE public.comments
  ADD COLUMN IF NOT EXISTS internal boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.comments.internal IS
  'Bara firman: varken kunden eller hantverkaren. Låset sätter också visible_to_client = false.';

-- Firmans egna låsta rader: dolda för kund, inte ett svar, inte från fältet, inte skrivna av en hantverkare.
UPDATE public.comments
SET internal = true
WHERE internal = false
  AND visible_to_client = false
  AND parent_comment_id IS NULL
  AND report_id IS NULL
  AND intent IS NULL
  AND coalesce(author_display_name, '') NOT LIKE '%(worker)%';

-- entity → task_id
UPDATE public.comments c
SET task_id = t.id
FROM public.tasks t
WHERE c.task_id IS NULL
  AND c.entity_type = 'task'
  AND c.entity_id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  AND t.id = c.entity_id::uuid;

-- task_id → entity twin
UPDATE public.comments
SET entity_type = 'task', entity_id = task_id::text
WHERE task_id IS NOT NULL
  AND entity_type IS NULL;

CREATE INDEX IF NOT EXISTS comments_task_id_internal_idx
  ON public.comments (task_id)
  WHERE internal = false;
