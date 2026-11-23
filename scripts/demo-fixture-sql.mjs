#!/usr/bin/env node
/**
 * The demo kitchen and bath as a migration body: reads supabase/fixtures/demo-kitchen-bath.json
 * (drawn by e2e/demo-fixture-draw.spec.ts with the planner's own placement), turns each shape into
 * its floor_map_shapes row with the app's own shapeToRow, and decides with the app's own
 * isWorkCategory which ones also become a line in the room's list (room_items), as placing them
 * in the planner does. Prints the SQL array literal the migration's seed function reads.
 *
 *   node scripts/demo-fixture-sql.mjs > /tmp/rows.sql
 */
import { readFileSync, readdirSync } from 'node:fs';
import { shapeToRow } from '../src/components/floormap/utils/shapeRow.ts';
import { isWorkCategory, normalizeWorkCategory } from '../src/lib/workCategories.ts';

const shapes = JSON.parse(readFileSync('supabase/fixtures/demo-kitchen-bath.json', 'utf8'));
const en = JSON.parse(readFileSync('src/i18n/locales/en.json', 'utf8'));

// An object's English name, through its definition's nameKey (the demo is also seeded in English).
const defs = 'src/components/floormap/objectLibrary/definitions';
const nameKeyOf = new Map();
for (const f of readdirSync(defs)) {
  const src = readFileSync(`${defs}/${f}`, 'utf8');
  for (const m of src.matchAll(/id: '([a-z0-9_]+)',\s*\n\s*name: '[^']*',\s*\n\s*nameKey: '([^']+)'/g)) nameKeyOf.set(m[1], m[2]);
}
const english = (objectId) => {
  const key = nameKeyOf.get(objectId);
  return key ? key.split('.').reduce((o, k) => o?.[k], en) ?? null : null;
};

const rows = shapes.map(({ fixture, ...shape }) => {
  const row = shapeToRow(shape, '__PLAN__', '__PROJECT__');
  const objectId = shape.metadata?.unifiedObjectId ?? null;
  const category = shape.objectCategory ?? null;
  const listed = !!(shape.roomId && objectId && isWorkCategory(category));
  return {
    ...row,
    fixture: fixture ?? 'kitchen-bath',
    name_en: objectId ? english(objectId) : null,
    item: listed ? { category: normalizeWorkCategory(category) ?? category, subtype: objectId } : null,
  };
});
const missing = rows.filter((r) => r.shape_data.metadata?.unifiedObjectId && !r.name_en);
if (missing.length) throw new Error(`no English name for ${missing.map((r) => r.shape_data.metadata.unifiedObjectId).join(', ')}`);
process.stdout.write(`'${JSON.stringify(rows).replace(/'/g, "''")}'::jsonb\n`);
