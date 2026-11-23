-- The example flat furnished, lit and talked about (cards startsidan-ritningen-star-kvar-2026-11-18 punkt 1, 2, 4, 5
-- and andrej-varje-pixel-och-ritningen-som-guide-2026-11-19 punkt 5; Carl 23 nov: "så länge de ser snygga och
-- välskapta ut för gäster", ja till alla demokonton).
--
-- Measured 18 nov: the example had furniture only in the kitchen and bath, no windows, no written instruction,
-- no colour or ceiling on any room and no word said on any of its 13 jobs. A guest saw five empty boxes, and
-- Andrej's page had nothing to show. Now:
--   1. The drawing (seed_demo_floor_objects, rows from e2e/demo-fixture-draw.spec.ts via scripts/demo-fixture-sql.mjs):
--      kitchen and bath as before (tag 'kitchen-bath', 17 shapes), plus four windows and the living room, bedroom
--      and hall furnished (tag 'home'), and one written instruction on an object in every room.
--   2. seed_demo_dressing: three walls carry an instruction (bath tiles, the bedroom's papered wall, the living
--      room's paint); every room gets its wall colour, ceiling and skirting where it has none; the tiling and the
--      wallpaper jobs get a short conversation with the firm, one line of it "Bara firman".
--   3. Applied to the public demo and every personal demo copy. The drawing step resolves every room and wall
--      BEFORE it deletes anything, so a copy whose owner redrew the walls keeps what it has; the old copies without
--      a drawing get step 2 only.
-- Receipts on the three purchases are not seeded: a receipt is a file in private storage, and a made-up receipt
-- from a real shop is not something the example should show.
--
-- Revert:
--   re-run the function body of 20261030090000_demo_kitchen_row_inside_the_wall.sql (seed_demo_floor_objects), then
--   DELETE FROM floor_map_shapes WHERE shape_data->'metadata'->>'demoFixture' = 'home';
--   UPDATE floor_map_shapes SET shape_data = shape_data - 'notes' - 'demoNote' WHERE shape_data->>'demoNote' = 'true';
--   UPDATE rooms SET wall_spec = '{}'::jsonb, ceiling_spec = '{}'::jsonb, floor_spec = floor_spec - 'skirting_type' - 'skirting_color' - 'demo_dressed'
--     WHERE floor_spec->>'demo_dressed' = 'true';
--   DELETE FROM comments c USING projects p WHERE c.project_id = p.id AND p.project_type IN ('public_demo', 'demo_project')
--     AND c.content IN (<the twelve lines, sv and en, in seed_demo_dressing § 3>);
--   then SELECT seed_demo_floor_objects(id, ...) for the demo projects as at the end of this file.

-- What a firm would have said about the flat: instructions on three walls, colour and ceiling per room, and a short
-- conversation on two jobs. Each part only fills what is empty, so a copy its owner has written in keeps its words.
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
        CASE WHEN v_is_en THEN 'The waterproofing is done and dries until Thursday. I start tiling the shower then.'
             ELSE 'Tätskiktet är klart och torkar till torsdag. Då börjar jag sätta kakel i duschen.' END,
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

CREATE OR REPLACE FUNCTION seed_demo_floor_objects(p_project_id UUID, p_language TEXT DEFAULT 'sv')
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_en BOOLEAN := (p_language = 'en');
  v_plan_id UUID;
  v_rows JSONB :=
'[{"id":"__ID_0__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":300,"y":325},{"x":310,"y":335}]},"strokeColor":"#374151","strokeWidth":2,"name":"Kylskåp","objectCategory":"kitchen","rotation":0,"zIndex":100,"wallRelative":{"wallId":"__WALL_-10_-10_630_-10__","distanceFromWallStart":100,"perpendicularOffset":100,"width":600,"depth":650,"height":1850,"elevationBottom":0},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"refrigerator","placementX":300,"placementY":325,"scale":1,"rotation":0,"elevationHeight":1850,"elevationBottom":0,"depth":650},"notes":"Eluttag bakom kylen, 300 mm över golv. Lämna 50 mm luft bakom för ventilationen.","points":{"points":[{"x":300,"y":325},{"x":310,"y":335}]}},"room_id":"__ROOM_Kök__","schema_version":2,"fixture":"kitchen-bath","name_en":"Refrigerator","item":{"category":"kitchen","subtype":"refrigerator"}},{"id":"__ID_1__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":900,"y":300},{"x":910,"y":310}]},"strokeColor":"#374151","strokeWidth":2,"name":"Underskåp","objectCategory":"kitchen","rotation":0,"zIndex":101,"wallRelative":{"wallId":"__WALL_-10_-10_630_-10__","distanceFromWallStart":700,"perpendicularOffset":100,"width":600,"depth":600,"height":870,"elevationBottom":0},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"base_cabinet","placementX":900,"placementY":300,"scale":1,"rotation":0,"elevationHeight":870,"elevationBottom":0,"depth":600,"plinthMM":150},"points":{"points":[{"x":900,"y":300},{"x":910,"y":310}]}},"room_id":"__ROOM_Kök__","schema_version":2,"fixture":"kitchen-bath","name_en":"Base Cabinet","item":{"category":"kitchen","subtype":"base_cabinet"}},{"id":"__ID_2__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":1500,"y":300},{"x":1510,"y":310}]},"strokeColor":"#374151","strokeWidth":2,"name":"Underskåp","objectCategory":"kitchen","rotation":0,"zIndex":102,"wallRelative":{"wallId":"__WALL_-10_-10_630_-10__","distanceFromWallStart":1300,"perpendicularOffset":100,"width":600,"depth":600,"height":870,"elevationBottom":0},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"base_cabinet","placementX":1500,"placementY":300,"scale":1,"rotation":0,"elevationHeight":870,"elevationBottom":0,"depth":600,"plinthMM":150},"points":{"points":[{"x":1500,"y":300},{"x":1510,"y":310}]}},"room_id":"__ROOM_Kök__","schema_version":2,"fixture":"kitchen-bath","name_en":"Base Cabinet","item":{"category":"kitchen","subtype":"base_cabinet"}},{"id":"__ID_3__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":2100,"y":300},{"x":2110,"y":310}]},"strokeColor":"#374151","strokeWidth":2,"name":"Diskmaskin","objectCategory":"kitchen","rotation":0,"zIndex":103,"wallRelative":{"wallId":"__WALL_-10_-10_630_-10__","distanceFromWallStart":1900,"perpendicularOffset":100,"width":600,"depth":600,"height":820,"elevationBottom":0},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"dishwasher","placementX":2100,"placementY":300,"scale":1,"rotation":0,"elevationHeight":820,"elevationBottom":0,"depth":600,"plinthMM":150},"points":{"points":[{"x":2100,"y":300},{"x":2110,"y":310}]}},"room_id":"__ROOM_Kök__","schema_version":2,"fixture":"kitchen-bath","name_en":"Dishwasher","item":{"category":"kitchen","subtype":"dishwasher"}},{"id":"__ID_4__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":2700,"y":300},{"x":2710,"y":310}]},"strokeColor":"#374151","strokeWidth":2,"name":"Underskåp","objectCategory":"kitchen","rotation":0,"zIndex":104,"wallRelative":{"wallId":"__WALL_-10_-10_630_-10__","distanceFromWallStart":2500,"perpendicularOffset":100,"width":600,"depth":600,"height":870,"elevationBottom":0},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"base_cabinet","placementX":2700,"placementY":300,"scale":1,"rotation":0,"elevationHeight":870,"elevationBottom":0,"depth":600,"plinthMM":150},"points":{"points":[{"x":2700,"y":300},{"x":2710,"y":310}]}},"room_id":"__ROOM_Kök__","schema_version":2,"fixture":"kitchen-bath","name_en":"Base Cabinet","item":{"category":"kitchen","subtype":"base_cabinet"}},{"id":"__ID_5__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":3300,"y":300},{"x":3310,"y":310}]},"strokeColor":"#374151","strokeWidth":2,"name":"Underskåp","objectCategory":"kitchen","rotation":0,"zIndex":105,"wallRelative":{"wallId":"__WALL_-10_-10_630_-10__","distanceFromWallStart":3100,"perpendicularOffset":100,"width":600,"depth":600,"height":870,"elevationBottom":0},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"base_cabinet","placementX":3300,"placementY":300,"scale":1,"rotation":0,"elevationHeight":870,"elevationBottom":0,"depth":600,"plinthMM":150},"points":{"points":[{"x":3300,"y":300},{"x":3310,"y":310}]}},"room_id":"__ROOM_Kök__","schema_version":2,"fixture":"kitchen-bath","name_en":"Base Cabinet","item":{"category":"kitchen","subtype":"base_cabinet"}},{"id":"__ID_6__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":1500,"y":250},{"x":1510,"y":260}]},"strokeColor":"#374151","strokeWidth":2,"name":"Diskho","objectCategory":"kitchen","rotation":0,"zIndex":106,"wallRelative":{"wallId":"__WALL_-10_-10_630_-10__","distanceFromWallStart":1200,"perpendicularOffset":100,"width":800,"depth":500,"height":200,"elevationBottom":900},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"kitchen_sink","placementX":1500,"placementY":250,"scale":1,"rotation":0,"elevationHeight":200,"elevationBottom":900,"depth":500},"notes":"Diskhon underlimmas i bänkskivan. Blandaren 50 mm från väggen, avstängning i underskåpet.","points":{"points":[{"x":1500,"y":250},{"x":1510,"y":260}]}},"room_id":"__ROOM_Kök__","schema_version":2,"fixture":"kitchen-bath","name_en":"Sink","item":{"category":"kitchen","subtype":"kitchen_sink"}},{"id":"__ID_7__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":3300,"y":260},{"x":3310,"y":270}]},"strokeColor":"#374151","strokeWidth":2,"name":"Häll","objectCategory":"kitchen","rotation":0,"zIndex":107,"wallRelative":{"wallId":"__WALL_-10_-10_630_-10__","distanceFromWallStart":3100,"perpendicularOffset":100,"width":600,"depth":520,"height":50,"elevationBottom":900},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"cooktop","placementX":3300,"placementY":260,"scale":1,"rotation":0,"elevationHeight":50,"elevationBottom":900,"depth":520,"host":{"id":"__ID_5__","kind":"object","alongMM":0,"acrossMM":-40,"aboveMM":900,"turn":0}},"points":{"points":[{"x":3300,"y":260},{"x":3310,"y":270}]}},"room_id":"__ROOM_Kök__","schema_version":2,"fixture":"kitchen-bath","name_en":"Cooktop","item":{"category":"kitchen","subtype":"cooktop"}},{"id":"__ID_8__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":1125,"y":22.5},{"x":1135,"y":32.5}]},"strokeColor":"#374151","strokeWidth":2,"name":"Dubbeluttag","objectCategory":"electrical","rotation":0,"zIndex":108,"wallRelative":{"wallId":"__WALL_-10_-10_630_-10__","distanceFromWallStart":1150,"perpendicularOffset":100,"width":150,"depth":45,"height":80,"elevationBottom":1100},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"double_outlet","placementX":1125,"placementY":22.5,"scale":1,"rotation":0,"elevationHeight":80,"elevationBottom":1100,"depth":45},"points":{"points":[{"x":1125,"y":22.5},{"x":1135,"y":32.5}]}},"room_id":"__ROOM_Kök__","schema_version":2,"fixture":"kitchen-bath","name_en":"Double Outlet","item":{"category":"electrical","subtype":"double_outlet"}},{"id":"__ID_9__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":2325,"y":22.5},{"x":2335,"y":32.5}]},"strokeColor":"#374151","strokeWidth":2,"name":"Dubbeluttag","objectCategory":"electrical","rotation":0,"zIndex":109,"wallRelative":{"wallId":"__WALL_-10_-10_630_-10__","distanceFromWallStart":2350,"perpendicularOffset":100,"width":150,"depth":45,"height":80,"elevationBottom":1100},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"double_outlet","placementX":2325,"placementY":22.5,"scale":1,"rotation":0,"elevationHeight":80,"elevationBottom":1100,"depth":45},"points":{"points":[{"x":2325,"y":22.5},{"x":2335,"y":32.5}]}},"room_id":"__ROOM_Kök__","schema_version":2,"fixture":"kitchen-bath","name_en":"Double Outlet","item":{"category":"electrical","subtype":"double_outlet"}},{"id":"__ID_10__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":2925,"y":22.5},{"x":2935,"y":32.5}]},"strokeColor":"#374151","strokeWidth":2,"name":"Dubbeluttag","objectCategory":"electrical","rotation":0,"zIndex":110,"wallRelative":{"wallId":"__WALL_-10_-10_630_-10__","distanceFromWallStart":2950,"perpendicularOffset":100,"width":150,"depth":45,"height":80,"elevationBottom":1100},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"double_outlet","placementX":2925,"placementY":22.5,"scale":1,"rotation":0,"elevationHeight":80,"elevationBottom":1100,"depth":45},"points":{"points":[{"x":2925,"y":22.5},{"x":2935,"y":32.5}]}},"room_id":"__ROOM_Kök__","schema_version":2,"fixture":"kitchen-bath","name_en":"Double Outlet","item":{"category":"electrical","subtype":"double_outlet"}},{"id":"__ID_11__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"wall","color":null,"stroke_color":"#374151","shape_data":{"coordinates":{"x1":5300,"y1":-100,"x2":5300,"y2":900},"thicknessMM":80,"heightMM":2400,"strokeColor":"#374151","metadata":{"lengthMM":1000,"wallKind":"partition"},"points":{"x1":5300,"y1":-100,"x2":5300,"y2":900}},"room_id":null,"schema_version":2,"fixture":"kitchen-bath","name_en":null,"item":null},{"id":"__ID_12__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":5790,"y":450},{"x":5800,"y":460}]},"strokeColor":"#374151","strokeWidth":2,"name":"Dusch","objectCategory":"plumbing","rotation":270,"zIndex":111,"wallRelative":{"wallId":"__ID_11__","distanceFromWallStart":100,"perpendicularOffset":-940,"width":900,"depth":900,"height":2000,"elevationBottom":0},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"plumbing_shower","placementX":5790,"placementY":450,"scale":1,"rotation":270,"elevationHeight":2000,"elevationBottom":0,"depth":900},"notes":"Golvbrunnen flyttas till hörnet. Fall 1:50 mot brunnen inom duschen, 1:100 i resten av rummet.","points":{"points":[{"x":5790,"y":450},{"x":5800,"y":460}]}},"room_id":"__ROOM_Badrum__","schema_version":2,"fixture":"kitchen-bath","name_en":"Shower","item":{"category":"plumbing","subtype":"plumbing_shower"}},{"id":"__ID_13__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":5750,"y":450},{"x":5760,"y":460}]},"strokeColor":"#374151","strokeWidth":2,"name":"Golvbrunn","objectCategory":"plumbing","rotation":0,"zIndex":112,"metadata":{"isUnifiedObject":true,"unifiedObjectId":"plumbing_floor_drain","placementX":5750,"placementY":450,"scale":1,"rotation":0,"elevationHeight":50,"elevationBottom":0,"depth":150},"points":{"points":[{"x":5750,"y":450},{"x":5760,"y":460}]}},"room_id":"__ROOM_Badrum__","schema_version":2,"fixture":"kitchen-bath","name_en":"Floor drain","item":{"category":"plumbing","subtype":"plumbing_floor_drain"}},{"id":"__ID_14__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":4700,"y":225},{"x":4710,"y":235}]},"strokeColor":"#374151","strokeWidth":2,"name":"Handfat","objectCategory":"plumbing","rotation":0,"zIndex":113,"wallRelative":{"wallId":"__WALL_-10_-10_630_-10__","distanceFromWallStart":4500,"perpendicularOffset":100,"width":600,"depth":450,"height":200,"elevationBottom":850},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"plumbing_sink","placementX":4700,"placementY":225,"scale":1,"rotation":0,"elevationHeight":200,"elevationBottom":850,"depth":450},"notes":"Kommoden hängs på 850 mm till ovankant. Blandaren i väggen, rören dolda.","points":{"points":[{"x":4700,"y":225},{"x":4710,"y":235}]}},"room_id":"__ROOM_Badrum__","schema_version":2,"fixture":"kitchen-bath","name_en":"Washbasin","item":{"category":"plumbing","subtype":"plumbing_sink"}},{"id":"__ID_15__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":5875,"y":1450},{"x":5885,"y":1460}]},"strokeColor":"#374151","strokeWidth":2,"name":"Toalett","objectCategory":"plumbing","rotation":90,"zIndex":114,"wallRelative":{"wallId":"__WALL_630_-10_630_240__","distanceFromWallStart":1365,"perpendicularOffset":100,"width":370,"depth":650,"height":800,"elevationBottom":0},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"plumbing_toilet","placementX":5875,"placementY":1450,"scale":1,"rotation":90,"elevationHeight":800,"elevationBottom":0,"depth":650},"points":{"points":[{"x":5875,"y":1450},{"x":5885,"y":1460}]}},"room_id":"__ROOM_Badrum__","schema_version":2,"fixture":"kitchen-bath","name_en":"Toilet","item":{"category":"plumbing","subtype":"plumbing_toilet"}},{"id":"__ID_16__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":5100,"y":22.5},{"x":5110,"y":32.5}]},"strokeColor":"#374151","strokeWidth":2,"name":"Dubbeluttag","objectCategory":"electrical","rotation":0,"zIndex":115,"wallRelative":{"wallId":"__WALL_-10_-10_630_-10__","distanceFromWallStart":5125,"perpendicularOffset":100,"width":150,"depth":45,"height":80,"elevationBottom":1100},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"double_outlet","placementX":5100,"placementY":22.5,"scale":1,"rotation":0,"elevationHeight":80,"elevationBottom":1100,"depth":45},"points":{"points":[{"x":5100,"y":22.5},{"x":5110,"y":32.5}]}},"room_id":"__ROOM_Badrum__","schema_version":2,"fixture":"kitchen-bath","name_en":"Double Outlet","item":{"category":"electrical","subtype":"double_outlet"}},{"id":"__ID_17__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"opening","color":null,"stroke_color":null,"shape_data":{"openingKind":"window","parentWallId":"__WALL_-10_760_-10_-10__","positionOnWall":0.8571428571428571,"openingDirection":"left","coordinates":{"x1":-100,"y1":1500,"x2":-100,"y2":500},"metadata":{"widthMM":1000},"points":{"x1":-100,"y1":1500,"x2":-100,"y2":500}},"room_id":null,"schema_version":2,"fixture":"home","name_en":null,"item":null},{"id":"__ID_18__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"opening","color":null,"stroke_color":null,"shape_data":{"openingKind":"window","parentWallId":"__WALL_-10_760_-10_-10__","positionOnWall":0.4025974025974026,"openingDirection":"left","coordinates":{"x1":-100,"y1":5100,"x2":-100,"y2":3900},"metadata":{"widthMM":1200},"points":{"x1":-100,"y1":5100,"x2":-100,"y2":3900}},"room_id":null,"schema_version":2,"fixture":"home","name_en":null,"item":null},{"id":"__ID_19__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"opening","color":null,"stroke_color":null,"shape_data":{"openingKind":"window","parentWallId":"__WALL_-10_760_-10_-10__","positionOnWall":0.14285714285714285,"openingDirection":"left","coordinates":{"x1":-100,"y1":7100,"x2":-100,"y2":5900},"metadata":{"widthMM":1200},"points":{"x1":-100,"y1":7100,"x2":-100,"y2":5900}},"room_id":null,"schema_version":2,"fixture":"home","name_en":null,"item":null},{"id":"__ID_20__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"opening","color":null,"stroke_color":null,"shape_data":{"openingKind":"window","parentWallId":"__WALL_830_660_510_660__","positionOnWall":0.5,"openingDirection":"left","coordinates":{"x1":7300,"y1":6600,"x2":6100,"y2":6600},"metadata":{"widthMM":1200},"points":{"x1":7300,"y1":6600,"x2":6100,"y2":6600}},"room_id":null,"schema_version":2,"fixture":"home","name_en":null,"item":null},{"id":"__ID_21__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":3950,"y":7050},{"x":3960,"y":7060}]},"strokeColor":"#374151","strokeWidth":2,"name":"3-sits soffa","objectCategory":"furniture","rotation":180,"zIndex":116,"wallRelative":{"wallId":"__WALL_510_760_-10_760__","distanceFromWallStart":100,"perpendicularOffset":100,"width":2100,"depth":900,"height":850,"elevationBottom":0},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"furniture_sofa_3","placementX":3950,"placementY":7050,"scale":1,"rotation":180,"elevationHeight":850,"elevationBottom":0,"depth":900},"points":{"points":[{"x":3950,"y":7050},{"x":3960,"y":7060}]}},"room_id":"__ROOM_Vardagsrum__","schema_version":2,"fixture":"home","name_en":"3-seat sofa","item":null},{"id":"__ID_22__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":3900,"y":6200},{"x":3910,"y":6210}]},"strokeColor":"#374151","strokeWidth":2,"name":"Soffbord","objectCategory":"furniture","rotation":0,"zIndex":117,"metadata":{"isUnifiedObject":true,"unifiedObjectId":"furniture_coffee_table","placementX":3900,"placementY":6200,"scale":1,"rotation":0,"elevationHeight":450,"elevationBottom":0,"depth":600},"points":{"points":[{"x":3900,"y":6200},{"x":3910,"y":6210}]}},"room_id":"__ROOM_Vardagsrum__","schema_version":2,"fixture":"home","name_en":"Coffee table","item":null},{"id":"__ID_23__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":3750,"y":3700},{"x":3760,"y":3710}]},"strokeColor":"#374151","strokeWidth":2,"name":"TV-bänk","objectCategory":"furniture","rotation":0,"zIndex":118,"wallRelative":{"wallId":"__WALL_-10_340_510_340__","distanceFromWallStart":3050,"perpendicularOffset":100,"width":1600,"depth":400,"height":500,"elevationBottom":0},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"furniture_tv_bench","placementX":3750,"placementY":3700,"scale":1,"rotation":0,"elevationHeight":500,"elevationBottom":0,"depth":400},"notes":"Dubbeluttag och antenn bakom TV-bänken, 400 mm över golv. Kabelkanal i väggen upp till TV:n.","points":{"points":[{"x":3750,"y":3700},{"x":3760,"y":3710}]}},"room_id":"__ROOM_Vardagsrum__","schema_version":2,"fixture":"home","name_en":"TV bench","item":null},{"id":"__ID_24__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":4850,"y":5200},{"x":4860,"y":5210}]},"strokeColor":"#374151","strokeWidth":2,"name":"Bokhylla","objectCategory":"furniture","rotation":90,"zIndex":119,"wallRelative":{"wallId":"__WALL_510_210_510_660__","distanceFromWallStart":2700,"perpendicularOffset":100,"width":800,"depth":300,"height":2000,"elevationBottom":0},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"furniture_bookshelf","placementX":4850,"placementY":5200,"scale":1,"rotation":90,"elevationHeight":2000,"elevationBottom":0,"depth":300},"points":{"points":[{"x":4850,"y":5200},{"x":4860,"y":5210}]}},"room_id":"__ROOM_Vardagsrum__","schema_version":2,"fixture":"home","name_en":"Bookshelf","item":null},{"id":"__ID_25__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":1300,"y":4700},{"x":1310,"y":4710}]},"strokeColor":"#374151","strokeWidth":2,"name":"Matbord","objectCategory":"furniture","rotation":0,"zIndex":120,"metadata":{"isUnifiedObject":true,"unifiedObjectId":"furniture_dining_table","placementX":1300,"placementY":4700,"scale":1,"rotation":0,"elevationHeight":740,"elevationBottom":0,"depth":900},"points":{"points":[{"x":1300,"y":4700},{"x":1310,"y":4710}]}},"room_id":"__ROOM_Vardagsrum__","schema_version":2,"fixture":"home","name_en":"Dining table","item":null},{"id":"__ID_26__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":900,"y":4000},{"x":910,"y":4010}]},"strokeColor":"#374151","strokeWidth":2,"name":"Stol","objectCategory":"furniture","rotation":0,"zIndex":121,"metadata":{"isUnifiedObject":true,"unifiedObjectId":"furniture_chair","placementX":900,"placementY":4000,"scale":1,"rotation":0,"elevationHeight":850,"elevationBottom":0,"depth":450},"points":{"points":[{"x":900,"y":4000},{"x":910,"y":4010}]}},"room_id":"__ROOM_Vardagsrum__","schema_version":2,"fixture":"home","name_en":"Chair","item":null},{"id":"__ID_27__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":1700,"y":4000},{"x":1710,"y":4010}]},"strokeColor":"#374151","strokeWidth":2,"name":"Stol","objectCategory":"furniture","rotation":0,"zIndex":122,"metadata":{"isUnifiedObject":true,"unifiedObjectId":"furniture_chair","placementX":1700,"placementY":4000,"scale":1,"rotation":0,"elevationHeight":850,"elevationBottom":0,"depth":450},"points":{"points":[{"x":1700,"y":4000},{"x":1710,"y":4010}]}},"room_id":"__ROOM_Vardagsrum__","schema_version":2,"fixture":"home","name_en":"Chair","item":null},{"id":"__ID_28__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":900,"y":5400},{"x":910,"y":5410}]},"strokeColor":"#374151","strokeWidth":2,"name":"Stol","objectCategory":"furniture","rotation":0,"zIndex":123,"metadata":{"isUnifiedObject":true,"unifiedObjectId":"furniture_chair","placementX":900,"placementY":5400,"scale":1,"rotation":0,"elevationHeight":850,"elevationBottom":0,"depth":450},"points":{"points":[{"x":900,"y":5400},{"x":910,"y":5410}]}},"room_id":"__ROOM_Vardagsrum__","schema_version":2,"fixture":"home","name_en":"Chair","item":null},{"id":"__ID_29__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":1700,"y":5400},{"x":1710,"y":5410}]},"strokeColor":"#374151","strokeWidth":2,"name":"Stol","objectCategory":"furniture","rotation":0,"zIndex":124,"metadata":{"isUnifiedObject":true,"unifiedObjectId":"furniture_chair","placementX":1700,"placementY":5400,"scale":1,"rotation":0,"elevationHeight":850,"elevationBottom":0,"depth":450},"points":{"points":[{"x":1700,"y":5400},{"x":1710,"y":5410}]}},"room_id":"__ROOM_Vardagsrum__","schema_version":2,"fixture":"home","name_en":"Chair","item":null},{"id":"__ID_30__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":1200,"y":6600},{"x":1210,"y":6610}]},"strokeColor":"#374151","strokeWidth":2,"name":"Fåtölj","objectCategory":"furniture","rotation":0,"zIndex":125,"metadata":{"isUnifiedObject":true,"unifiedObjectId":"furniture_armchair","placementX":1200,"placementY":6600,"scale":1,"rotation":0,"elevationHeight":800,"elevationBottom":0,"depth":850},"points":{"points":[{"x":1200,"y":6600},{"x":1210,"y":6610}]}},"room_id":"__ROOM_Vardagsrum__","schema_version":2,"fixture":"home","name_en":"Armchair","item":null},{"id":"__ID_31__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":7200,"y":4200},{"x":7210,"y":4210}]},"strokeColor":"#374151","strokeWidth":2,"name":"Dubbelsäng","objectCategory":"furniture","rotation":90,"zIndex":126,"wallRelative":{"wallId":"__WALL_830_240_830_660__","distanceFromWallStart":1000,"perpendicularOffset":100,"width":1600,"depth":2000,"height":550,"elevationBottom":0},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"furniture_bed_double","placementX":7200,"placementY":4200,"scale":1,"rotation":90,"elevationHeight":550,"elevationBottom":0,"depth":2000},"notes":"Två uttag med USB vid sängens sidor, 600 mm över golv. Lamputtag i taket ovanför fotänden.","points":{"points":[{"x":7200,"y":4200},{"x":7210,"y":4210}]}},"room_id":"__ROOM_Sovrum__","schema_version":2,"fixture":"home","name_en":"Double bed","item":null},{"id":"__ID_32__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":7700,"y":2800},{"x":7710,"y":2810}]},"strokeColor":"#374151","strokeWidth":2,"name":"Garderob","objectCategory":"furniture","rotation":0,"zIndex":127,"wallRelative":{"wallId":"__WALL_630_240_830_240__","distanceFromWallStart":900,"perpendicularOffset":100,"width":1000,"depth":600,"height":2100,"elevationBottom":0},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"furniture_wardrobe","placementX":7700,"placementY":2800,"scale":1,"rotation":0,"elevationHeight":2100,"elevationBottom":0,"depth":600},"points":{"points":[{"x":7700,"y":2800},{"x":7710,"y":2810}]}},"room_id":"__ROOM_Sovrum__","schema_version":2,"fixture":"home","name_en":"Wardrobe","item":null},{"id":"__ID_33__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":6700,"y":6200},{"x":6710,"y":6210}]},"strokeColor":"#374151","strokeWidth":2,"name":"Skrivbord","objectCategory":"furniture","rotation":180,"zIndex":128,"wallRelative":{"wallId":"__WALL_830_660_510_660__","distanceFromWallStart":1000,"perpendicularOffset":100,"width":1200,"depth":600,"height":740,"elevationBottom":0},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"furniture_desk","placementX":6700,"placementY":6200,"scale":1,"rotation":180,"elevationHeight":740,"elevationBottom":0,"depth":600},"points":{"points":[{"x":6700,"y":6200},{"x":6710,"y":6210}]}},"room_id":"__ROOM_Sovrum__","schema_version":2,"fixture":"home","name_en":"Desk","item":null},{"id":"__ID_34__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":3750,"y":2500},{"x":3760,"y":2510}]},"strokeColor":"#374151","strokeWidth":2,"name":"Garderob","objectCategory":"furniture","rotation":0,"zIndex":129,"wallRelative":{"wallId":"__WALL_-10_210_630_210__","distanceFromWallStart":3350,"perpendicularOffset":100,"width":1000,"depth":600,"height":2100,"elevationBottom":0},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"furniture_wardrobe","placementX":3750,"placementY":2500,"scale":1,"rotation":0,"elevationHeight":2100,"elevationBottom":0,"depth":600},"notes":"Garderoben står kvar under arbetet. Täck den med papp och tejp innan spackling och slipning.","points":{"points":[{"x":3750,"y":2500},{"x":3760,"y":2510}]}},"room_id":"__ROOM_Hall__","schema_version":2,"fixture":"home","name_en":"Wardrobe","item":null}]'::jsonb
  ;
  -- The written instructions in English for an English copy (the drawing is written in Swedish).
  v_notes_en JSONB := jsonb_build_object(
    'Eluttag bakom kylen, 300 mm över golv. Lämna 50 mm luft bakom för ventilationen.',
      'Outlet behind the fridge, 300 mm above the floor. Leave 50 mm of air behind it for ventilation.',
    'Diskhon underlimmas i bänkskivan. Blandaren 50 mm från väggen, avstängning i underskåpet.',
      'The sink is undermounted in the worktop. Tap 50 mm from the wall, shut-off valve in the base cabinet.',
    'Golvbrunnen flyttas till hörnet. Fall 1:50 mot brunnen inom duschen, 1:100 i resten av rummet.',
      'The floor drain moves to the corner. Fall 1:50 towards the drain inside the shower, 1:100 in the rest of the room.',
    'Kommoden hängs på 850 mm till ovankant. Blandaren i väggen, rören dolda.',
      'Hang the vanity unit with its top at 850 mm. Wall-mounted tap, pipes concealed.',
    'Dubbeluttag och antenn bakom TV-bänken, 400 mm över golv. Kabelkanal i väggen upp till TV:n.',
      'Double outlet and aerial socket behind the TV bench, 400 mm above the floor. Cable duct in the wall up to the TV.',
    'Två uttag med USB vid sängens sidor, 600 mm över golv. Lamputtag i taket ovanför fotänden.',
      'Two outlets with USB on either side of the bed, 600 mm above the floor. Ceiling light outlet above the foot of the bed.',
    'Garderoben står kvar under arbetet. Täck den med papp och tejp innan spackling och slipning.',
      'The wardrobe stays during the work. Cover it with cardboard and tape before filling and sanding.');
  v_text TEXT;
  v_row JSONB;
  v_data JSONB;
  v_id UUID;
  v_room UUID;
  v_wall RECORD;
  v_pair TEXT[];
  v_ids UUID[] := '{}';
  v_outlets INT := 0;
  i INT;
BEGIN
  SELECT id INTO v_plan_id FROM floor_map_plans
  WHERE project_id = p_project_id
  ORDER BY is_default DESC, created_at ASC
  LIMIT 1;
  IF v_plan_id IS NULL THEN RETURN; END IF;

  v_text := v_rows::text;
  v_text := replace(v_text, '__PLAN__', v_plan_id::text);
  v_text := replace(v_text, '__PROJECT__', p_project_id::text);

  -- Rooms by name; a room the copy lacks leaves the copy as it is (no half flat).
  FOREACH v_pair SLICE 1 IN ARRAY ARRAY[
    ARRAY['Kök', 'Kitchen'], ARRAY['Badrum', 'Bathroom'], ARRAY['Vardagsrum', 'Living room'],
    ARRAY['Sovrum', 'Bedroom'], ARRAY['Hall', 'Hallway']]
  LOOP
    SELECT id INTO v_room FROM rooms WHERE project_id = p_project_id AND lower(name) IN (lower(v_pair[1]), lower(v_pair[2])) ORDER BY created_at LIMIT 1;
    IF v_room IS NULL THEN RETURN; END IF;
    v_text := replace(v_text, format('__ROOM_%s__', v_pair[1]), v_room::text);
  END LOOP;

  -- Walls by where the seed drew them (the seed writes world units; a copy saved since writes millimetres).
  FOR v_wall IN
    SELECT DISTINCT m[1]::numeric AS x1, m[2]::numeric AS y1, m[3]::numeric AS x2, m[4]::numeric AS y2
    FROM regexp_matches(v_text, '__WALL_(-?[0-9.]+)_(-?[0-9.]+)_(-?[0-9.]+)_(-?[0-9.]+)__', 'g') AS m
  LOOP
    SELECT id INTO v_id FROM floor_map_shapes
    WHERE plan_id = v_plan_id AND shape_type = 'wall'
      AND (shape_data->'coordinates'->>'x1')::numeric = v_wall.x1 * CASE WHEN schema_version = 2 THEN 10 ELSE 1 END
      AND (shape_data->'coordinates'->>'y1')::numeric = v_wall.y1 * CASE WHEN schema_version = 2 THEN 10 ELSE 1 END
      AND (shape_data->'coordinates'->>'x2')::numeric = v_wall.x2 * CASE WHEN schema_version = 2 THEN 10 ELSE 1 END
      AND (shape_data->'coordinates'->>'y2')::numeric = v_wall.y2 * CASE WHEN schema_version = 2 THEN 10 ELSE 1 END
    LIMIT 1;
    IF v_id IS NULL THEN RETURN; END IF;
    v_text := replace(v_text, format('__WALL_%s_%s_%s_%s__', v_wall.x1, v_wall.y1, v_wall.x2, v_wall.y2), v_id::text);
  END LOOP;

  -- Everything resolved: only now does what an earlier run put here go, list lines with it.
  DELETE FROM room_items WHERE floor_map_shape_id IN (
    SELECT id FROM floor_map_shapes
    WHERE project_id = p_project_id AND shape_data->'metadata'->>'demoFixture' IN ('kitchen-bath', 'home'));
  DELETE FROM floor_map_shapes
  WHERE project_id = p_project_id AND shape_data->'metadata'->>'demoFixture' IN ('kitchen-bath', 'home');

  -- A fresh id per fixture shape, highest index first so __ID_1__ never eats __ID_10__.
  FOR i IN 0 .. jsonb_array_length(v_rows) - 1 LOOP
    v_ids := v_ids || gen_random_uuid();
  END LOOP;
  FOR i IN REVERSE jsonb_array_length(v_rows) - 1 .. 0 LOOP
    v_text := replace(v_text, format('__ID_%s__', i), v_ids[i + 1]::text);
  END LOOP;

  FOR v_row IN SELECT * FROM jsonb_array_elements(v_text::jsonb) LOOP
    v_data := v_row->'shape_data';
    IF v_is_en AND v_row->>'name_en' IS NOT NULL THEN v_data := jsonb_set(v_data, '{name}', v_row->'name_en'); END IF;
    IF v_is_en AND v_notes_en ? coalesce(v_data->>'notes', '') THEN
      v_data := jsonb_set(v_data, '{notes}', v_notes_en->(v_data->>'notes'));
    END IF;
    -- The tag also on shapes that had no metadata (the windows), so a rerun finds them.
    v_data := v_data || jsonb_build_object('metadata',
      coalesce(v_data->'metadata', '{}'::jsonb) || jsonb_build_object('demoFixture', coalesce(v_row->>'fixture', 'kitchen-bath')));

    INSERT INTO floor_map_shapes (id, project_id, plan_id, shape_type, color, stroke_color, shape_data, room_id, schema_version)
    VALUES (
      (v_row->>'id')::uuid, p_project_id, v_plan_id, v_row->>'shape_type',
      v_row->>'color', v_row->>'stroke_color', v_data,
      NULLIF(v_row->>'room_id', '')::uuid,
      (v_row->>'schema_version')::int);

    IF v_row->'item' IS NOT NULL AND jsonb_typeof(v_row->'item') = 'object' THEN
      IF v_row->'item'->>'subtype' = 'double_outlet' THEN v_outlets := v_outlets + 1; END IF;
      INSERT INTO room_items (project_id, room_id, category, subtype, title, representation_kind, floor_map_shape_id, install_status)
      VALUES (
        p_project_id, (v_row->>'room_id')::uuid, v_row->'item'->>'category', v_row->'item'->>'subtype',
        v_data->>'name', 'point', (v_row->>'id')::uuid,
        -- The first kitchen outlet is in: the wall view and the room's list show one tick.
        CASE WHEN v_row->'item'->>'subtype' = 'double_outlet' AND v_outlets = 1 THEN 'installed' ELSE 'planned' END);
    END IF;
  END LOOP;

  PERFORM seed_demo_dressing(p_project_id, p_language);
END;
$$;

-- 4. The public demo and every personal copy, each in its own language. The copies made before the drawing was
--    seeded (June to August) have no plan and no walls: the drawing step leaves them as they are, and they get the
--    colours, ceilings and conversation only. Rebuilding them is the owner's demo, not this migration's to delete.
SELECT seed_demo_floor_objects(p.id, l.lang), seed_demo_dressing(p.id, l.lang)
FROM projects p
CROSS JOIN LATERAL (SELECT CASE WHEN EXISTS (SELECT 1 FROM rooms r WHERE r.project_id = p.id AND r.name IN ('Kitchen', 'Bathroom'))
  THEN 'en' ELSE 'sv' END AS lang) l
WHERE p.project_type IN ('public_demo', 'demo_project');
