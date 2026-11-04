-- The example's rooms had no floor: Vardagsrum said "golv inte valt" beside a budget that sands and lacquers
-- its floor for 18 000 kr (blind review 3 nov, kortet landing-scene-numbers-disagree). Every demo room gets the
-- floor the jobs imply: parquet sanded in the living room, kept in bedroom and hall, clinker kept in the kitchen,
-- new clinker in the bathroom (Kakelsättning badrum). Only demo projects; a room whose floor_spec already has a
-- material is left as it is.
--
-- Revert:
--   UPDATE rooms r SET floor_spec = '{}'::jsonb FROM projects p
--     WHERE p.id = r.project_id AND (p.id = '00000000-0000-0000-0000-000000000001' OR p.project_type = 'demo_project')
--       AND r.floor_spec->>'demo_floor' = 'true';
--   and re-run the CREATE of seed_demo_project_for_user in 20261104140000 (without the set_demo_floors line).

CREATE OR REPLACE FUNCTION public.set_demo_floors(p_project_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_count integer;
BEGIN
  UPDATE rooms r
  SET floor_spec = coalesce(r.floor_spec, '{}'::jsonb) || f.spec
  FROM (VALUES
    ('Vardagsrum', '{"material":"parkett","state":"refinish","demo_floor":"true"}'::jsonb),
    ('Living Room', '{"material":"parkett","state":"refinish","demo_floor":"true"}'::jsonb),
    ('Sovrum', '{"material":"parkett","state":"keep","demo_floor":"true"}'::jsonb),
    ('Bedroom', '{"material":"parkett","state":"keep","demo_floor":"true"}'::jsonb),
    ('Hall', '{"material":"parkett","state":"keep","demo_floor":"true"}'::jsonb),
    ('Hallway', '{"material":"parkett","state":"keep","demo_floor":"true"}'::jsonb),
    ('Kök', '{"material":"klinker","state":"keep","demo_floor":"true"}'::jsonb),
    ('Kitchen', '{"material":"klinker","state":"keep","demo_floor":"true"}'::jsonb),
    ('Badrum', '{"material":"klinker","state":"new","demo_floor":"true"}'::jsonb),
    ('Bathroom', '{"material":"klinker","state":"new","demo_floor":"true"}'::jsonb)
  ) AS f(name, spec)
  WHERE r.project_id = p_project_id
    AND r.name = f.name
    AND coalesce(r.floor_spec->>'material', '') = '';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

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
  PERFORM set_demo_floors(v_project_id);
  RETURN v_project_id;
END;
$function$;

-- Once, for the public example and every demo already made.
SELECT public.set_demo_floors(p.id)
FROM projects p
WHERE p.id = '00000000-0000-0000-0000-000000000001'
   OR (p.project_type = 'demo_project' AND p.name LIKE 'Demo:%');
