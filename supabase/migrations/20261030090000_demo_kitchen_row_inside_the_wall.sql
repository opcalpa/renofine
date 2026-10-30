-- The demo kitchen as a kitchen designer would draw it (card demo-kitchen-fixture-gaps-2026-10-21,
-- nivå 1 punkt 4 in docs/prioritering-produktionskansla-2026-10-30.md).
--
-- The blind review of 21 Oct found the seeded row 4 200 mm long in a 4 000 mm kitchen: the fridge stood
-- 200 mm past the wall's end, a third into the kitchen/bath wall, its door swinging into the bath; and
-- the sink and the hob stood on the floor with no base cabinet under them, so the row read as three
-- pieces with open ends. Redrawn with e2e/demo-fixture-draw.spec.ts (the planner's own placement): the
-- fridge at the outer corner, six 600 modules (fridge, base, base under the sink, dishwasher, base,
-- base under the hob), the last 400 free by the bath wall; three outlets above the worktop, none
-- behind the hob. The bath is drawn as before. Rows regenerated with scripts/demo-fixture-sql.mjs,
-- which writes schema_version 2 (millimetres), as every save has since 21 Oct.
--
-- Two parts:
--   1. Future seeding: seed_demo_floor_objects gets the new rows (same body as 20261028020000).
--   2. The public demo is reseeded: the function is idempotent (it deletes its own fixture rows and
--      their list lines first). Personal copies are left alone: their owners may have drawn in them.
--
-- Revert: re-run the function body of 20261028020000_demo_outlets_above_worktop.sql, then
--   SELECT seed_demo_floor_objects('00000000-0000-0000-0000-000000000001', 'sv');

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
'[{"id":"__ID_0__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":300,"y":325},{"x":310,"y":335}]},"strokeColor":"#374151","strokeWidth":2,"name":"Kylskåp","objectCategory":"kitchen","rotation":0,"zIndex":100,"wallRelative":{"wallId":"__WALL_-10_-10_630_-10__","distanceFromWallStart":100,"perpendicularOffset":100,"width":600,"depth":650,"height":1850,"elevationBottom":0},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"refrigerator","placementX":300,"placementY":325,"scale":1,"rotation":0,"elevationHeight":1850,"elevationBottom":0,"depth":650},"points":{"points":[{"x":300,"y":325},{"x":310,"y":335}]}},"room_id":"__ROOM_Kök__","schema_version":2,"name_en":"Refrigerator","item":{"category":"kitchen","subtype":"refrigerator"}},{"id":"__ID_1__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":900,"y":300},{"x":910,"y":310}]},"strokeColor":"#374151","strokeWidth":2,"name":"Underskåp","objectCategory":"kitchen","rotation":0,"zIndex":101,"wallRelative":{"wallId":"__WALL_-10_-10_630_-10__","distanceFromWallStart":700,"perpendicularOffset":100,"width":600,"depth":600,"height":870,"elevationBottom":0},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"base_cabinet","placementX":900,"placementY":300,"scale":1,"rotation":0,"elevationHeight":870,"elevationBottom":0,"depth":600,"plinthMM":150},"points":{"points":[{"x":900,"y":300},{"x":910,"y":310}]}},"room_id":"__ROOM_Kök__","schema_version":2,"name_en":"Base Cabinet","item":{"category":"kitchen","subtype":"base_cabinet"}},{"id":"__ID_2__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":1500,"y":300},{"x":1510,"y":310}]},"strokeColor":"#374151","strokeWidth":2,"name":"Underskåp","objectCategory":"kitchen","rotation":0,"zIndex":102,"wallRelative":{"wallId":"__WALL_-10_-10_630_-10__","distanceFromWallStart":1300,"perpendicularOffset":100,"width":600,"depth":600,"height":870,"elevationBottom":0},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"base_cabinet","placementX":1500,"placementY":300,"scale":1,"rotation":0,"elevationHeight":870,"elevationBottom":0,"depth":600,"plinthMM":150},"points":{"points":[{"x":1500,"y":300},{"x":1510,"y":310}]}},"room_id":"__ROOM_Kök__","schema_version":2,"name_en":"Base Cabinet","item":{"category":"kitchen","subtype":"base_cabinet"}},{"id":"__ID_3__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":2100,"y":300},{"x":2110,"y":310}]},"strokeColor":"#374151","strokeWidth":2,"name":"Diskmaskin","objectCategory":"kitchen","rotation":0,"zIndex":103,"wallRelative":{"wallId":"__WALL_-10_-10_630_-10__","distanceFromWallStart":1900,"perpendicularOffset":100,"width":600,"depth":600,"height":820,"elevationBottom":0},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"dishwasher","placementX":2100,"placementY":300,"scale":1,"rotation":0,"elevationHeight":820,"elevationBottom":0,"depth":600,"plinthMM":150},"points":{"points":[{"x":2100,"y":300},{"x":2110,"y":310}]}},"room_id":"__ROOM_Kök__","schema_version":2,"name_en":"Dishwasher","item":{"category":"kitchen","subtype":"dishwasher"}},{"id":"__ID_4__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":2700,"y":300},{"x":2710,"y":310}]},"strokeColor":"#374151","strokeWidth":2,"name":"Underskåp","objectCategory":"kitchen","rotation":0,"zIndex":104,"wallRelative":{"wallId":"__WALL_-10_-10_630_-10__","distanceFromWallStart":2500,"perpendicularOffset":100,"width":600,"depth":600,"height":870,"elevationBottom":0},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"base_cabinet","placementX":2700,"placementY":300,"scale":1,"rotation":0,"elevationHeight":870,"elevationBottom":0,"depth":600,"plinthMM":150},"points":{"points":[{"x":2700,"y":300},{"x":2710,"y":310}]}},"room_id":"__ROOM_Kök__","schema_version":2,"name_en":"Base Cabinet","item":{"category":"kitchen","subtype":"base_cabinet"}},{"id":"__ID_5__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":3300,"y":300},{"x":3310,"y":310}]},"strokeColor":"#374151","strokeWidth":2,"name":"Underskåp","objectCategory":"kitchen","rotation":0,"zIndex":105,"wallRelative":{"wallId":"__WALL_-10_-10_630_-10__","distanceFromWallStart":3100,"perpendicularOffset":100,"width":600,"depth":600,"height":870,"elevationBottom":0},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"base_cabinet","placementX":3300,"placementY":300,"scale":1,"rotation":0,"elevationHeight":870,"elevationBottom":0,"depth":600,"plinthMM":150},"points":{"points":[{"x":3300,"y":300},{"x":3310,"y":310}]}},"room_id":"__ROOM_Kök__","schema_version":2,"name_en":"Base Cabinet","item":{"category":"kitchen","subtype":"base_cabinet"}},{"id":"__ID_6__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":1500,"y":250},{"x":1510,"y":260}]},"strokeColor":"#374151","strokeWidth":2,"name":"Diskho","objectCategory":"kitchen","rotation":0,"zIndex":106,"wallRelative":{"wallId":"__WALL_-10_-10_630_-10__","distanceFromWallStart":1200,"perpendicularOffset":100,"width":800,"depth":500,"height":200,"elevationBottom":900},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"kitchen_sink","placementX":1500,"placementY":250,"scale":1,"rotation":0,"elevationHeight":200,"elevationBottom":900,"depth":500},"points":{"points":[{"x":1500,"y":250},{"x":1510,"y":260}]}},"room_id":"__ROOM_Kök__","schema_version":2,"name_en":"Sink","item":{"category":"kitchen","subtype":"kitchen_sink"}},{"id":"__ID_7__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":3300,"y":260},{"x":3310,"y":270}]},"strokeColor":"#374151","strokeWidth":2,"name":"Häll","objectCategory":"kitchen","rotation":0,"zIndex":107,"wallRelative":{"wallId":"__WALL_-10_-10_630_-10__","distanceFromWallStart":3100,"perpendicularOffset":100,"width":600,"depth":520,"height":50,"elevationBottom":900},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"cooktop","placementX":3300,"placementY":260,"scale":1,"rotation":0,"elevationHeight":50,"elevationBottom":900,"depth":520,"host":{"id":"__ID_5__","kind":"object","alongMM":0,"acrossMM":-40,"aboveMM":900,"turn":0}},"points":{"points":[{"x":3300,"y":260},{"x":3310,"y":270}]}},"room_id":"__ROOM_Kök__","schema_version":2,"name_en":"Cooktop","item":{"category":"kitchen","subtype":"cooktop"}},{"id":"__ID_8__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":1125,"y":22.5},{"x":1135,"y":32.5}]},"strokeColor":"#374151","strokeWidth":2,"name":"Dubbeluttag","objectCategory":"electrical","rotation":0,"zIndex":108,"wallRelative":{"wallId":"__WALL_-10_-10_630_-10__","distanceFromWallStart":1150,"perpendicularOffset":100,"width":150,"depth":45,"height":80,"elevationBottom":1100},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"double_outlet","placementX":1125,"placementY":22.5,"scale":1,"rotation":0,"elevationHeight":80,"elevationBottom":1100,"depth":45},"points":{"points":[{"x":1125,"y":22.5},{"x":1135,"y":32.5}]}},"room_id":"__ROOM_Kök__","schema_version":2,"name_en":"Double Outlet","item":{"category":"electrical","subtype":"double_outlet"}},{"id":"__ID_9__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":2325,"y":22.5},{"x":2335,"y":32.5}]},"strokeColor":"#374151","strokeWidth":2,"name":"Dubbeluttag","objectCategory":"electrical","rotation":0,"zIndex":109,"wallRelative":{"wallId":"__WALL_-10_-10_630_-10__","distanceFromWallStart":2350,"perpendicularOffset":100,"width":150,"depth":45,"height":80,"elevationBottom":1100},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"double_outlet","placementX":2325,"placementY":22.5,"scale":1,"rotation":0,"elevationHeight":80,"elevationBottom":1100,"depth":45},"points":{"points":[{"x":2325,"y":22.5},{"x":2335,"y":32.5}]}},"room_id":"__ROOM_Kök__","schema_version":2,"name_en":"Double Outlet","item":{"category":"electrical","subtype":"double_outlet"}},{"id":"__ID_10__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":2925,"y":22.5},{"x":2935,"y":32.5}]},"strokeColor":"#374151","strokeWidth":2,"name":"Dubbeluttag","objectCategory":"electrical","rotation":0,"zIndex":110,"wallRelative":{"wallId":"__WALL_-10_-10_630_-10__","distanceFromWallStart":2950,"perpendicularOffset":100,"width":150,"depth":45,"height":80,"elevationBottom":1100},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"double_outlet","placementX":2925,"placementY":22.5,"scale":1,"rotation":0,"elevationHeight":80,"elevationBottom":1100,"depth":45},"points":{"points":[{"x":2925,"y":22.5},{"x":2935,"y":32.5}]}},"room_id":"__ROOM_Kök__","schema_version":2,"name_en":"Double Outlet","item":{"category":"electrical","subtype":"double_outlet"}},{"id":"__ID_11__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"wall","color":null,"stroke_color":"#374151","shape_data":{"coordinates":{"x1":5300,"y1":-100,"x2":5300,"y2":900},"thicknessMM":80,"heightMM":2400,"strokeColor":"#374151","metadata":{"lengthMM":1000,"wallKind":"partition"},"points":{"x1":5300,"y1":-100,"x2":5300,"y2":900}},"room_id":null,"schema_version":2,"name_en":null,"item":null},{"id":"__ID_12__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":5790,"y":450},{"x":5800,"y":460}]},"strokeColor":"#374151","strokeWidth":2,"name":"Dusch","objectCategory":"plumbing","rotation":270,"zIndex":111,"wallRelative":{"wallId":"__ID_11__","distanceFromWallStart":100,"perpendicularOffset":-940,"width":900,"depth":900,"height":2000,"elevationBottom":0},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"plumbing_shower","placementX":5790,"placementY":450,"scale":1,"rotation":270,"elevationHeight":2000,"elevationBottom":0,"depth":900},"points":{"points":[{"x":5790,"y":450},{"x":5800,"y":460}]}},"room_id":"__ROOM_Badrum__","schema_version":2,"name_en":"Shower","item":{"category":"plumbing","subtype":"plumbing_shower"}},{"id":"__ID_13__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":5750,"y":450},{"x":5760,"y":460}]},"strokeColor":"#374151","strokeWidth":2,"name":"Golvbrunn","objectCategory":"plumbing","rotation":0,"zIndex":112,"metadata":{"isUnifiedObject":true,"unifiedObjectId":"plumbing_floor_drain","placementX":5750,"placementY":450,"scale":1,"rotation":0,"elevationHeight":50,"elevationBottom":0,"depth":150},"points":{"points":[{"x":5750,"y":450},{"x":5760,"y":460}]}},"room_id":"__ROOM_Badrum__","schema_version":2,"name_en":"Floor drain","item":{"category":"plumbing","subtype":"plumbing_floor_drain"}},{"id":"__ID_14__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":4700,"y":225},{"x":4710,"y":235}]},"strokeColor":"#374151","strokeWidth":2,"name":"Handfat","objectCategory":"plumbing","rotation":0,"zIndex":113,"wallRelative":{"wallId":"__WALL_-10_-10_630_-10__","distanceFromWallStart":4500,"perpendicularOffset":100,"width":600,"depth":450,"height":200,"elevationBottom":850},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"plumbing_sink","placementX":4700,"placementY":225,"scale":1,"rotation":0,"elevationHeight":200,"elevationBottom":850,"depth":450},"points":{"points":[{"x":4700,"y":225},{"x":4710,"y":235}]}},"room_id":"__ROOM_Badrum__","schema_version":2,"name_en":"Washbasin","item":{"category":"plumbing","subtype":"plumbing_sink"}},{"id":"__ID_15__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":5875,"y":1450},{"x":5885,"y":1460}]},"strokeColor":"#374151","strokeWidth":2,"name":"Toalett","objectCategory":"plumbing","rotation":90,"zIndex":114,"wallRelative":{"wallId":"__WALL_630_-10_630_240__","distanceFromWallStart":1365,"perpendicularOffset":100,"width":370,"depth":650,"height":800,"elevationBottom":0},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"plumbing_toilet","placementX":5875,"placementY":1450,"scale":1,"rotation":90,"elevationHeight":800,"elevationBottom":0,"depth":650},"points":{"points":[{"x":5875,"y":1450},{"x":5885,"y":1460}]}},"room_id":"__ROOM_Badrum__","schema_version":2,"name_en":"Toilet","item":{"category":"plumbing","subtype":"plumbing_toilet"}},{"id":"__ID_16__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":5100,"y":22.5},{"x":5110,"y":32.5}]},"strokeColor":"#374151","strokeWidth":2,"name":"Dubbeluttag","objectCategory":"electrical","rotation":0,"zIndex":115,"wallRelative":{"wallId":"__WALL_-10_-10_630_-10__","distanceFromWallStart":5125,"perpendicularOffset":100,"width":150,"depth":45,"height":80,"elevationBottom":1100},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"double_outlet","placementX":5100,"placementY":22.5,"scale":1,"rotation":0,"elevationHeight":80,"elevationBottom":1100,"depth":45},"points":{"points":[{"x":5100,"y":22.5},{"x":5110,"y":32.5}]}},"room_id":"__ROOM_Badrum__","schema_version":2,"name_en":"Double Outlet","item":{"category":"electrical","subtype":"double_outlet"}}]'::jsonb;
  v_text TEXT;
  v_row JSONB;
  v_id UUID;
  v_room UUID;
  v_wall RECORD;
  v_ids UUID[] := '{}';
  v_outlets INT := 0;
  i INT;
BEGIN
  SELECT id INTO v_plan_id FROM floor_map_plans
  WHERE project_id = p_project_id
  ORDER BY is_default DESC, created_at ASC
  LIMIT 1;
  IF v_plan_id IS NULL THEN RETURN; END IF;

  -- Idempotent: what an earlier run put here goes first, list lines with it.
  DELETE FROM room_items WHERE floor_map_shape_id IN (
    SELECT id FROM floor_map_shapes
    WHERE project_id = p_project_id AND shape_data->'metadata'->>'demoFixture' = 'kitchen-bath');
  DELETE FROM floor_map_shapes
  WHERE project_id = p_project_id AND shape_data->'metadata'->>'demoFixture' = 'kitchen-bath';

  v_text := v_rows::text;
  v_text := replace(v_text, '__PLAN__', v_plan_id::text);
  v_text := replace(v_text, '__PROJECT__', p_project_id::text);

  -- Rooms by name; a room the copy lacks leaves the demo without the fixture (no half kitchen).
  SELECT id INTO v_room FROM rooms WHERE project_id = p_project_id AND name IN ('Kök', 'Kitchen') ORDER BY created_at LIMIT 1;
  IF v_room IS NULL THEN RETURN; END IF;
  v_text := replace(v_text, '__ROOM_Kök__', v_room::text);
  SELECT id INTO v_room FROM rooms WHERE project_id = p_project_id AND name IN ('Badrum', 'Bathroom') ORDER BY created_at LIMIT 1;
  IF v_room IS NULL THEN RETURN; END IF;
  v_text := replace(v_text, '__ROOM_Badrum__', v_room::text);

  -- Walls by where the seed drew them.
  FOR v_wall IN
    SELECT DISTINCT m[1]::numeric AS x1, m[2]::numeric AS y1, m[3]::numeric AS x2, m[4]::numeric AS y2
    FROM regexp_matches(v_text, '__WALL_(-?[0-9.]+)_(-?[0-9.]+)_(-?[0-9.]+)_(-?[0-9.]+)__', 'g') AS m
  LOOP
    SELECT id INTO v_id FROM floor_map_shapes
    WHERE plan_id = v_plan_id AND shape_type = 'wall'
      AND (shape_data->'coordinates'->>'x1')::numeric = v_wall.x1 AND (shape_data->'coordinates'->>'y1')::numeric = v_wall.y1
      AND (shape_data->'coordinates'->>'x2')::numeric = v_wall.x2 AND (shape_data->'coordinates'->>'y2')::numeric = v_wall.y2
    LIMIT 1;
    IF v_id IS NULL THEN RETURN; END IF;
    v_text := replace(v_text, format('__WALL_%s_%s_%s_%s__', v_wall.x1, v_wall.y1, v_wall.x2, v_wall.y2), v_id::text);
  END LOOP;

  -- A fresh id per fixture shape, highest index first so __ID_1__ never eats __ID_10__.
  FOR i IN 0 .. jsonb_array_length(v_rows) - 1 LOOP
    v_ids := v_ids || gen_random_uuid();
  END LOOP;
  FOR i IN REVERSE jsonb_array_length(v_rows) - 1 .. 0 LOOP
    v_text := replace(v_text, format('__ID_%s__', i), v_ids[i + 1]::text);
  END LOOP;

  FOR v_row IN SELECT * FROM jsonb_array_elements(v_text::jsonb) LOOP
    INSERT INTO floor_map_shapes (id, project_id, plan_id, shape_type, color, stroke_color, shape_data, room_id, schema_version)
    VALUES (
      (v_row->>'id')::uuid, p_project_id, v_plan_id, v_row->>'shape_type',
      v_row->>'color', v_row->>'stroke_color',
      jsonb_set(
        CASE WHEN v_is_en AND v_row->>'name_en' IS NOT NULL
          THEN jsonb_set(v_row->'shape_data', '{name}', v_row->'name_en')
          ELSE v_row->'shape_data' END,
        '{metadata,demoFixture}', '"kitchen-bath"'),
      NULLIF(v_row->>'room_id', '')::uuid,
      (v_row->>'schema_version')::int);

    IF v_row->'item' IS NOT NULL AND jsonb_typeof(v_row->'item') = 'object' THEN
      IF v_row->'item'->>'subtype' = 'double_outlet' THEN v_outlets := v_outlets + 1; END IF;
      INSERT INTO room_items (project_id, room_id, category, subtype, title, representation_kind, floor_map_shape_id, install_status)
      VALUES (
        p_project_id, (v_row->>'room_id')::uuid, v_row->'item'->>'category', v_row->'item'->>'subtype',
        CASE WHEN v_is_en AND v_row->>'name_en' IS NOT NULL THEN v_row->>'name_en' ELSE v_row->'shape_data'->>'name' END,
        'point', (v_row->>'id')::uuid,
        -- The first kitchen outlet is in: the wall view and the room's list show one tick.
        CASE WHEN v_row->'item'->>'subtype' = 'double_outlet' AND v_outlets = 1 THEN 'installed' ELSE 'planned' END);
    END IF;
  END LOOP;
END;
$$;

SELECT seed_demo_floor_objects('00000000-0000-0000-0000-000000000001', 'sv');
