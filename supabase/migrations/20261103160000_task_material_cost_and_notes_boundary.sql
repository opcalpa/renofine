-- The firm's material cost and internal notes leave tasks (nattprovet 3 nov, nattprov-kunden-far-firmans-arbetsdialog).
--
-- RLS is row based: anything on a tasks row goes to everyone who may see the task, the invited customer included.
-- material_estimate is what the firm pays for the material (the markup goes on top), material_items its cost lines
-- with markup per line, internal_notes "only for you and your team". The customer could read all three. They move to
-- task_costs, next to the markups that moved 25 aug (20260825120000_task_costs_boundary.sql), and are read by those
-- who may see costs: the owner, a co-owner and members with budget access, never a client.
--
-- The tasks columns stay one release so the bundle in browsers keeps working: a trigger moves anything written to
-- them into task_costs and empties them. A later migration drops them.

ALTER TABLE public.task_costs
  ADD COLUMN IF NOT EXISTS material_estimate numeric,
  ADD COLUMN IF NOT EXISTS material_items jsonb,
  ADD COLUMN IF NOT EXISTS internal_notes text;

INSERT INTO public.task_costs (task_id, project_id, material_estimate, material_items, internal_notes)
SELECT id, project_id, material_estimate, material_items, internal_notes
FROM public.tasks
WHERE material_estimate IS NOT NULL OR material_items IS NOT NULL OR internal_notes IS NOT NULL
ON CONFLICT (task_id) DO UPDATE
SET material_estimate = EXCLUDED.material_estimate,
    material_items = EXCLUDED.material_items,
    internal_notes = EXCLUDED.internal_notes;

ALTER TABLE public.tasks DISABLE TRIGGER update_tasks_updated_at;
UPDATE public.tasks SET material_estimate = NULL, material_items = NULL, internal_notes = NULL
WHERE material_estimate IS NOT NULL OR material_items IS NOT NULL OR internal_notes IS NOT NULL;
ALTER TABLE public.tasks ENABLE TRIGGER update_tasks_updated_at;

CREATE OR REPLACE FUNCTION public.tg_tasks_cost_columns_to_task_costs()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.material_estimate IS NULL AND NEW.material_items IS NULL AND NEW.internal_notes IS NULL THEN
    RETURN NULL;
  END IF;
  INSERT INTO task_costs (task_id, project_id, material_estimate, material_items, internal_notes)
  VALUES (NEW.id, NEW.project_id, NEW.material_estimate, NEW.material_items, NEW.internal_notes)
  ON CONFLICT (task_id) DO UPDATE
  SET material_estimate = coalesce(EXCLUDED.material_estimate, task_costs.material_estimate),
      material_items = coalesce(EXCLUDED.material_items, task_costs.material_items),
      internal_notes = coalesce(EXCLUDED.internal_notes, task_costs.internal_notes);
  UPDATE tasks SET material_estimate = NULL, material_items = NULL, internal_notes = NULL WHERE id = NEW.id;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS tasks_cost_columns_to_task_costs ON public.tasks;
CREATE TRIGGER tasks_cost_columns_to_task_costs
AFTER INSERT OR UPDATE OF material_estimate, material_items, internal_notes ON public.tasks
FOR EACH ROW EXECUTE FUNCTION public.tg_tasks_cost_columns_to_task_costs();

-- Search finds a task by its internal notes only for those who may read them.
CREATE OR REPLACE FUNCTION public.global_search(q text, per_type integer DEFAULT 5)
 RETURNS TABLE(entity_type text, entity_id uuid, project_id uuid, project_name text, title text, snippet text, meta jsonb)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
WITH
  scope AS (SELECT pid FROM my_project_ids() AS pid),
  -- ILIKE-mönstret måste neutralisera \ % _ i söktermen, annars blir "100%"
  -- ett jokertecken i stället för en sökning.
  input AS (
    SELECT
      '%' || replace(replace(replace(trim(q), '\', '\\'), '%', '\%'), '_', '\_') || '%' AS pat,
      -- Sifferform för beloppsmatchning: "2 948" och "2948" ska båda träffa
      -- totalen 2948. Tom sträng = ingen beloppssökning.
      regexp_replace(q, '\D', '', 'g') AS digits,
      least(greatest(per_type, 1), 10) AS cap
  ),

  t AS (
    SELECT 'task'::text AS entity_type, t.id, t.project_id,
           t.title, left(coalesce(t.description, ''), 120) AS snippet,
           '{}'::jsonb AS meta, t.updated_at,
           (t.title ILIKE (SELECT pat FROM input)) AS title_hit
    FROM tasks t, input
    WHERE t.project_id IN (SELECT pid FROM scope)
      AND (t.title ILIKE input.pat OR t.description ILIKE input.pat
           OR EXISTS (SELECT 1 FROM task_costs c WHERE c.task_id = t.id AND c.internal_notes ILIKE input.pat
                      AND user_can_view_costs(t.project_id))
           OR t.invoice_number ILIKE input.pat OR t.ocr_number ILIKE input.pat)
    ORDER BY title_hit DESC, t.updated_at DESC
    LIMIT (SELECT cap FROM input)
  ),
  m AS (
    SELECT 'material', m.id, m.project_id,
           m.name, left(coalesce(m.description, m.vendor_name, ''), 120),
           '{}'::jsonb, m.updated_at,
           (m.name ILIKE (SELECT pat FROM input))
    FROM materials m, input
    WHERE m.project_id IN (SELECT pid FROM scope)
      AND (m.name ILIKE input.pat OR m.description ILIKE input.pat
           OR m.vendor_name ILIKE input.pat)
    ORDER BY 8 DESC, m.updated_at DESC
    LIMIT (SELECT cap FROM input)
  ),
  po AS (
    SELECT 'purchaseOrder', po.id, po.project_id,
           po.vendor_name, coalesce('#' || nullif(po.invoice_number, ''), left(coalesce(po.notes,''),120)),
           jsonb_build_object('total', po.total), po.updated_at,
           (po.vendor_name ILIKE (SELECT pat FROM input))
    FROM purchase_orders po, input
    WHERE po.project_id IN (SELECT pid FROM scope)
      AND (po.vendor_name ILIKE input.pat OR po.invoice_number ILIKE input.pat
           OR po.ocr_number ILIKE input.pat OR po.notes ILIKE input.pat
           OR (input.digits <> '' AND po.total IS NOT NULL
               AND replace(po.total::text, '.', '') LIKE '%' || input.digits || '%'))
    ORDER BY 8 DESC, po.updated_at DESC
    LIMIT (SELECT cap FROM input)
  ),
  r AS (
    SELECT 'room', r.id, r.project_id,
           r.name, left(coalesce(r.description, r.notes, r.material, ''), 120),
           '{}'::jsonb, r.updated_at,
           (r.name ILIKE (SELECT pat FROM input))
    FROM rooms r, input
    WHERE r.project_id IN (SELECT pid FROM scope)
      AND (r.name ILIKE input.pat OR r.description ILIKE input.pat
           OR r.notes ILIKE input.pat OR r.material ILIKE input.pat)
    ORDER BY 8 DESC, r.updated_at DESC
    LIMIT (SELECT cap FROM input)
  ),
  ri AS (
    SELECT 'roomItem', ri.id, ri.project_id,
           ri.title, left(concat_ws(' · ', ri.category, ri.subtype, ri.series), 120),
           '{}'::jsonb, ri.updated_at,
           (ri.title ILIKE (SELECT pat FROM input))
    FROM room_items ri, input
    WHERE ri.project_id IN (SELECT pid FROM scope)
      AND (ri.title ILIKE input.pat OR ri.category ILIKE input.pat
           OR ri.subtype ILIKE input.pat OR ri.series ILIKE input.pat)
    ORDER BY 8 DESC, ri.updated_at DESC
    LIMIT (SELECT cap FROM input)
  ),
  c AS (
    SELECT 'comment', c.id, c.project_id,
           left(c.content, 80), c.author_display_name,
           jsonb_build_object('task_id', c.task_id), c.updated_at,
           false
    FROM comments c, input
    WHERE c.project_id IN (SELECT pid FROM scope)
      AND (c.content ILIKE input.pat OR c.author_display_name ILIKE input.pat)
    ORDER BY c.updated_at DESC
    LIMIT (SELECT cap FROM input)
  ),
  fr AS (
    SELECT 'fieldReport', fr.id, fr.project_id,
           left(coalesce(fr.raw_text, ''), 80), NULL::text,
           jsonb_build_object('task_id', fr.task_id), fr.created_at,
           false
    FROM field_reports fr, input
    WHERE fr.project_id IN (SELECT pid FROM scope)
      AND fr.raw_text ILIKE input.pat
    ORDER BY fr.created_at DESC
    LIMIT (SELECT cap FROM input)
  ),
  -- Teammedlemmar: project_shares bär display_name/display_email själv —
  -- ingen join mot profiles, vars RLS är ett känt minfält.
  tm AS (
    SELECT 'member', ps.id, ps.project_id,
           coalesce(nullif(ps.display_name, ''), ps.display_email),
           concat_ws(' · ', nullif(ps.role_type, ''), nullif(ps.company, ''), nullif(ps.display_email, '')),
           '{}'::jsonb, ps.created_at,
           (ps.display_name ILIKE (SELECT pat FROM input))
    FROM project_shares ps, input
    WHERE ps.project_id IN (SELECT pid FROM scope)
      AND (ps.display_name ILIKE input.pat OR ps.display_email ILIKE input.pat
           OR ps.company ILIKE input.pat OR ps.role_type ILIKE input.pat)
    ORDER BY 8 DESC, ps.created_at DESC
    LIMIT (SELECT cap FROM input)
  ),
  w AS (
    SELECT 'worker', w.id, w.project_id,
           w.worker_name,
           concat_ws(' · ', nullif(w.worker_phone, ''), nullif(w.worker_email, '')),
           '{}'::jsonb, w.created_at,
           (w.worker_name ILIKE (SELECT pat FROM input))
    FROM worker_access_tokens w, input
    WHERE w.project_id IN (SELECT pid FROM scope)
      AND (w.worker_name ILIKE input.pat OR w.worker_email ILIKE input.pat
           OR w.worker_phone ILIKE input.pat)
    ORDER BY 8 DESC, w.created_at DESC
    LIMIT (SELECT cap FROM input)
  ),
  qu AS (
    SELECT 'quote', qu.id, qu.project_id,
           coalesce(nullif(qu.title, ''), '#' || qu.quote_number),
           left(coalesce(qu.description, ''), 120),
           '{}'::jsonb, qu.updated_at,
           (qu.title ILIKE (SELECT pat FROM input))
    FROM quotes qu, input
    WHERE qu.project_id IN (SELECT pid FROM scope)
      AND (qu.title ILIKE input.pat OR qu.quote_number ILIKE input.pat
           OR qu.description ILIKE input.pat)
    ORDER BY 8 DESC, qu.updated_at DESC
    LIMIT (SELECT cap FROM input)
  ),
  inv AS (
    SELECT 'invoice', i.id, i.project_id,
           coalesce(nullif(i.title, ''), '#' || i.invoice_number),
           left(coalesce(i.description, ''), 120),
           '{}'::jsonb, i.updated_at,
           (i.title ILIKE (SELECT pat FROM input))
    FROM invoices i, input
    WHERE i.project_id IN (SELECT pid FROM scope)
      AND (i.title ILIKE input.pat OR i.invoice_number ILIKE input.pat
           OR i.ocr_reference ILIKE input.pat OR i.description ILIKE input.pat)
    ORDER BY 8 DESC, i.updated_at DESC
    LIMIT (SELECT cap FROM input)
  ),
  pr AS (
    SELECT 'project', p.id, p.id AS project_id,
           p.name, left(coalesce(p.description, ''), 120),
           '{}'::jsonb, p.updated_at,
           (p.name ILIKE (SELECT pat FROM input))
    FROM projects p, input
    WHERE p.id IN (SELECT pid FROM scope)
      AND (p.name ILIKE input.pat OR p.description ILIKE input.pat)
    ORDER BY 8 DESC, p.updated_at DESC
    LIMIT 3
  ),

  allt AS (
    SELECT * FROM t UNION ALL SELECT * FROM m UNION ALL SELECT * FROM po
    UNION ALL SELECT * FROM r UNION ALL SELECT * FROM ri UNION ALL SELECT * FROM c
    UNION ALL SELECT * FROM fr UNION ALL SELECT * FROM tm UNION ALL SELECT * FROM w
    UNION ALL SELECT * FROM qu UNION ALL SELECT * FROM inv UNION ALL SELECT * FROM pr
  )
SELECT a.entity_type, a.id, a.project_id, p.name, a.title, nullif(a.snippet, ''), a.meta
FROM allt a
LEFT JOIN projects p ON p.id = a.project_id
WHERE length(trim(q)) >= 2;
$function$;

