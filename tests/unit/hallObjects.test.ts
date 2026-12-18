/**
 * Carl 17 dec: "bra hallmöbler, skohylla med hängrör för galgar ... hatthylla ovanpå, sittbänk med skohylla under ...
 * kroklister", "så få objekt som möjligt ... en spegel som man kan ändra modell på", "Soffa och så får man ändra den
 * till 2 eller 3 sits", "vi har inga nattduksbord heller". Few cards, many models; each thing drawn in plan, wall view
 * and 3D inside its own box, and what is under a bench or a hat shelf is set on the thing.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { furnitureElevation, furniturePlan, furnitureSolids, furnitureSpecWith, type FurnitureSpec } from '@/components/floormap/objectLibrary/grammar/furnitureRules';
import { flapsFor, hooksFor, shoeLevelsFor } from '@/components/floormap/objectLibrary/grammar/hallRules';
import { BEDSIDE_TABLE, COAT_STAND, DRESSER, HALL_STAND, HAT_SHELF, HOOK_RAIL, SHOE_CABINET, SHOE_RACK } from '@/components/floormap/objectLibrary/definitions/hall';
import { BENCH } from '@/components/floormap/objectLibrary/definitions/furniture';
import { FULL_MIRROR } from '@/components/floormap/objectLibrary/definitions/plumbing';
import { ALL_OBJECTS, getUnifiedObjectById } from '@/components/floormap/objectLibrary/catalog';
import { familyOf, isShelfCard, shelfName } from '@/components/floormap/objectLibrary/modelFamilies';
import { searchCategories } from '@/components/floormap/objectLibrary/librarySearch';
import { planPrims, elevationPrims } from '@/components/floormap/objectLibrary/grammar/rules';
import { surfaceOf } from '@/components/floormap/objectLibrary/grammar/objectStyle';
import type { UnifiedObjectDefinition } from '@/components/floormap/objectLibrary/types';

const HALL = [HAT_SHELF, HOOK_RAIL, COAT_STAND, HALL_STAND, SHOE_RACK, SHOE_CABINET];

const inside = (def: UnifiedObjectDefinition, spec: FurnitureSpec) => {
  const { width: w, depth: d, height: h } = def.dimensions;
  const solids = furnitureSolids(spec, { w, d, h })!;
  assert.ok(solids && solids.length >= 3, def.id);
  for (const b of solids) {
    assert.ok(b.x >= -0.01 && b.y >= -0.01 && b.z >= -0.01, `${def.id} ${JSON.stringify(b)}`);
    assert.ok(b.x + b.w <= w + 0.01 && b.y + b.d <= d + 0.01 && b.z + b.h <= h + 0.01, `${def.id} ${JSON.stringify(b)}`);
  }
  return solids;
};

test('each hall thing is drawn in plan, the wall view and 3D, inside its own box', () => {
  for (const def of HALL) {
    const spec = def.grammar as FurnitureSpec;
    assert.ok(furniturePlan(spec, { w: def.dimensions.width, d: def.dimensions.depth }).length >= 2, def.id);
    assert.ok(furnitureElevation(spec, { w: def.dimensions.width, d: def.dimensions.height }).length >= 2, def.id);
    inside(def, spec);
  }
});

test('found by the words people use', () => {
  const cases: [UnifiedObjectDefinition, string[]][] = [
    [HAT_SHELF, ['hatthylla', 'galgstång', 'hängrör', 'funkis']],
    [HOOK_RAIL, ['kroklist', 'krokar']],
    [COAT_STAND, ['klädställ', 'rockhängare']],
    [HALL_STAND, ['hallställ', 'galgstång', 'skohylla', 'krokar']],
    [SHOE_RACK, ['skohylla']],
    [SHOE_CABINET, ['skoskåp']],
    [DRESSER, ['byrå', 'hallbyrå']],
    [BEDSIDE_TABLE, ['sängbord', 'nattduksbord']],
    [FULL_MIRROR, ['helfigur', 'spegel']],
  ];
  for (const [def, words] of cases) for (const w of words) assert.ok(def.tags?.includes(w), `${def.id}: ${w}`);
});

test('the hat shelf hangs with its top near 1 850, the hooks within reach, the mirror from near the floor', () => {
  const top = (d: UnifiedObjectDefinition) => d.wallBehavior.defaultElevationMM + d.dimensions.height;
  assert.ok(top(HAT_SHELF) >= 1800 && top(HAT_SHELF) <= 1900);
  assert.ok(top(HOOK_RAIL) >= 1600 && top(HOOK_RAIL) <= 1800);
  assert.ok(FULL_MIRROR.wallBehavior.defaultElevationMM <= 400 && top(FULL_MIRROR) >= 1800);
});

test('counts follow the size: hooks per width, shoe levels per height, flaps per height', () => {
  assert.equal(hooksFor(300), 2);
  assert.ok(hooksFor(1200) > hooksFor(600));
  assert.equal(shoeLevelsFor(500), 3);
  assert.ok(shoeLevelsFor(900) > shoeLevelsFor(500));
  assert.equal(flapsFor(1100), 3);
});

test('Under on a hat shelf: a rail for hangers, hooks, or nothing; the brackets end higher with nothing', () => {
  const spec = HAT_SHELF.grammar as FurnitureSpec;
  const of = (under?: string) => inside(HAT_SHELF, furnitureSpecWith(spec, { under: under as 'rail' }));
  const rail = of();
  const lowest = (s: ReturnType<typeof of>) => Math.min(...s.map((b) => b.z));
  // The rail runs along the shelf at its foot, far enough out for a coat on a hanger.
  assert.ok(rail.some((b) => b.z === 0 && b.w > HAT_SHELF.dimensions.width * 0.7 && b.y >= 250));
  assert.ok(!of('hooks').some((b) => b.z === 0 && b.w > HAT_SHELF.dimensions.width * 0.7));
  assert.ok(lowest(of('none')) > 0);
  assert.equal(of('nonsense').length, rail.length);
});

test('Under on a bench: nothing, a shoe shelf, or drawers, and the plan from above stays the same', () => {
  const spec = BENCH.grammar as FurnitureSpec;
  const empty = inside(BENCH, spec);
  const shoes = inside(BENCH, furnitureSpecWith(spec, { under: 'shoes' }));
  const drawers = inside(BENCH, furnitureSpecWith(spec, { under: 'drawers' }));
  assert.equal(shoes.length, empty.length + 1);
  assert.ok(drawers.length > empty.length);
  // A hat shelf's rail is no choice for a bench.
  assert.equal(inside(BENCH, furnitureSpecWith(spec, { under: 'rail' })).length, empty.length);
  const plan = (s: FurnitureSpec) => JSON.stringify(furniturePlan(s, { w: 1200, d: 380 }));
  assert.equal(plan(furnitureSpecWith(spec, { under: 'drawers' })), plan(spec));
  assert.notEqual(
    JSON.stringify(furnitureElevation(furnitureSpecWith(spec, { under: 'shoes' }), { w: 1200, d: 450 })),
    JSON.stringify(furnitureElevation(spec, { w: 1200, d: 450 })),
  );
});

test('a dresser and a bedside table are loose furniture with drawers, on paper, not built in', () => {
  for (const def of [DRESSER, BEDSIDE_TABLE]) {
    assert.equal(surfaceOf(def.grammar), 'paper', def.id);
    const plan = planPrims(def.grammar!, { w: def.dimensions.width, d: def.dimensions.depth });
    assert.equal(plan[0].t === 'rect' && plan[0].fill, 'paper', def.id);
    assert.ok(elevationPrims(def.grammar!, { w: def.dimensions.width, d: def.dimensions.height }).length > 2, def.id);
  }
  // A kitchen cabinet stays toned.
  assert.equal(surfaceOf({ kind: 'cabinet' }), 'tone');
});

test('one card per sort: Soffa, Klädhängare, Skohylla and Spegel show once, their models by Modell', () => {
  const name = (_k: string, fallback: string) => fallback;
  const cards = ALL_OBJECTS.filter(isShelfCard).map((d) => d.id);
  const families: [string, string, string[]][] = [
    ['furniture_sofa_3', 'Soffa', ['furniture_sofa_2', 'furniture_sofa_corner']],
    ['furniture_hat_shelf', 'Klädhängare', ['furniture_hook_rail', 'furniture_coat_stand', 'furniture_hall_stand']],
    ['furniture_shoe_rack', 'Skohylla', ['furniture_shoe_cabinet']],
    ['plumbing_mirror', 'Spegel', ['plumbing_mirror_full', 'plumbing_mirror_lit']],
  ];
  for (const [card, family, others] of families) {
    assert.ok(cards.includes(card), card);
    assert.equal(shelfName(getUnifiedObjectById(card)!, name), family);
    for (const id of others) {
      assert.ok(!cards.includes(id), id);
      assert.equal(familyOf(id)?.models[0].defId, card, id);
    }
    // Every model brings its own size: a corner sofa is not a three-seater's footprint.
    for (const m of familyOf(card)!.models) assert.ok(m.sizeMM && m.heightMM, m.id);
  }
});

test('a card on two shelves is found once by the search', () => {
  const mirrors = ALL_OBJECTS.filter((o) => o.grammar?.kind === 'mirror');
  const categories = [
    { id: 'furniture', objects: [...ALL_OBJECTS.filter((o) => o.category === 'furniture'), ...mirrors] },
    { id: 'plumbing', objects: ALL_OBJECTS.filter((o) => o.category === 'plumbing') },
  ];
  const found = searchCategories(categories, 'spegel', (o) => ({ name: o.name })).flatMap((c) => c.objects.map((o) => o.id));
  assert.equal(found.length, new Set(found).size);
  assert.ok(found.includes('plumbing_mirror'));
});

test('Hallställ (Carl 18 dec: "stång för galgar under sig ... några krokar ... sko hylla längst ned"): all of it in one piece on the floor', () => {
  const { width: w, depth: d, height: h } = HALL_STAND.dimensions;
  const solids = inside(HALL_STAND, HALL_STAND.grammar as FurnitureSpec);
  const long = (b: (typeof solids)[number]) => b.w > w * 0.8;
  // Standing: it reaches the floor, and nothing hangs it on a wall.
  assert.equal(HALL_STAND.wallBehavior.defaultElevationMM ?? 0, 0);
  assert.ok(solids.some((b) => b.z === 0));
  // The hat shelf at the top, the rail for hangers under it, shoes low.
  assert.ok(solids.filter((b) => long(b) && b.z + b.h >= h - 1).length >= 3);
  assert.ok(solids.some((b) => long(b) && b.z > h - 400 && b.z < h - 150 && b.y > d * 0.3 && b.y < d * 0.7));
  assert.ok(solids.filter((b) => long(b) && b.z < 400).length >= 3);
  // Hooks: short thin uprights hanging from the front of the shelf.
  assert.ok(solids.filter((b) => b.w < 20 && b.h > 100 && b.h < 300 && b.y > d * 0.8).length >= 2);
});
