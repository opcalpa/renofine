/**
 * The library's building parts and plan codes (library-stairs-and-recurring-objects-2026-10-19):
 * a code typed in the search finds the object marked that way first, every code Swedish plans
 * write has a cupboard, and a chimney is drawn as cut masonry like the walls.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import sv from '@/i18n/locales/sv.json';
import { searchScore } from '@/components/floormap/objectLibrary/librarySearch';
import { ELECTRICAL_OBJECTS } from '@/components/floormap/objectLibrary/definitions/electrical';
import { KITCHEN_OBJECTS } from '@/components/floormap/objectLibrary/definitions/kitchen';
import { PLUMBING_OBJECTS } from '@/components/floormap/objectLibrary/definitions/plumbing';
import { FURNITURE_OBJECTS } from '@/components/floormap/objectLibrary/definitions/furniture';
import { HEATING_OBJECTS } from '@/components/floormap/objectLibrary/definitions/heating';
import { BUILDING_OBJECTS } from '@/components/floormap/objectLibrary/definitions/building';
import { searchCategories } from '@/components/floormap/objectLibrary/librarySearch';
import { CODE_FALLBACK } from '@/components/floormap/objectLibrary/grammar/objectStyle';
import { planPrims } from '@/components/floormap/objectLibrary/grammar/rules';
import type { UnifiedObjectDefinition } from '@/components/floormap/objectLibrary/types';

const SHELVES = [ELECTRICAL_OBJECTS, KITCHEN_OBJECTS, PLUMBING_OBJECTS, FURNITURE_OBJECTS, HEATING_OBJECTS, BUILDING_OBJECTS].map((objects, i) => ({ id: String(i), objects }));
const ALL = SHELVES.flatMap((s) => s.objects);
const codeOf = (obj: UnifiedObjectDefinition) => (obj.grammar && 'code' in obj.grammar && obj.grammar.code ? (sv.objects.codes as Record<string, string>)[obj.grammar.code] : undefined);
const first = (q: string) => searchCategories(SHELVES, q, (obj) => ({ name: obj.name, code: codeOf(obj) }))[0]?.objects[0]?.id;

test('a plan code finds its object first, not every name with the letters in it', () => {
  assert.equal(first('SK'), 'pantry_cabinet');
  assert.equal(first('st'), 'cleaning_cupboard');
  assert.equal(first('L'), 'linen_cupboard');
  assert.equal(first('TS'), 'drying_cabinet');
  assert.equal(first('KS'), 'refrigerator');
  assert.equal(first('trappa'), 'structure_stair_straight');
});

test('every cupboard code Swedish plans write has a tall unit marked with it', () => {
  for (const [code, label] of [['cupboard', 'S'], ['linen', 'L'], ['cleaning', 'ST'], ['pantry', 'SK'], ['dryingCabinet', 'TS']] as const) {
    assert.equal(CODE_FALLBACK[code], label);
    assert.equal((sv.objects.codes as Record<string, string>)[code], label);
    const obj = ALL.find((o) => o.grammar && 'code' in o.grammar && o.grammar.code === code);
    assert.ok(obj && obj.dimensions.height >= 1800, `${label} is a tall unit`);
    const prims = planPrims(obj.grammar!, { w: obj.dimensions.width, d: obj.dimensions.depth });
    assert.ok(prims.some((p) => p.t === 'code' && p.code === code), `${label} is written in its box`);
  }
});

test('a chimney is cut masonry, filled like the walls, the flue clear', () => {
  const chimney = BUILDING_OBJECTS.find((o) => o.id === 'structure_chimney')!;
  assert.deepEqual([chimney.dimensions.width, chimney.dimensions.depth, chimney.dimensions.height], [600, 600, 2500]);
  const prims = planPrims(chimney.grammar!, { w: 600, d: 600 });
  assert.equal((prims[0] as { fill?: string }).fill, 'cut');
  assert.equal((prims[1] as { fill?: string }).fill, 'paper');
});

test('the straight and the spiral stair are loose building parts at their standard sizes', () => {
  const straight = BUILDING_OBJECTS.find((o) => o.id === 'structure_stair_straight')!;
  const spiral = BUILDING_OBJECTS.find((o) => o.id === 'structure_stair_spiral')!;
  assert.deepEqual([straight.dimensions.width, straight.dimensions.depth, straight.dimensions.height], [1000, 4050, 2700]);
  assert.deepEqual([spiral.dimensions.width, spiral.dimensions.depth], [1400, 1400]);
  for (const s of [straight, spiral]) {
    assert.equal(s.category, 'structure');
    assert.equal(s.wallBehavior.attachesToWall, false, 'loose: stands anywhere, may stand against a wall');
  }
});

test('"spis" finds the hob and the oven, not only the open fireplace (3D-ronden 8 dec, D4)', () => {
  const ids = KITCHEN_OBJECTS.filter((o) => searchScore(o, 'spis', { name: o.name }) >= 3).map((o) => o.id);
  assert.ok(ids.includes('cooktop'), ids.join(','));
  assert.ok(ids.includes('oven'), ids.join(','));
});

test('a part of a word counts at its end or start, never in the middle', () => {
  const scored = (name: string, q: string) => searchScore({ id: 'x', name: 'x', tags: [] } as unknown as UnifiedObjectDefinition, q, { name });
  assert.ok(scored('Dubbelsäng', 'säng') > 0);
  assert.ok(scored('Dubbelsäng', 'dubbel') > 0);
  assert.equal(scored('Diskvasken', 'vas'), 0);
});
