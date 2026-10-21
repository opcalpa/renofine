-- The demo's kitchen and bath get what goes in them (card demo-kitchen-bath-objects-2026-10-21).
--
-- On a phone the planner is for seeing what goes where (CLAUDE.md, Carl 2026-10-20), and 10 of 14
-- phone visits to the planner are the demo, whose kitchen and bath were empty. Now: a row of base
-- cabinets with dishwasher, sink, hob and fridge along the outer wall and three outlets above the
-- worktop (one ticked as installed, so the wall view's green tick has something to show); in the
-- bath a shower behind a shower wall (a partition: it stands in the room but does not split it),
-- floor drain, washbasin, WC and one outlet.
--
-- The rows are NOT hand-written: e2e/demo-fixture-draw.spec.ts drew them in the planner with the
-- palette's own placement, supabase/fixtures/demo-kitchen-bath.json holds what the editor made, and
-- scripts/demo-fixture-sql.mjs turned it into the literal below with the app's own shapeToRow and
-- isWorkCategory. To change the demo: redraw, regenerate, new migration.
--
-- Placeholders resolved per project: __PLAN__ (the default plan), __ROOM_<name>__ (the rooms-table
-- id by its Swedish name, or the English one in an English copy), __WALL_x1_y1_x2_y2__ (the wall
-- seed_demo_floor_plan drew there) and __ID_n__ (a fresh id per fixture shape, so references
-- between them, an outlet hosted on its cabinet or the shower on its wall, still hold).
--
-- Applied to the public demo and to every new copy (seed_demo_floor_plan now ends with it).
-- Personal copies that exist are left alone: their owners may have drawn in them.
--
-- Revert:
--   DELETE FROM room_items WHERE floor_map_shape_id IN (SELECT id FROM floor_map_shapes WHERE shape_data->'metadata'->>'demoFixture' = 'kitchen-bath');
--   DELETE FROM floor_map_shapes WHERE shape_data->'metadata'->>'demoFixture' = 'kitchen-bath';
--   DROP FUNCTION IF EXISTS seed_demo_floor_plan(uuid, text);
--   ALTER FUNCTION seed_demo_floor_plan_base(uuid, text) RENAME TO seed_demo_floor_plan;
--   DROP FUNCTION IF EXISTS seed_demo_floor_objects(uuid, text);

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
'[{"id":"__ID_0__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":30,"y":30},{"x":31,"y":31}]},"strokeColor":"#374151","strokeWidth":2,"name":"Underskåp","objectCategory":"kitchen","rotation":0,"zIndex":100,"wallRelative":{"wallId":"__WALL_-10_-10_630_-10__","distanceFromWallStart":100,"perpendicularOffset":100,"width":600,"depth":600,"height":870,"elevationBottom":0},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"base_cabinet","placementX":30,"placementY":30,"scale":1,"rotation":0,"elevationHeight":870,"elevationBottom":0,"depth":600},"points":{"points":[{"x":30,"y":30},{"x":31,"y":31}]}},"room_id":"__ROOM_Kök__","schema_version":1,"name_en":"Base Cabinet","item":{"category":"kitchen","subtype":"base_cabinet"}},{"id":"__ID_1__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":90,"y":30},{"x":91,"y":31}]},"strokeColor":"#374151","strokeWidth":2,"name":"Diskmaskin","objectCategory":"kitchen","rotation":0,"zIndex":101,"wallRelative":{"wallId":"__WALL_-10_-10_630_-10__","distanceFromWallStart":700,"perpendicularOffset":100,"width":600,"depth":600,"height":820,"elevationBottom":0},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"dishwasher","placementX":90,"placementY":30,"scale":1,"rotation":0,"elevationHeight":820,"elevationBottom":0,"depth":600},"points":{"points":[{"x":90,"y":30},{"x":91,"y":31}]}},"room_id":"__ROOM_Kök__","schema_version":1,"name_en":"Dishwasher","item":{"category":"kitchen","subtype":"dishwasher"}},{"id":"__ID_2__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":150,"y":25},{"x":151,"y":26}]},"strokeColor":"#374151","strokeWidth":2,"name":"Diskho","objectCategory":"kitchen","rotation":0,"zIndex":102,"wallRelative":{"wallId":"__WALL_-10_-10_630_-10__","distanceFromWallStart":1200,"perpendicularOffset":100,"width":800,"depth":500,"height":200,"elevationBottom":900},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"kitchen_sink","placementX":150,"placementY":25,"scale":1,"rotation":0,"elevationHeight":200,"elevationBottom":900,"depth":500},"points":{"points":[{"x":150,"y":25},{"x":151,"y":26}]}},"room_id":"__ROOM_Kök__","schema_version":1,"name_en":"Sink","item":{"category":"kitchen","subtype":"kitchen_sink"}},{"id":"__ID_3__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":210,"y":30},{"x":211,"y":31}]},"strokeColor":"#374151","strokeWidth":2,"name":"Underskåp","objectCategory":"kitchen","rotation":0,"zIndex":103,"wallRelative":{"wallId":"__WALL_-10_-10_630_-10__","distanceFromWallStart":1900,"perpendicularOffset":100,"width":600,"depth":600,"height":870,"elevationBottom":0},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"base_cabinet","placementX":210,"placementY":30,"scale":1,"rotation":0,"elevationHeight":870,"elevationBottom":0,"depth":600},"points":{"points":[{"x":210,"y":30},{"x":211,"y":31}]}},"room_id":"__ROOM_Kök__","schema_version":1,"name_en":"Base Cabinet","item":{"category":"kitchen","subtype":"base_cabinet"}},{"id":"__ID_4__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":270,"y":26},{"x":271,"y":27}]},"strokeColor":"#374151","strokeWidth":2,"name":"Häll","objectCategory":"kitchen","rotation":0,"zIndex":104,"wallRelative":{"wallId":"__WALL_-10_-10_630_-10__","distanceFromWallStart":2500,"perpendicularOffset":100,"width":600,"depth":520,"height":50,"elevationBottom":900},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"cooktop","placementX":270,"placementY":26,"scale":1,"rotation":0,"elevationHeight":50,"elevationBottom":900,"depth":520},"points":{"points":[{"x":270,"y":26},{"x":271,"y":27}]}},"room_id":"__ROOM_Kök__","schema_version":1,"name_en":"Cooktop","item":{"category":"kitchen","subtype":"cooktop"}},{"id":"__ID_5__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":330,"y":30},{"x":331,"y":31}]},"strokeColor":"#374151","strokeWidth":2,"name":"Underskåp","objectCategory":"kitchen","rotation":0,"zIndex":105,"wallRelative":{"wallId":"__WALL_-10_-10_630_-10__","distanceFromWallStart":3100,"perpendicularOffset":100,"width":600,"depth":600,"height":870,"elevationBottom":0},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"base_cabinet","placementX":330,"placementY":30,"scale":1,"rotation":0,"elevationHeight":870,"elevationBottom":0,"depth":600},"points":{"points":[{"x":330,"y":30},{"x":331,"y":31}]}},"room_id":"__ROOM_Kök__","schema_version":1,"name_en":"Base Cabinet","item":{"category":"kitchen","subtype":"base_cabinet"}},{"id":"__ID_6__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":390,"y":32.5},{"x":391,"y":33.5}]},"strokeColor":"#374151","strokeWidth":2,"name":"Kylskåp","objectCategory":"kitchen","rotation":0,"zIndex":106,"wallRelative":{"wallId":"__WALL_-10_-10_630_-10__","distanceFromWallStart":3700,"perpendicularOffset":100,"width":600,"depth":650,"height":1850,"elevationBottom":0},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"refrigerator","placementX":390,"placementY":32.5,"scale":1,"rotation":0,"elevationHeight":1850,"elevationBottom":0,"depth":650},"points":{"points":[{"x":390,"y":32.5},{"x":391,"y":33.5}]}},"room_id":"__ROOM_Kök__","schema_version":1,"name_en":"Refrigerator","item":{"category":"kitchen","subtype":"refrigerator"}},{"id":"__ID_7__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":52.5,"y":2.25},{"x":53.5,"y":3.25}]},"strokeColor":"#374151","strokeWidth":2,"name":"Dubbeluttag","objectCategory":"electrical","rotation":0,"zIndex":107,"wallRelative":{"wallId":"__WALL_-10_-10_630_-10__","distanceFromWallStart":550,"perpendicularOffset":100,"width":150,"depth":45,"height":80,"elevationBottom":200},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"double_outlet","placementX":52.5,"placementY":2.25,"scale":1,"rotation":0,"elevationHeight":80,"elevationBottom":200,"depth":45,"host":{"id":"__ID_0__","kind":"object","alongMM":225,"acrossMM":-277.5,"aboveMM":200,"turn":0}},"points":{"points":[{"x":52.5,"y":2.25},{"x":53.5,"y":3.25}]}},"room_id":"__ROOM_Kök__","schema_version":1,"name_en":"Double Outlet","item":{"category":"electrical","subtype":"double_outlet"}},{"id":"__ID_8__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":172.5,"y":2.25},{"x":173.5,"y":3.25}]},"strokeColor":"#374151","strokeWidth":2,"name":"Dubbeluttag","objectCategory":"electrical","rotation":0,"zIndex":108,"wallRelative":{"wallId":"__WALL_-10_-10_630_-10__","distanceFromWallStart":1750,"perpendicularOffset":100,"width":150,"depth":45,"height":80,"elevationBottom":200},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"double_outlet","placementX":172.5,"placementY":2.25,"scale":1,"rotation":0,"elevationHeight":80,"elevationBottom":200,"depth":45},"points":{"points":[{"x":172.5,"y":2.25},{"x":173.5,"y":3.25}]}},"room_id":"__ROOM_Kök__","schema_version":1,"name_en":"Double Outlet","item":{"category":"electrical","subtype":"double_outlet"}},{"id":"__ID_9__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":292.5,"y":2.25},{"x":293.5,"y":3.25}]},"strokeColor":"#374151","strokeWidth":2,"name":"Dubbeluttag","objectCategory":"electrical","rotation":0,"zIndex":109,"wallRelative":{"wallId":"__WALL_-10_-10_630_-10__","distanceFromWallStart":2950,"perpendicularOffset":100,"width":150,"depth":45,"height":80,"elevationBottom":200},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"double_outlet","placementX":292.5,"placementY":2.25,"scale":1,"rotation":0,"elevationHeight":80,"elevationBottom":200,"depth":45},"points":{"points":[{"x":292.5,"y":2.25},{"x":293.5,"y":3.25}]}},"room_id":"__ROOM_Kök__","schema_version":1,"name_en":"Double Outlet","item":{"category":"electrical","subtype":"double_outlet"}},{"id":"__ID_10__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"wall","color":null,"stroke_color":"#374151","shape_data":{"coordinates":{"x1":530,"y1":-10,"x2":530,"y2":90},"thicknessMM":80,"heightMM":2400,"strokeColor":"#374151","metadata":{"lengthMM":1000,"wallKind":"partition"},"points":{"x1":530,"y1":-10,"x2":530,"y2":90}},"room_id":null,"schema_version":1,"name_en":null,"item":null},{"id":"__ID_11__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":579,"y":45},{"x":580,"y":46}]},"strokeColor":"#374151","strokeWidth":2,"name":"Dusch","objectCategory":"plumbing","rotation":270,"zIndex":110,"wallRelative":{"wallId":"__ID_10__","distanceFromWallStart":100,"perpendicularOffset":-940,"width":900,"depth":900,"height":2000,"elevationBottom":0},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"plumbing_shower","placementX":579,"placementY":45,"scale":1,"rotation":270,"elevationHeight":2000,"elevationBottom":0,"depth":900},"points":{"points":[{"x":579,"y":45},{"x":580,"y":46}]}},"room_id":"__ROOM_Badrum__","schema_version":1,"name_en":"Shower","item":{"category":"plumbing","subtype":"plumbing_shower"}},{"id":"__ID_12__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":575,"y":45},{"x":576,"y":46}]},"strokeColor":"#374151","strokeWidth":2,"name":"Golvbrunn","objectCategory":"plumbing","rotation":0,"zIndex":111,"metadata":{"isUnifiedObject":true,"unifiedObjectId":"plumbing_floor_drain","placementX":575,"placementY":45,"scale":1,"rotation":0,"elevationHeight":50,"elevationBottom":0,"depth":150},"points":{"points":[{"x":575,"y":45},{"x":576,"y":46}]}},"room_id":"__ROOM_Badrum__","schema_version":1,"name_en":"Floor drain","item":{"category":"plumbing","subtype":"plumbing_floor_drain"}},{"id":"__ID_13__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":450,"y":22.5},{"x":451,"y":23.5}]},"strokeColor":"#374151","strokeWidth":2,"name":"Handfat","objectCategory":"plumbing","rotation":0,"zIndex":112,"wallRelative":{"wallId":"__WALL_-10_-10_630_-10__","distanceFromWallStart":4300,"perpendicularOffset":100,"width":600,"depth":450,"height":200,"elevationBottom":850},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"plumbing_sink","placementX":450,"placementY":22.5,"scale":1,"rotation":0,"elevationHeight":200,"elevationBottom":850,"depth":450},"points":{"points":[{"x":450,"y":22.5},{"x":451,"y":23.5}]}},"room_id":"__ROOM_Badrum__","schema_version":1,"name_en":"Washbasin","item":{"category":"plumbing","subtype":"plumbing_sink"}},{"id":"__ID_14__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":587.5,"y":145},{"x":588.5,"y":146}]},"strokeColor":"#374151","strokeWidth":2,"name":"Toalett","objectCategory":"plumbing","rotation":90,"zIndex":113,"wallRelative":{"wallId":"__WALL_630_-10_630_240__","distanceFromWallStart":1365,"perpendicularOffset":100,"width":370,"depth":650,"height":800,"elevationBottom":0},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"plumbing_toilet","placementX":587.5,"placementY":145,"scale":1,"rotation":90,"elevationHeight":800,"elevationBottom":0,"depth":650},"points":{"points":[{"x":587.5,"y":145},{"x":588.5,"y":146}]}},"room_id":"__ROOM_Badrum__","schema_version":1,"name_en":"Toilet","item":{"category":"plumbing","subtype":"plumbing_toilet"}},{"id":"__ID_15__","project_id":"__PROJECT__","plan_id":"__PLAN__","shape_type":"freehand","color":"transparent","stroke_color":"#374151","shape_data":{"coordinates":{"points":[{"x":510,"y":2.25},{"x":511,"y":3.25}]},"strokeColor":"#374151","strokeWidth":2,"name":"Dubbeluttag","objectCategory":"electrical","rotation":0,"zIndex":114,"wallRelative":{"wallId":"__WALL_-10_-10_630_-10__","distanceFromWallStart":5125,"perpendicularOffset":100,"width":150,"depth":45,"height":80,"elevationBottom":200},"metadata":{"isUnifiedObject":true,"unifiedObjectId":"double_outlet","placementX":510,"placementY":2.25,"scale":1,"rotation":0,"elevationHeight":80,"elevationBottom":200,"depth":45},"points":{"points":[{"x":510,"y":2.25},{"x":511,"y":3.25}]}},"room_id":"__ROOM_Badrum__","schema_version":1,"name_en":"Double Outlet","item":{"category":"electrical","subtype":"double_outlet"}}]'::jsonb;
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

-- Every new copy gets the fixture: the floor plan seed ends with it. The existing seed is kept
-- whole under a new name rather than copied here.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'seed_demo_floor_plan_base') THEN
    ALTER FUNCTION seed_demo_floor_plan(uuid, text) RENAME TO seed_demo_floor_plan_base;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION seed_demo_floor_plan(p_project_id UUID, p_language TEXT DEFAULT 'sv')
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM seed_demo_floor_plan_base(p_project_id, p_language);
  PERFORM seed_demo_floor_objects(p_project_id, p_language);
END;
$$;

SELECT seed_demo_floor_objects('00000000-0000-0000-0000-000000000001', 'sv');
