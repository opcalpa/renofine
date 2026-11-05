-- Fill the quote lines on demo copies made before 2026-08-17.
--
-- Six accepted demo quotes (OF-2026-001, total 134 000) were copied into users'
-- demo projects in June and July, before 20260817170000 gave the demo quote its
-- 12 lines. They show 0 kr in the quote view while the list says 134 000. Three
-- belong to external accounts. Carl 2026-11-05: fill them from the demo's lines.
--
-- Same 12 lines, prices, ROT and 25 % VAT as the public demo's quote; English
-- wording on the English demo copy. Idempotent: only quotes that still have no
-- lines, only demo projects.
--
-- Revert:
--   DELETE FROM quote_items WHERE quote_id IN ('7809d0e8-db57-4717-af73-ed6fce5bfc50', '15593e56-13b1-41eb-86e2-3ff4f20f2837',
--     'a07a4593-57e7-4076-96fb-30adaa095544', '937662ff-dad9-4480-bcb8-4748cd93dbd5', 'd94b2062-eb48-4c26-9f4b-4c9db074de08',
--     'c21dd559-88b0-43d4-bc9f-ba4f44557c2b');
DO $$
DECLARE
  v_quote RECORD;
  v_en BOOLEAN;
BEGIN
  FOR v_quote IN
    SELECT q.id, p.name
    FROM quotes q
    JOIN projects p ON p.id = q.project_id
    WHERE q.quote_number = 'OF-2026-001'
      AND q.total_amount = 134000
      AND p.name IN ('Demo: Renovering Vasastan 3:a', 'Demo: 3-room Apartment Renovation')
      AND NOT EXISTS (SELECT 1 FROM quote_items i WHERE i.quote_id = q.id)
  LOOP
    v_en := v_quote.name = 'Demo: 3-room Apartment Renovation';
    INSERT INTO quote_items (quote_id, description, quantity, unit, unit_price, is_rot_eligible, rot_deduction, vat_rate, sort_order)
    SELECT v_quote.id, CASE WHEN v_en THEN l.en ELSE l.sv END, 1, 'st',
           l.price, true, l.rot, 25, l.n
    FROM (VALUES
      (1,  'Förberedelse och skydd',        'Preparation and protection',   3000,  900),
      (2,  'Rivning och demontering',       'Demolition and strip-out',     6000,  1650),
      (3,  'Spackling av väggar',           'Wall spackling',               7000,  2310),
      (4,  'Målning väggar & tak',          'Wall & ceiling painting',      12000, 2805),
      (5,  'Tapetsering fondvägg',          'Feature wall wallpapering',    6000,  495),
      (6,  'Tätskikt badrum',               'Bathroom waterproofing',       9000,  1320),
      (7,  'Kakelsättning badrum',          'Bathroom tiling',              28000, 3300),
      (8,  'Bänkskiva och stänkskydd',      'Countertop and backsplash',    22000, 2970),
      (9,  'Slipning och lackning av golv', 'Floor sanding and lacquering', 18000, 1980),
      (10, 'Eluttag och belysning',         'Outlets and lighting',         12000, 660),
      (11, 'Montering av lister',           'Install trim and moldings',    7000,  1155),
      (12, 'Slutstädning',                  'Final cleaning',               4000,  1485)
    ) AS l(n, sv, en, price, rot);
  END LOOP;
END $$;
