-- The tiler's first line said the waterproofing was done, while the job "Tätskikt badrum" stands as Att göra in
-- the same demo: a guest reading both sees the example contradict itself. Now she says when it goes on.
-- seed_demo_dressing is redefined with the new line (same body as 20261123100000 otherwise), and the line already
-- seeded is rewritten in place.
--
-- Revert: re-run the seed_demo_dressing body of 20261123100000_demo_flat_furnished_and_talked.sql and swap the two
-- UPDATE statements' texts.

CREATE OR REPLACE FUNCTION seed_demo_dressing(p_project_id UUID, p_language TEXT DEFAULT 'sv')
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_en BOOLEAN := (p_language = 'en');
  v_plan_id UUID;
  v_owner UUID;
  v_firm TEXT;
  v_task UUID;
  v_wall RECORD;
  v_room RECORD;
  v_paint JSONB := '{"code": "NCS S 0502-Y", "hex": "#F1EEE4", "brand": "Alcro", "product": "Bestå helmatt"}'::jsonb;
BEGIN
  SELECT id INTO v_plan_id FROM floor_map_plans
  WHERE project_id = p_project_id ORDER BY is_default DESC, created_at ASC LIMIT 1;
  SELECT owner_id, CASE WHEN project_type = 'public_demo' THEN 'Sara Holm' END INTO v_owner, v_firm
  FROM projects WHERE id = p_project_id;
  IF v_owner IS NULL THEN RETURN; END IF;

  -- 1. Three walls carry an instruction: what the worker's card shows as the wall in its room and in true length.
  IF v_plan_id IS NOT NULL THEN
    FOR v_wall IN SELECT * FROM (VALUES
      (630, -10, 630, 240,
        'Kakel från golv till tak, vitt 20 × 20 med ljusgrå fog. Hela plattor i duschhörnet, kapet mot dörren.',
        'Tiles from floor to ceiling, white 20 × 20 with light grey grout. Whole tiles in the shower corner, cuts towards the door.'),
      (830, 240, 830, 660,
        'Fondväggen bakom sängen tapetseras med mönstrad tapet från Boråstapeter. Mönstret passas från fönsterhörnet. Spackla och grunda först.',
        'The feature wall behind the bed gets patterned wallpaper from Boråstapeter. Match the pattern from the window corner. Fill and prime first.'),
      (510, 760, -10, 760,
        'Målas i NCS S 0502-Y, två strykningar helmatt. Skruvhålen efter den gamla tavellisten spacklas först.',
        'Paint in NCS S 0502-Y, two coats, dead matt. Fill the screw holes from the old picture rail first.')
    ) AS w(x1, y1, x2, y2, sv, en)
    LOOP
      UPDATE floor_map_shapes
      SET shape_data = shape_data || jsonb_build_object('notes', CASE WHEN v_is_en THEN v_wall.en ELSE v_wall.sv END, 'demoNote', true)
      WHERE plan_id = v_plan_id AND shape_type = 'wall'
        AND coalesce(shape_data->>'notes', '') = ''
        AND (shape_data->'coordinates'->>'x1')::numeric = v_wall.x1 * CASE WHEN schema_version = 2 THEN 10 ELSE 1 END
        AND (shape_data->'coordinates'->>'y1')::numeric = v_wall.y1 * CASE WHEN schema_version = 2 THEN 10 ELSE 1 END
        AND (shape_data->'coordinates'->>'x2')::numeric = v_wall.x2 * CASE WHEN schema_version = 2 THEN 10 ELSE 1 END
        AND (shape_data->'coordinates'->>'y2')::numeric = v_wall.y2 * CASE WHEN schema_version = 2 THEN 10 ELSE 1 END;
    END LOOP;
  END IF;

  -- 2. Colour, ceiling and skirting per room, as the firm specified them, where the room has none.
  FOR v_room IN SELECT * FROM (VALUES
    ('Kök', 'Kitchen', '{"treatments": ["malat"]}'::jsonb, true, NULL::text,
      '{"material": "gips", "color": "NCS S 0500-N", "molding_type": "ingen"}'::jsonb, 'mdf_7cm'),
    ('Badrum', 'Bathroom', '{"treatments": ["kaklat"], "main_color": "Vitt kakel 20 × 20, ljusgrå fog"}'::jsonb, false, NULL,
      '{"material": "gips", "color": "NCS S 0500-N, våtrumsfärg", "molding_type": "ingen"}'::jsonb, 'ingen'),
    ('Vardagsrum', 'Living room', '{"treatments": ["malat"]}'::jsonb, true, NULL,
      '{"material": "puts", "color": "NCS S 0500-N", "molding_type": "halkarl"}'::jsonb, 'tra_10cm'),
    ('Sovrum', 'Bedroom', '{"treatments": ["malat", "tapetserat"], "has_accent_wall": true}'::jsonb, true,
      'Mönstrad tapet, Boråstapeter',
      '{"material": "puts", "color": "NCS S 0500-N", "molding_type": "halkarl"}'::jsonb, 'tra_10cm'),
    ('Hall', 'Hallway', '{"treatments": ["malat"]}'::jsonb, true, NULL,
      '{"material": "puts", "color": "NCS S 0500-N", "molding_type": "halkarl"}'::jsonb, 'tra_10cm')
  ) AS r(sv, en, wall, painted, accent, ceiling, skirting)
  LOOP
    UPDATE rooms SET
      wall_spec = v_room.wall
        || CASE WHEN v_room.painted THEN jsonb_build_object('main_color', 'NCS S 0502-Y', 'main_color_paint', v_paint) ELSE '{}'::jsonb END
        || CASE WHEN v_room.accent IS NOT NULL
             THEN jsonb_build_object('accent_wall_color', CASE WHEN v_is_en THEN 'Patterned wallpaper, Boråstapeter' ELSE v_room.accent END)
             ELSE '{}'::jsonb END,
      ceiling_spec = CASE WHEN v_is_en
        THEN jsonb_set(v_room.ceiling, '{color}', to_jsonb(replace(v_room.ceiling->>'color', 'våtrumsfärg', 'wet-room paint')))
        ELSE v_room.ceiling END,
      floor_spec = coalesce(floor_spec, '{}'::jsonb)
        || jsonb_build_object('skirting_type', v_room.skirting, 'demo_dressed', 'true')
        || CASE WHEN v_room.skirting = 'ingen' THEN '{}'::jsonb ELSE jsonb_build_object('skirting_color', 'NCS S 0500-N') END
    WHERE project_id = p_project_id AND lower(name) IN (lower(v_room.sv), lower(v_room.en))
      AND coalesce(wall_spec, '{}'::jsonb) = '{}'::jsonb
      AND coalesce(ceiling_spec, '{}'::jsonb) = '{}'::jsonb;
  END LOOP;

  -- 3. Two jobs with a few words said: the tiler about the bath, the painter about the papered wall. The firm's
  --    lines are the owner's (Sara Holm, the project lead, in the public demo); one is for the firm only.
  SELECT id INTO v_task FROM tasks
  WHERE project_id = p_project_id AND title IN ('Kakelsättning badrum', 'Bathroom tiling') ORDER BY created_at LIMIT 1;
  IF v_task IS NOT NULL AND NOT EXISTS (SELECT 1 FROM comments WHERE task_id = v_task) THEN
    INSERT INTO comments (project_id, task_id, entity_type, entity_id, created_by_user_id, author_display_name, content, visible_to_client, internal, created_at, updated_at)
    VALUES
      (p_project_id, v_task, 'task', v_task, v_owner, 'Maria Nilsson',
        CASE WHEN v_is_en THEN 'The waterproofing goes on Monday and dries until Thursday. I start tiling the shower then.'
             ELSE 'Tätskiktet läggs på måndag och torkar till torsdag. Då börjar jag sätta kakel i duschen.' END,
        true, false, now() - interval '2 days 5 hours', now() - interval '2 days 5 hours'),
      (p_project_id, v_task, 'task', v_task, v_owner, v_firm,
        CASE WHEN v_is_en THEN 'Good. The tiles from Kakelspecialisten arrive on Wednesday, I''ll put them in the hall.'
             ELSE 'Bra. Kaklet från Kakelspecialisten kommer på onsdag, jag ställer det i hallen.' END,
        true, false, now() - interval '2 days 3 hours', now() - interval '2 days 3 hours'),
      (p_project_id, v_task, 'task', v_task, v_owner, 'Maria Nilsson',
        CASE WHEN v_is_en THEN 'Light grey grout as we said? I''ll bring a sample so you can see it against the tile.'
             ELSE 'Ljusgrå fog som vi sa? Jag tar med en provbit så ni kan se den mot kaklet.' END,
        true, false, now() - interval '1 day 2 hours', now() - interval '1 day 2 hours');
  END IF;

  SELECT id INTO v_task FROM tasks
  WHERE project_id = p_project_id AND title IN ('Tapetsering fondvägg', 'Feature wall wallpapering') ORDER BY created_at LIMIT 1;
  IF v_task IS NOT NULL AND NOT EXISTS (SELECT 1 FROM comments WHERE task_id = v_task) THEN
    INSERT INTO comments (project_id, task_id, entity_type, entity_id, created_by_user_id, author_display_name, content, visible_to_client, internal, created_at, updated_at)
    VALUES
      (p_project_id, v_task, 'task', v_task, v_owner, 'Erik Lindström',
        CASE WHEN v_is_en THEN 'First drop is up. The pattern runs evenly from the window corner; it ends on half a pattern by the wardrobe.'
             ELSE 'Första våden är uppe. Mönstret går jämnt från fönsterhörnet, det slutar på ett halvt mönster vid garderoben.' END,
        true, false, now() - interval '5 hours', now() - interval '5 hours'),
      (p_project_id, v_task, 'task', v_task, v_owner, v_firm,
        CASE WHEN v_is_en THEN 'Sounds right. The customer has seen the photo and is happy.'
             ELSE 'Det låter rätt. Kunden har sett bilden och är nöjd.' END,
        true, false, now() - interval '4 hours', now() - interval '4 hours'),
      (p_project_id, v_task, 'task', v_task, v_owner, v_firm,
        CASE WHEN v_is_en THEN 'Erik has a roll left over. Take it back to Boråstapeter for a refund, it is on our order.'
             ELSE 'Erik har en rulle över. Lämna tillbaka den till Boråstapeter, den står på vår order.' END,
        false, true, now() - interval '3 hours', now() - interval '3 hours');
  END IF;
END;
$$;

UPDATE comments SET content = 'Tätskiktet läggs på måndag och torkar till torsdag. Då börjar jag sätta kakel i duschen.'
WHERE content = 'Tätskiktet är klart och torkar till torsdag. Då börjar jag sätta kakel i duschen.';
UPDATE comments SET content = 'The waterproofing goes on Monday and dries until Thursday. I start tiling the shower then.'
WHERE content = 'The waterproofing is done and dries until Thursday. I start tiling the shower then.';
