-- The example's purchases counted against nothing: "Kvar mot budget +10 753 kr" in green beside 16 752 kr bought,
-- because no planned row in the material budget was for the paint, wallpaper or tiles that were bought (blind
-- review 3 nov, kortet landing-scene-numbers-disagree; beslut 4 nov § 1). Each job with purchases gets one planned
-- material row, a little above what was bought, and its purchases consume it (source_material_id), the way a firm
-- that planned before buying would see it. Only demo projects; a row already linked is left as it is.
--
-- Revert:
--   UPDATE materials m SET source_material_id = NULL FROM materials post
--     WHERE m.source_material_id = post.id AND post.description = '__demo_budget_post__';
--   DELETE FROM materials WHERE description = '__demo_budget_post__';
--   and re-run the previous CREATE of seed_demo_project_for_user (20261028010000 or earlier) without the PERFORM line.

CREATE OR REPLACE FUNCTION public.link_demo_purchases_to_budget(p_project_id uuid, p_is_en boolean DEFAULT false)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  g record;
  v_post uuid;
  v_posts integer := 0;
BEGIN
  FOR g IN
    SELECT m.task_id,
           t.title,
           min(m.room_id::text)::uuid AS room_id,
           min(m.created_by_user_id::text)::uuid AS creator,
           sum(coalesce(m.price_total, 0)) AS bought
    FROM materials m
    JOIN tasks t ON t.id = m.task_id
    WHERE m.project_id = p_project_id
      AND m.purchase_order_id IS NOT NULL
      AND m.source_material_id IS NULL
      AND m.task_id IS NOT NULL
    GROUP BY m.task_id, t.title
  LOOP
    v_post := gen_random_uuid();
    INSERT INTO materials (id, project_id, room_id, task_id, name, quantity, unit, price_per_unit, price_total, status, description, created_by_user_id)
    VALUES (
      v_post, p_project_id, g.room_id, g.task_id,
      CASE WHEN p_is_en THEN 'Materials: ' ELSE 'Material: ' END || g.title,
      1, CASE WHEN p_is_en THEN 'lot' ELSE 'post' END,
      ceil(g.bought * 1.08 / 100) * 100, ceil(g.bought * 1.08 / 100) * 100,
      'planned', '__demo_budget_post__', g.creator
    );
    UPDATE materials
    SET source_material_id = v_post
    WHERE project_id = p_project_id
      AND task_id = g.task_id
      AND purchase_order_id IS NOT NULL
      AND source_material_id IS NULL;
    v_posts := v_posts + 1;
  END LOOP;
  RETURN v_posts;
END;
$$;

REVOKE ALL ON FUNCTION public.link_demo_purchases_to_budget(uuid, boolean) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.seed_demo_project_for_user(p_owner_id uuid, p_language text DEFAULT 'sv'::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  v_project_id UUID;
  v_today DATE := CURRENT_DATE;
  v_is_en BOOLEAN := (p_language = 'en');
  v_min_start DATE;
BEGIN
  SELECT id INTO v_project_id
  FROM projects WHERE owner_id = p_owner_id AND project_type = 'demo_project' LIMIT 1;

  IF v_project_id IS NOT NULL THEN
    SELECT MIN(start_date) INTO v_min_start FROM tasks WHERE project_id = v_project_id AND start_date IS NOT NULL;
    IF v_min_start IS NOT NULL THEN
      UPDATE tasks SET start_date = v_today + (start_date - v_min_start) - 21,
                       finish_date = v_today + (finish_date - v_min_start) - 21
      WHERE project_id = v_project_id AND start_date IS NOT NULL;
    END IF;
    RETURN v_project_id;
  END IF;

  v_project_id := gen_random_uuid();
  INSERT INTO projects (id, name, description, owner_id, status, project_type, total_budget, address, city, postal_code, country)
  VALUES (v_project_id,
    CASE WHEN v_is_en THEN 'Demo: 3-room Apartment Renovation' ELSE 'Demo: Renovering Vasastan 3:a' END,
    CASE WHEN v_is_en THEN 'A demo project showcasing Renofine features. Surface renovation of a 3-room apartment in Stockholm.' ELSE 'Ytskiktsrenovering av 3-rumslägenhet i Vasastan, Stockholm. Ca 52 kvm.' END,
    p_owner_id, 'active', 'demo_project', 134000, 'Odengatan 45', 'Stockholm', '113 51', 'SE');

  PERFORM seed_demo_content(v_project_id, p_owner_id, p_language);
  PERFORM link_demo_purchases_to_budget(v_project_id, v_is_en);
  RETURN v_project_id;
END;
$function$;

-- Once, for the public example and every demo already made.
SELECT public.link_demo_purchases_to_budget(p.id, p.name LIKE 'Demo: 3-room%')
FROM projects p
WHERE p.id = '00000000-0000-0000-0000-000000000001'
   OR (p.project_type = 'demo_project' AND p.name LIKE 'Demo:%');
