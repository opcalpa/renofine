-- Demots ekonomi efter besluten 27 okt (docs/beslut-fable-2026-10-27.md § 5 och § 13).
--
-- 1. seed_demo_content skrev total_after_rot = pris − ROT (112 880 / 56 440) utan vat_total, så varje ny
--    demokopia visade fel belopp att betala. Nu pris + moms (25 %) − ROT och vat_total sparas:
--    offerten 134 000 + 33 500 − 21 120 = 146 380, delfakturan 67 000 + 16 750 − 10 560 = 73 190
--    (samma regel som 20261023090000_after_rot_includes_vat och recalculateQuoteTotals).
-- 2. Seeden skrev kostnadsbasen (labor_cost_percent, subcontractor_cost) på tasks, kolumner som togs bort
--    20260825130000. Funktionen föll alltså på varje ny demo. Kostnadsbasen skrivs nu till task_costs.
-- 3. Hemägarens "Att godkänna" behöver något att visa: en ÄTA som väntar på kundens godkännande,
--    "Flytta eluttag i köket", fast pris 3 840 kr ex moms (4 800 kr inkl. moms). Läggs i seeden och, en gång,
--    i det publika demot. Delfakturan i det publika demot hålls skickad och obetald så Att betala visar den.
--
-- Idempotent: CREATE OR REPLACE; ÄTA:n läggs bara till om den saknas; fakturans UPDATE sätter samma värden igen.
--
-- Revert:
--   DELETE FROM public.tasks
--    WHERE project_id = '00000000-0000-0000-0000-000000000001' AND is_ata AND title = 'Flytta eluttag i köket';
--   -- Funktionen: kör om CREATE OR REPLACE FUNCTION seed_demo_content från
--   -- 20260821090000_demo_floor_plan_walls_doors.sql (obs: den kroppen faller på de borttagna kolumnerna).

CREATE OR REPLACE FUNCTION seed_demo_content(p_project_id UUID, p_owner_id UUID, p_language TEXT DEFAULT 'sv')
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_room_ids UUID[] := ARRAY[]::UUID[];
  v_task_ids UUID[] := ARRAY[]::UUID[];
  v_room_id UUID;
  v_task_id UUID;
  v_today DATE := CURRENT_DATE;
  v_is_en BOOLEAN := (p_language = 'en');
  v_po_paint UUID;
  v_po_wallpaper UUID;
  v_po_tiles UUID;
  v_quote_id UUID;
BEGIN
  UPDATE projects
  SET cover_image_url = 'https://images.pexels.com/photos/12291712/pexels-photo-12291712.jpeg?auto=compress&cs=tinysrgb&w=1600'
  WHERE id = p_project_id;

  -- Rooms
  v_room_id := gen_random_uuid(); v_room_ids := array_append(v_room_ids, v_room_id);
  INSERT INTO rooms (id, project_id, name, description, status, ceiling_height_mm, color)
  VALUES (v_room_id, p_project_id, CASE WHEN v_is_en THEN 'Living Room' ELSE 'Vardagsrum' END,
    CASE WHEN v_is_en THEN 'Large living room with parquet flooring' ELSE 'Stort vardagsrum med parkettgolv' END,
    'to_be_renovated', 2600, '#60A5FA');
  INSERT INTO floor_map_shapes (id, project_id, room_id, shape_type, shape_data)
  VALUES (gen_random_uuid(), p_project_id, v_room_id, 'room',
    jsonb_build_object('points','[{"x":0,"y":3500},{"x":5000,"y":3500},{"x":5000,"y":7500},{"x":0,"y":7500}]'::jsonb,
      'coordinates','[{"x":0,"y":3500},{"x":5000,"y":3500},{"x":5000,"y":7500},{"x":0,"y":7500}]'::jsonb,
      'fillColor','#60A5FA','strokeColor','#60A5FA','name',CASE WHEN v_is_en THEN 'Living Room' ELSE 'Vardagsrum' END));

  v_room_id := gen_random_uuid(); v_room_ids := array_append(v_room_ids, v_room_id);
  INSERT INTO rooms (id, project_id, name, description, status, ceiling_height_mm, color)
  VALUES (v_room_id, p_project_id, CASE WHEN v_is_en THEN 'Bedroom' ELSE 'Sovrum' END,
    CASE WHEN v_is_en THEN 'Bedroom with patterned feature wall' ELSE 'Sovrum med mönstrad fondvägg' END,
    'to_be_renovated', 2600, '#A78BFA');
  INSERT INTO floor_map_shapes (id, project_id, room_id, shape_type, shape_data)
  VALUES (gen_random_uuid(), p_project_id, v_room_id, 'room',
    jsonb_build_object('points','[{"x":5200,"y":2500},{"x":8200,"y":2500},{"x":8200,"y":6500},{"x":5200,"y":6500}]'::jsonb,
      'coordinates','[{"x":5200,"y":2500},{"x":8200,"y":2500},{"x":8200,"y":6500},{"x":5200,"y":6500}]'::jsonb,
      'fillColor','#A78BFA','strokeColor','#A78BFA','name',CASE WHEN v_is_en THEN 'Bedroom' ELSE 'Sovrum' END));

  v_room_id := gen_random_uuid(); v_room_ids := array_append(v_room_ids, v_room_id);
  INSERT INTO rooms (id, project_id, name, description, status, ceiling_height_mm, color)
  VALUES (v_room_id, p_project_id, CASE WHEN v_is_en THEN 'Kitchen' ELSE 'Kök' END,
    CASE WHEN v_is_en THEN 'Kitchen with new countertop and backsplash' ELSE 'Kök med ny bänkskiva och stänkskydd' END,
    'to_be_renovated', 2600, '#34D399');
  INSERT INTO floor_map_shapes (id, project_id, room_id, shape_type, shape_data)
  VALUES (gen_random_uuid(), p_project_id, v_room_id, 'room',
    jsonb_build_object('points','[{"x":0,"y":0},{"x":4000,"y":0},{"x":4000,"y":2000},{"x":0,"y":2000}]'::jsonb,
      'coordinates','[{"x":0,"y":0},{"x":4000,"y":0},{"x":4000,"y":2000},{"x":0,"y":2000}]'::jsonb,
      'fillColor','#34D399','strokeColor','#34D399','name',CASE WHEN v_is_en THEN 'Kitchen' ELSE 'Kök' END));

  v_room_id := gen_random_uuid(); v_room_ids := array_append(v_room_ids, v_room_id);
  INSERT INTO rooms (id, project_id, name, description, status, ceiling_height_mm, color)
  VALUES (v_room_id, p_project_id, CASE WHEN v_is_en THEN 'Bathroom' ELSE 'Badrum' END,
    CASE WHEN v_is_en THEN 'Bathroom retiled with new waterproofing' ELSE 'Badrum med nytt kakel och tätskikt' END,
    'to_be_renovated', 2600, '#38BDF8');
  INSERT INTO floor_map_shapes (id, project_id, room_id, shape_type, shape_data)
  VALUES (gen_random_uuid(), p_project_id, v_room_id, 'room',
    jsonb_build_object('points','[{"x":4200,"y":0},{"x":6200,"y":0},{"x":6200,"y":2000},{"x":4200,"y":2000}]'::jsonb,
      'coordinates','[{"x":4200,"y":0},{"x":6200,"y":0},{"x":6200,"y":2000},{"x":4200,"y":2000}]'::jsonb,
      'fillColor','#38BDF8','strokeColor','#38BDF8','name',CASE WHEN v_is_en THEN 'Bathroom' ELSE 'Badrum' END));

  v_room_id := gen_random_uuid(); v_room_ids := array_append(v_room_ids, v_room_id);
  INSERT INTO rooms (id, project_id, name, description, status, ceiling_height_mm, color)
  VALUES (v_room_id, p_project_id, CASE WHEN v_is_en THEN 'Hallway' ELSE 'Hall' END,
    CASE WHEN v_is_en THEN 'Entry hallway' ELSE 'Entréhall' END,
    'to_be_renovated', 2600, '#FBBF24');
  INSERT INTO floor_map_shapes (id, project_id, room_id, shape_type, shape_data)
  VALUES (gen_random_uuid(), p_project_id, v_room_id, 'room',
    jsonb_build_object('points','[{"x":0,"y":2200},{"x":5000,"y":2200},{"x":5000,"y":3300},{"x":0,"y":3300}]'::jsonb,
      'coordinates','[{"x":0,"y":2200},{"x":5000,"y":2200},{"x":5000,"y":3300},{"x":0,"y":3300}]'::jsonb,
      'fillColor','#FBBF24','strokeColor','#FBBF24','name',CASE WHEN v_is_en THEN 'Hallway' ELSE 'Hall' END));

  -- Tasks
  v_task_id := gen_random_uuid(); v_task_ids := array_append(v_task_ids, v_task_id);
  INSERT INTO tasks (id, project_id, room_id, title, description, status, priority, cost_center, budget, start_date, finish_date, created_by_user_id)
  VALUES (v_task_id, p_project_id, NULL, CASE WHEN v_is_en THEN 'Preparation and protection' ELSE 'Förberedelse och skydd' END,
    CASE WHEN v_is_en THEN 'Cover floors, move furniture, tape windows and trim.' ELSE 'Täck golv, flytta möbler, tejpa fönster och lister.' END,
    'completed','high','preparation',3000,v_today-21,v_today-20,p_owner_id);
  v_task_id := gen_random_uuid(); v_task_ids := array_append(v_task_ids, v_task_id);
  INSERT INTO tasks (id, project_id, room_id, title, description, status, priority, cost_center, budget, start_date, finish_date, created_by_user_id)
  VALUES (v_task_id, p_project_id, NULL, CASE WHEN v_is_en THEN 'Demolition and strip-out' ELSE 'Rivning och demontering' END,
    CASE WHEN v_is_en THEN 'Remove old tiles in the bathroom and the old kitchen countertop.' ELSE 'Bila bort gammalt kakel i badrummet och riv ut gammal köksbänk.' END,
    'completed','high','preparation',6000,v_today-20,v_today-18,p_owner_id);
  v_task_id := gen_random_uuid(); v_task_ids := array_append(v_task_ids, v_task_id);
  INSERT INTO tasks (id, project_id, room_id, title, description, status, priority, cost_center, budget, start_date, finish_date, created_by_user_id)
  VALUES (v_task_id, p_project_id, v_room_ids[1], CASE WHEN v_is_en THEN 'Wall spackling' ELSE 'Spackling av väggar' END,
    CASE WHEN v_is_en THEN 'Fill cracks and imperfections in the living room.' ELSE 'Spackla sprickor och ojämnheter i vardagsrummet.' END,
    'completed','high','walls',7000,v_today-18,v_today-15,p_owner_id);
  v_task_id := gen_random_uuid(); v_task_ids := array_append(v_task_ids, v_task_id);
  INSERT INTO tasks (id, project_id, room_id, title, description, status, priority, cost_center, budget, start_date, finish_date, created_by_user_id)
  VALUES (v_task_id, p_project_id, v_room_ids[1], CASE WHEN v_is_en THEN 'Wall & ceiling painting' ELSE 'Målning väggar & tak' END,
    CASE WHEN v_is_en THEN 'Paint walls and ceiling in the living room. Colour: NCS S 0502-Y.' ELSE 'Måla väggar och tak i vardagsrummet. Kulör: NCS S 0502-Y.' END,
    'completed','medium','painting',12000,v_today-15,v_today-12,p_owner_id);
  v_task_id := gen_random_uuid(); v_task_ids := array_append(v_task_ids, v_task_id);
  INSERT INTO tasks (id, project_id, room_id, title, description, status, priority, cost_center, budget, start_date, finish_date, created_by_user_id)
  VALUES (v_task_id, p_project_id, v_room_ids[2], CASE WHEN v_is_en THEN 'Feature wall wallpapering' ELSE 'Tapetsering fondvägg' END,
    CASE WHEN v_is_en THEN 'Wallpaper the feature wall in the bedroom with patterned wallpaper.' ELSE 'Tapetsera fondvägg i sovrummet med mönstrad tapet.' END,
    'in_progress','medium','walls',6000,v_today-4,v_today+1,p_owner_id);
  v_task_id := gen_random_uuid(); v_task_ids := array_append(v_task_ids, v_task_id);
  INSERT INTO tasks (id, project_id, room_id, title, description, status, priority, cost_center, budget, start_date, finish_date, created_by_user_id)
  VALUES (v_task_id, p_project_id, v_room_ids[4], CASE WHEN v_is_en THEN 'Bathroom waterproofing' ELSE 'Tätskikt badrum' END,
    CASE WHEN v_is_en THEN 'Apply approved waterproofing system before tiling (GVK).' ELSE 'Applicera godkänt tätskiktssystem före kakelsättning (GVK).' END,
    'to_do','high','bathroom',9000,v_today+2,v_today+4,p_owner_id);
  v_task_id := gen_random_uuid(); v_task_ids := array_append(v_task_ids, v_task_id);
  INSERT INTO tasks (id, project_id, room_id, title, description, status, priority, cost_center, budget, start_date, finish_date, created_by_user_id)
  VALUES (v_task_id, p_project_id, v_room_ids[4], CASE WHEN v_is_en THEN 'Bathroom tiling' ELSE 'Kakelsättning badrum' END,
    CASE WHEN v_is_en THEN 'Set wall tiles and floor tiles in the bathroom.' ELSE 'Sätt kakel på väggar och klinker på golv i badrummet.' END,
    'to_do','high','bathroom',28000,v_today+4,v_today+9,p_owner_id);
  v_task_id := gen_random_uuid(); v_task_ids := array_append(v_task_ids, v_task_id);
  INSERT INTO tasks (id, project_id, room_id, title, description, status, priority, cost_center, budget, start_date, finish_date, created_by_user_id)
  VALUES (v_task_id, p_project_id, v_room_ids[3], CASE WHEN v_is_en THEN 'Countertop and backsplash' ELSE 'Bänkskiva och stänkskydd' END,
    CASE WHEN v_is_en THEN 'Install new countertop and tile backsplash in the kitchen.' ELSE 'Montera ny bänkskiva och kakel som stänkskydd i köket.' END,
    'to_do','medium','kitchen',22000,v_today+7,v_today+10,p_owner_id);
  v_task_id := gen_random_uuid(); v_task_ids := array_append(v_task_ids, v_task_id);
  INSERT INTO tasks (id, project_id, room_id, title, description, status, priority, cost_center, budget, start_date, finish_date, created_by_user_id)
  VALUES (v_task_id, p_project_id, v_room_ids[1], CASE WHEN v_is_en THEN 'Floor sanding and lacquering' ELSE 'Slipning och lackning av golv' END,
    CASE WHEN v_is_en THEN 'Sand and lacquer the parquet floor in the living room and hallway.' ELSE 'Slipa och lacka parkettgolvet i vardagsrum och hall.' END,
    'to_do','high','flooring',18000,v_today+10,v_today+14,p_owner_id);
  v_task_id := gen_random_uuid(); v_task_ids := array_append(v_task_ids, v_task_id);
  INSERT INTO tasks (id, project_id, room_id, title, description, status, priority, cost_center, budget, start_date, finish_date, created_by_user_id)
  VALUES (v_task_id, p_project_id, v_room_ids[3], CASE WHEN v_is_en THEN 'Outlets and lighting' ELSE 'Eluttag och belysning' END,
    CASE WHEN v_is_en THEN 'Install new outlets and recessed LED spotlights in the kitchen.' ELSE 'Installera nya eluttag och infällda LED-spots i köket.' END,
    'to_do','medium','electrical',12000,v_today+5,v_today+7,p_owner_id);
  v_task_id := gen_random_uuid(); v_task_ids := array_append(v_task_ids, v_task_id);
  INSERT INTO tasks (id, project_id, room_id, title, description, status, priority, cost_center, budget, start_date, finish_date, created_by_user_id)
  VALUES (v_task_id, p_project_id, NULL, CASE WHEN v_is_en THEN 'Install trim and moldings' ELSE 'Montering av lister' END,
    CASE WHEN v_is_en THEN 'Install floor and ceiling trim throughout the apartment.' ELSE 'Montera golv- och taklister i hela lägenheten.' END,
    'to_do','low','finishing',7000,v_today+15,v_today+17,p_owner_id);
  v_task_id := gen_random_uuid(); v_task_ids := array_append(v_task_ids, v_task_id);
  INSERT INTO tasks (id, project_id, room_id, title, description, status, priority, cost_center, budget, start_date, finish_date, created_by_user_id)
  VALUES (v_task_id, p_project_id, NULL, CASE WHEN v_is_en THEN 'Final cleaning' ELSE 'Slutstädning' END,
    CASE WHEN v_is_en THEN 'Professional cleaning after the renovation.' ELSE 'Professionell flyttstädning efter renoveringen.' END,
    'to_do','low','other',4000,v_today+18,v_today+19,p_owner_id);

  -- Task economics: rate 550, labor cost 65%, UE where subcontracted, ROT = 30% of labour.
  -- Cost = hours*550*0.65 + subcontractor_cost + linked materials → ~18% margin vs budget.
  -- The cost base lives in task_costs since 20260825 (a customer must never read it on the task row);
  -- the old body still wrote tasks.labor_cost_percent / subcontractor_cost and failed on every new demo.
  UPDATE tasks SET hourly_rate = 550,
    estimated_hours = CASE id
      WHEN v_task_ids[1] THEN 6 WHEN v_task_ids[2] THEN 10 WHEN v_task_ids[3] THEN 14
      WHEN v_task_ids[4] THEN 17 WHEN v_task_ids[5] THEN 3 WHEN v_task_ids[6] THEN 8
      WHEN v_task_ids[7] THEN 20 WHEN v_task_ids[8] THEN 18 WHEN v_task_ids[9] THEN 12
      WHEN v_task_ids[10] THEN 4 WHEN v_task_ids[11] THEN 7 WHEN v_task_ids[12] THEN 9 END,
    rot_amount = CASE id
      WHEN v_task_ids[1] THEN 990 WHEN v_task_ids[2] THEN 1650 WHEN v_task_ids[3] THEN 2310
      WHEN v_task_ids[4] THEN 2805 WHEN v_task_ids[5] THEN 495 WHEN v_task_ids[6] THEN 1320
      WHEN v_task_ids[7] THEN 3300 WHEN v_task_ids[8] THEN 2970 WHEN v_task_ids[9] THEN 1980
      WHEN v_task_ids[10] THEN 660 WHEN v_task_ids[11] THEN 1155 WHEN v_task_ids[12] THEN 1485 END
  WHERE project_id = p_project_id;

  INSERT INTO task_costs (task_id, project_id, labor_cost_percent, subcontractor_cost, markup_percent, material_markup_percent)
  SELECT t.id, p_project_id, 65,
    CASE t.id
      WHEN v_task_ids[2] THEN 1345 WHEN v_task_ids[6] THEN 3230 WHEN v_task_ids[7] THEN 8685
      WHEN v_task_ids[8] THEN 8613 WHEN v_task_ids[9] THEN 8123 WHEN v_task_ids[10] THEN 6226
      ELSE 0 END,
    0, 0
  FROM tasks t WHERE t.project_id = p_project_id
  ON CONFLICT (task_id) DO UPDATE SET
    labor_cost_percent = EXCLUDED.labor_cost_percent,
    subcontractor_cost = EXCLUDED.subcontractor_cost,
    markup_percent = EXCLUDED.markup_percent,
    material_markup_percent = EXCLUDED.material_markup_percent;

  -- One ÄTA waiting for the customer's approval, so the homeowner's "Att godkänna" has something
  -- to show (beslut 27 okt § 5). Fixed price, 3 840 kr ex moms = 4 800 kr inkl. moms.
  v_task_id := gen_random_uuid();
  INSERT INTO tasks (id, project_id, room_id, title, description, status, priority, cost_center, budget,
    start_date, finish_date, created_by_user_id, is_ata, ata_status)
  VALUES (v_task_id, p_project_id, v_room_ids[3],
    CASE WHEN v_is_en THEN 'Move outlet in the kitchen' ELSE 'Flytta eluttag i köket' END,
    CASE WHEN v_is_en THEN 'The outlet by the sink moves 40 cm to the left, at worktop height. Extra work on top of the quote.'
      ELSE 'Uttaget vid diskbänken flyttas 40 cm åt vänster, i bänkhöjd. Tilläggsarbete utöver offerten.' END,
    'to_do', 'medium', 'electrical', 3840, v_today+5, v_today+6, p_owner_id, true, 'pending');
  INSERT INTO task_costs (task_id, project_id, labor_cost_percent, subcontractor_cost, markup_percent, material_markup_percent)
  VALUES (v_task_id, p_project_id, 65, 0, 0, 0)
  ON CONFLICT (task_id) DO NOTHING;

  -- Purchase orders
  INSERT INTO purchase_orders (id, project_id, vendor_name, total, status, source, ordered_at, delivered_at, paid_at, receipt_total, notes, created_by_user_id)
  VALUES (gen_random_uuid(), p_project_id, 'Colorama Odenplan', 4403, 'delivered', 'manual', v_today-22, v_today-18, v_today-17, 4403,
    CASE WHEN v_is_en THEN 'Paint, filler and prep materials.' ELSE 'Färg, spackel och förberedelsematerial.' END, p_owner_id)
  RETURNING id INTO v_po_paint;
  INSERT INTO purchase_orders (id, project_id, vendor_name, total, status, source, ordered_at, notes, created_by_user_id)
  VALUES (gen_random_uuid(), p_project_id, 'Boråstapeter', 3934, 'ordered', 'manual', v_today-3,
    CASE WHEN v_is_en THEN 'Feature wall wallpaper + paste.' ELSE 'Tapet till fondvägg + lim.' END, p_owner_id)
  RETURNING id INTO v_po_wallpaper;
  INSERT INTO purchase_orders (id, project_id, vendor_name, total, status, source, ordered_at, notes, created_by_user_id)
  VALUES (gen_random_uuid(), p_project_id, 'Kakelspecialisten Stockholm', 8415, 'ordered', 'manual', v_today-1,
    CASE WHEN v_is_en THEN 'Bathroom tiles, waterproofing, adhesive and grout.' ELSE 'Badrumskakel, tätskikt, fix och fog.' END, p_owner_id)
  RETURNING id INTO v_po_tiles;

  -- Materials
  INSERT INTO materials (id, project_id, room_id, task_id, name, quantity, unit, price_per_unit, vendor_name, vendor_link, status, purchase_order_id, created_by_user_id)
  VALUES
    (gen_random_uuid(), p_project_id, v_room_ids[1], v_task_ids[3], CASE WHEN v_is_en THEN 'Lightweight filler Gyproc ProMix 3.5L' ELSE 'Lättviktsspackel Gyproc ProMix 3,5L' END, 3, CASE WHEN v_is_en THEN 'pcs' ELSE 'st' END, 189, 'Colorama', 'https://www.gyproc.se', 'paid', v_po_paint, p_owner_id),
    (gen_random_uuid(), p_project_id, v_room_ids[1], v_task_ids[4], CASE WHEN v_is_en THEN 'Wall paint Beckers Scotte 7 (10L)' ELSE 'Väggfärg Beckers Scotte 7 (10L)' END, 2, CASE WHEN v_is_en THEN 'cans' ELSE 'hink' END, 1095, 'Colorama', 'https://www.beckers.se/produkter/scotte', 'paid', v_po_paint, p_owner_id),
    (gen_random_uuid(), p_project_id, v_room_ids[1], v_task_ids[4], CASE WHEN v_is_en THEN 'Ceiling paint Beckers Allround (10L)' ELSE 'Takfärg Beckers Allround Tak (10L)' END, 1, CASE WHEN v_is_en THEN 'can' ELSE 'hink' END, 749, 'Colorama', NULL, 'paid', v_po_paint, p_owner_id),
    (gen_random_uuid(), p_project_id, v_room_ids[1], v_task_ids[4], CASE WHEN v_is_en THEN 'Primer Beckers Grund (3L)' ELSE 'Grundfärg Beckers Grund (3L)' END, 1, CASE WHEN v_is_en THEN 'can' ELSE 'burk' END, 349, 'Colorama', NULL, 'paid', v_po_paint, p_owner_id),
    (gen_random_uuid(), p_project_id, NULL, v_task_ids[1], CASE WHEN v_is_en THEN 'Masking tape + cover plastic (set)' ELSE 'Maskeringstejp + täckplast (sats)' END, 1, CASE WHEN v_is_en THEN 'set' ELSE 'sats' END, 249, 'Colorama', NULL, 'paid', v_po_paint, p_owner_id),
    (gen_random_uuid(), p_project_id, v_room_ids[1], v_task_ids[4], CASE WHEN v_is_en THEN 'Roller + brush kit' ELSE 'Roller- och penselsats' END, 1, CASE WHEN v_is_en THEN 'set' ELSE 'sats' END, 299, 'Colorama', NULL, 'paid', v_po_paint, p_owner_id),
    (gen_random_uuid(), p_project_id, v_room_ids[2], v_task_ids[5], CASE WHEN v_is_en THEN 'Wallpaper Boråstapeter Pure Linen' ELSE 'Tapet Boråstapeter Pure Linen' END, 5, CASE WHEN v_is_en THEN 'rolls' ELSE 'rullar' END, 749, 'Boråstapeter', 'https://www.borastapeter.se', 'approved', v_po_wallpaper, p_owner_id),
    (gen_random_uuid(), p_project_id, v_room_ids[2], v_task_ids[5], CASE WHEN v_is_en THEN 'Wallpaper paste Mataki (5kg)' ELSE 'Tapetlim Mataki (5kg)' END, 1, CASE WHEN v_is_en THEN 'pcs' ELSE 'st' END, 189, 'Boråstapeter', NULL, 'approved', v_po_wallpaper, p_owner_id),
    (gen_random_uuid(), p_project_id, v_room_ids[4], v_task_ids[7], CASE WHEN v_is_en THEN 'Wall tile white gloss 20x40' ELSE 'Kakel vägg vit blank 20x40' END, 14, CASE WHEN v_is_en THEN 'sqm' ELSE 'kvm' END, 299, 'Kakelspecialisten', 'https://www.kakelspecialisten.se', 'approved', v_po_tiles, p_owner_id),
    (gen_random_uuid(), p_project_id, v_room_ids[4], v_task_ids[7], CASE WHEN v_is_en THEN 'Floor tile grey 30x30' ELSE 'Klinker golv grå 30x30' END, 5, CASE WHEN v_is_en THEN 'sqm' ELSE 'kvm' END, 349, 'Kakelspecialisten', NULL, 'approved', v_po_tiles, p_owner_id),
    (gen_random_uuid(), p_project_id, v_room_ids[4], v_task_ids[6], CASE WHEN v_is_en THEN 'Waterproofing kit Weber Tec' ELSE 'Tätskiktssystem Weber Tec (sats)' END, 1, CASE WHEN v_is_en THEN 'kit' ELSE 'sats' END, 1290, 'Kakelspecialisten', 'https://www.se.weber', 'approved', v_po_tiles, p_owner_id),
    (gen_random_uuid(), p_project_id, v_room_ids[4], v_task_ids[7], CASE WHEN v_is_en THEN 'Tile adhesive Weber Fix' ELSE 'Fästmassa Weber Fix' END, 4, CASE WHEN v_is_en THEN 'bags' ELSE 'säck' END, 219, 'Kakelspecialisten', NULL, 'approved', v_po_tiles, p_owner_id),
    (gen_random_uuid(), p_project_id, v_room_ids[4], v_task_ids[7], CASE WHEN v_is_en THEN 'Grout grey Weber' ELSE 'Fogmassa grå Weber' END, 2, CASE WHEN v_is_en THEN 'pcs' ELSE 'st' END, 159, 'Kakelspecialisten', NULL, 'approved', v_po_tiles, p_owner_id),
    (gen_random_uuid(), p_project_id, v_room_ids[3], v_task_ids[8], CASE WHEN v_is_en THEN 'Countertop laminate oak IKEA Ekbacken' ELSE 'Bänkskiva laminat ek IKEA Ekbacken' END, 1, CASE WHEN v_is_en THEN 'pcs' ELSE 'st' END, 1795, 'IKEA', 'https://www.ikea.com/se/sv/', 'planned', NULL, p_owner_id),
    (gen_random_uuid(), p_project_id, v_room_ids[3], v_task_ids[8], CASE WHEN v_is_en THEN 'Backsplash tile white 7.5x30' ELSE 'Stänkskydd kakel vit 7,5x30' END, 3, CASE WHEN v_is_en THEN 'sqm' ELSE 'kvm' END, 399, 'Bauhaus', 'https://www.bauhaus.se', 'planned', NULL, p_owner_id),
    (gen_random_uuid(), p_project_id, v_room_ids[1], v_task_ids[9], CASE WHEN v_is_en THEN 'Floor lacquer Bona Mega ONE (5L)' ELSE 'Golvlack Bona Mega ONE (5L)' END, 2, CASE WHEN v_is_en THEN 'cans' ELSE 'burk' END, 949, 'Golvpoolen', 'https://www.bona.com', 'planned', NULL, p_owner_id),
    (gen_random_uuid(), p_project_id, v_room_ids[1], v_task_ids[9], CASE WHEN v_is_en THEN 'Sanding discs (set)' ELSE 'Sliprondeller (sats)' END, 1, CASE WHEN v_is_en THEN 'set' ELSE 'sats' END, 449, 'Golvpoolen', NULL, 'planned', NULL, p_owner_id),
    (gen_random_uuid(), p_project_id, v_room_ids[3], v_task_ids[10], CASE WHEN v_is_en THEN 'Recessed LED spots Hide-a-lite 6W' ELSE 'LED-spots infällda Hide-a-lite 6W' END, 6, CASE WHEN v_is_en THEN 'pcs' ELSE 'st' END, 249, 'Elgiganten', 'https://www.elgiganten.se', 'planned', NULL, p_owner_id),
    (gen_random_uuid(), p_project_id, v_room_ids[3], v_task_ids[10], CASE WHEN v_is_en THEN 'Outlets & switches Schneider Exxact (set)' ELSE 'Eluttag & strömbrytare Schneider Exxact (sats)' END, 1, CASE WHEN v_is_en THEN 'set' ELSE 'sats' END, 690, 'Elgiganten', NULL, 'planned', NULL, p_owner_id),
    (gen_random_uuid(), p_project_id, NULL, v_task_ids[11], CASE WHEN v_is_en THEN 'Floor trim white-painted 12x56mm' ELSE 'Golvlist vitmålad 12x56mm' END, 45, CASE WHEN v_is_en THEN 'meters' ELSE 'meter' END, 39, 'Byggmax', 'https://www.byggmax.se', 'planned', NULL, p_owner_id),
    (gen_random_uuid(), p_project_id, NULL, v_task_ids[11], CASE WHEN v_is_en THEN 'Ceiling trim classic 45mm' ELSE 'Taklist klassisk 45mm' END, 25, CASE WHEN v_is_en THEN 'meters' ELSE 'meter' END, 59, 'Byggmax', NULL, 'planned', NULL, p_owner_id);

  UPDATE materials SET price_total = quantity * price_per_unit WHERE project_id = p_project_id;

  -- Financial story: one accepted quote (contract) + one à-conto invoice (50%, unpaid).
  -- total_after_rot is what the customer pays: price + VAT (25 %) − ROT (20261023090000_after_rot_includes_vat).
  v_quote_id := gen_random_uuid();
  INSERT INTO quotes (id, project_id, creator_id, title, status, total_amount, vat_total, total_rot_deduction, total_after_rot, quote_number, valid_until)
  VALUES (v_quote_id, p_project_id, p_owner_id,
    CASE WHEN v_is_en THEN 'Quote – 3-room renovation' ELSE 'Offert – renovering 3:a' END,
    'accepted', 134000, 33500, 21120, 146380, 'OF-2026-001', v_today + 30);

  -- Quote line items — mirror the tasks (customer price ex VAT, per-task ROT)
  -- so the accepted quote renders a coherent breakdown instead of empty (0 kr).
  INSERT INTO quote_items (quote_id, description, quantity, unit, unit_price, is_rot_eligible, rot_deduction, sort_order) VALUES
    (v_quote_id, CASE WHEN v_is_en THEN 'Preparation and protection' ELSE 'Förberedelse och skydd' END,        1, CASE WHEN v_is_en THEN 'pcs' ELSE 'st' END, 3000,  true, 990,  1),
    (v_quote_id, CASE WHEN v_is_en THEN 'Demolition and strip-out' ELSE 'Rivning och demontering' END,          1, CASE WHEN v_is_en THEN 'pcs' ELSE 'st' END, 6000,  true, 1650, 2),
    (v_quote_id, CASE WHEN v_is_en THEN 'Wall spackling' ELSE 'Spackling av väggar' END,                        1, CASE WHEN v_is_en THEN 'pcs' ELSE 'st' END, 7000,  true, 2310, 3),
    (v_quote_id, CASE WHEN v_is_en THEN 'Wall & ceiling painting' ELSE 'Målning väggar & tak' END,              1, CASE WHEN v_is_en THEN 'pcs' ELSE 'st' END, 12000, true, 2805, 4),
    (v_quote_id, CASE WHEN v_is_en THEN 'Feature wall wallpapering' ELSE 'Tapetsering fondvägg' END,            1, CASE WHEN v_is_en THEN 'pcs' ELSE 'st' END, 6000,  true, 495,  5),
    (v_quote_id, CASE WHEN v_is_en THEN 'Bathroom waterproofing' ELSE 'Tätskikt badrum' END,                    1, CASE WHEN v_is_en THEN 'pcs' ELSE 'st' END, 9000,  true, 1320, 6),
    (v_quote_id, CASE WHEN v_is_en THEN 'Bathroom tiling' ELSE 'Kakelsättning badrum' END,                      1, CASE WHEN v_is_en THEN 'pcs' ELSE 'st' END, 28000, true, 3300, 7),
    (v_quote_id, CASE WHEN v_is_en THEN 'Countertop and backsplash' ELSE 'Bänkskiva och stänkskydd' END,        1, CASE WHEN v_is_en THEN 'pcs' ELSE 'st' END, 22000, true, 2970, 8),
    (v_quote_id, CASE WHEN v_is_en THEN 'Floor sanding and lacquering' ELSE 'Slipning och lackning av golv' END, 1, CASE WHEN v_is_en THEN 'pcs' ELSE 'st' END, 18000, true, 1980, 9),
    (v_quote_id, CASE WHEN v_is_en THEN 'Outlets and lighting' ELSE 'Eluttag och belysning' END,                1, CASE WHEN v_is_en THEN 'pcs' ELSE 'st' END, 12000, true, 660,  10),
    (v_quote_id, CASE WHEN v_is_en THEN 'Install trim and moldings' ELSE 'Montering av lister' END,             1, CASE WHEN v_is_en THEN 'pcs' ELSE 'st' END, 7000,  true, 1155, 11),
    (v_quote_id, CASE WHEN v_is_en THEN 'Final cleaning' ELSE 'Slutstädning' END,                               1, CASE WHEN v_is_en THEN 'pcs' ELSE 'st' END, 4000,  true, 1485, 12);

  INSERT INTO invoices (id, project_id, creator_id, quote_id, title, status, total_amount, vat_total, total_rot_deduction, total_after_rot, paid_amount, invoice_number, due_date, sent_at)
  VALUES (gen_random_uuid(), p_project_id, p_owner_id, v_quote_id,
    CASE WHEN v_is_en THEN 'Part invoice 1 – 50%' ELSE 'Delfaktura 1 – 50%' END,
    'sent', 67000, 16750, 10560, 73190, 0, 'F-2026-001', v_today + 13, (v_today - 2)::timestamptz);

  -- Photos: one per room + progress photos on two completed tasks.
  INSERT INTO photos (id, linked_to_type, linked_to_id, url, caption, source_url, uploaded_by_user_id, sort_order)
  VALUES
    (gen_random_uuid(), 'room', v_room_ids[1], 'https://images.pexels.com/photos/35574723/pexels-photo-35574723.jpeg?auto=compress&cs=tinysrgb&w=1260', CASE WHEN v_is_en THEN 'Living room' ELSE 'Vardagsrum' END, 'https://www.pexels.com/photo/35574723/', p_owner_id, 0),
    (gen_random_uuid(), 'room', v_room_ids[2], 'https://images.pexels.com/photos/8251914/pexels-photo-8251914.jpeg?auto=compress&cs=tinysrgb&w=1260', CASE WHEN v_is_en THEN 'Bedroom' ELSE 'Sovrum' END, 'https://www.pexels.com/photo/8251914/', p_owner_id, 0),
    (gen_random_uuid(), 'room', v_room_ids[3], 'https://images.pexels.com/photos/7061399/pexels-photo-7061399.jpeg?auto=compress&cs=tinysrgb&w=1260', CASE WHEN v_is_en THEN 'Kitchen' ELSE 'Kök' END, 'https://www.pexels.com/photo/7061399/', p_owner_id, 0),
    (gen_random_uuid(), 'room', v_room_ids[4], 'https://images.pexels.com/photos/6890407/pexels-photo-6890407.jpeg?auto=compress&cs=tinysrgb&w=1260', CASE WHEN v_is_en THEN 'Bathroom' ELSE 'Badrum' END, 'https://www.pexels.com/photo/6890407/', p_owner_id, 0),
    (gen_random_uuid(), 'room', v_room_ids[5], 'https://images.pexels.com/photos/19899087/pexels-photo-19899087.jpeg?auto=compress&cs=tinysrgb&w=1260', CASE WHEN v_is_en THEN 'Hallway' ELSE 'Hall' END, 'https://www.pexels.com/photo/19899087/', p_owner_id, 0),
    (gen_random_uuid(), 'task', v_task_ids[4], 'https://images.pexels.com/photos/5691597/pexels-photo-5691597.jpeg?auto=compress&cs=tinysrgb&w=1260', CASE WHEN v_is_en THEN 'Painting in progress' ELSE 'Målning pågår' END, 'https://www.pexels.com/photo/5691597/', p_owner_id, 0),
    (gen_random_uuid(), 'task', v_task_ids[2], 'https://images.pexels.com/photos/6474471/pexels-photo-6474471.jpeg?auto=compress&cs=tinysrgb&w=1260', CASE WHEN v_is_en THEN 'During demolition' ELSE 'Under rivning' END, 'https://www.pexels.com/photo/6474471/', p_owner_id, 0);
  -- Floor plan with walls + doors derived from the room polygons (SP2).
  PERFORM seed_demo_floor_plan(p_project_id, p_language);


END;
$$;

-- The public demo, once: the waiting ÄTA (in the kitchen) and the part invoice still sent and unpaid.
DO $$
DECLARE
  demo CONSTANT uuid := '00000000-0000-0000-0000-000000000001';
  v_owner uuid;
  v_kitchen uuid;
  v_task_id uuid;
BEGIN
  SELECT owner_id INTO v_owner FROM projects WHERE id = demo;
  IF v_owner IS NULL THEN
    RETURN;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM tasks WHERE project_id = demo AND is_ata AND title = 'Flytta eluttag i köket') THEN
    SELECT id INTO v_kitchen FROM rooms WHERE project_id = demo AND name = 'Kök' LIMIT 1;
    v_task_id := gen_random_uuid();
    INSERT INTO tasks (id, project_id, room_id, title, description, status, priority, cost_center, budget,
      start_date, finish_date, created_by_user_id, is_ata, ata_status)
    VALUES (v_task_id, demo, v_kitchen, 'Flytta eluttag i köket',
      'Uttaget vid diskbänken flyttas 40 cm åt vänster, i bänkhöjd. Tilläggsarbete utöver offerten.',
      'to_do', 'medium', 'electrical', 3840, current_date + 5, current_date + 6, v_owner, true, 'pending');
    INSERT INTO task_costs (task_id, project_id, labor_cost_percent, subcontractor_cost, markup_percent, material_markup_percent)
    VALUES (v_task_id, demo, 65, 0, 0, 0)
    ON CONFLICT (task_id) DO NOTHING;
  END IF;

  UPDATE invoices SET status = 'sent', paid_amount = 0, paid_at = NULL
  WHERE project_id = demo AND invoice_number = 'F-2026-001'
    AND (status IS DISTINCT FROM 'sent' OR coalesce(paid_amount, 0) <> 0 OR paid_at IS NOT NULL);
END;
$$;
