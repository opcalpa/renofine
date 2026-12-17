/**
 * What makes a room lived in (Carl 16 dec): books on the shelves (Böcker, a choice on the shelf), plants as models of one card,
 * the common kinds of art, and the built-in bookcase whose boxes follow its size.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { modelOf, searchedModel } from '@/components/floormap/objectLibrary/modelFamilies';
import { ART_MOTIFS, PLANT_KINDS } from '@/components/floormap/objectLibrary/grammar/types';
import { furnitureElevation, furniturePlan, furnitureSolids, furnitureSpecWith, shelfBookRows } from '@/components/floormap/objectLibrary/grammar/furnitureRules';
import { booksAlong, builtinLayout } from '@/components/floormap/objectLibrary/grammar/decorRules';
import { hasBooks, holdsBooks, setBooks, wallShelfBooks } from '@/components/floormap/editor/objects/shelfBooks';
import { objectGrammarContext } from '@/components/floormap/editor/objects/objectModel';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });
const thing = (def: string, meta: Record<string, unknown> = {}) =>
  ({ id: 's', type: 'freehand', coordinates: { points: [] }, metadata: { isUnifiedObject: true, unifiedObjectId: def, placementX: 200, placementY: 200, ...meta } }) as unknown as FloorMapShape;

test('books fill their row, the same every time, never two alike side by side', () => {
  const a = booksAlong(760, 240, 200);
  assert.deepEqual(a, booksAlong(760, 240, 200));
  const end = a[a.length - 1];
  assert.ok(end.x + end.w <= 760 && end.x + end.w > 700, `row ends at ${end.x + end.w}`);
  for (let i = 1; i < a.length; i++) assert.notEqual(a[i].color, a[i - 1].color);
  assert.ok(a.every((b) => b.h <= 240 && b.h >= 240 * 0.72));
});

test('a bookcase with Böcker draws a row on every shelf and its floor, inside its sides; without, none', () => {
  const shelf = thing('furniture_bookshelf', { books: true });
  assert.ok(holdsBooks(shelf));
  const spec = furnitureSpecWith({ kind: 'shelf' } as const, objectGrammarContext(shelf));
  const rows = shelfBookRows(spec, 800, 2000);
  // 2 000 mm high: four shelves and the floor.
  assert.equal(rows.length, 5);
  for (const r of rows) {
    assert.ok(r.wide <= 800 - 2 * 20 && r.wide > 700, `width ${r.wide}`);
    assert.ok(r.tall <= 320 && r.tall >= 120);
  }
  for (let i = 1; i < rows.length; i++) assert.ok(rows[i].z - rows[i - 1].z >= 300, 'rows stand on different shelves');
  assert.deepEqual(shelfBookRows({ kind: 'shelf' }, 800, 2000), []);
  // In 3D the books are part of the bookcase, inside its size, and keep their covers when it is painted.
  const empty = furnitureSolids({ kind: 'shelf' }, { w: 800, d: 300, h: 2000 }) ?? [];
  const full = furnitureSolids(spec, { w: 800, d: 300, h: 2000 }) ?? [];
  const books = full.slice(empty.length);
  assert.ok(books.length > 50 && books.every((b) => b.ownColor && b.x >= 0 && b.x + b.w <= 800 && b.y + b.d <= 300 && b.z + b.h <= 2000));
  // The wall view draws them too, and two shelves never look copied.
  assert.ok(furnitureElevation(spec, { w: 800, d: 2000 }).length > furnitureElevation({ kind: 'shelf' }, { w: 800, d: 2000 }).length + 50);
  assert.notDeepEqual(booksAlong(760, 240, 200, 1).map((b) => b.color), booksAlong(760, 240, 200, 2).map((b) => b.color));
});

test('books fit the shelf they stand on: low books on a low shelf, tall in a tall one, a few in a narrow box', () => {
  const low = shelfBookRows({ kind: 'shelf', shelves: 4, books: true }, 800, 700);
  assert.equal(low.length, 5, 'every shelf of a low bookcase gets books');
  for (const r of low) assert.ok(r.tall < 120 && r.tall >= 60, `tall ${r.tall}`);
  const tall = shelfBookRows({ kind: 'shelf', shelves: 1, books: true }, 800, 1000);
  for (const r of tall) assert.ok(r.tall > 240 && r.tall <= 320, `tall ${r.tall}`);
  const narrow = shelfBookRows({ kind: 'shelf', books: true }, 120, 2000);
  assert.ok(narrow.length > 0 && narrow.every((r) => r.wide < 120));
  const few = booksAlong(narrow[0].wide, narrow[0].tall, 200);
  assert.ok(few.length >= 2 && few.length <= 4, `${few.length} books`);
});

test('Böcker on a bookcase is a choice on it, one undo step each way', () => {
  useFloorMapStore.setState({ shapes: [thing('furniture_bookshelf')] });
  const get = () => useFloorMapStore.getState().shapes[0];
  assert.equal(hasBooks(get(), useFloorMapStore.getState().shapes), false);
  setBooks(get(), true, useFloorMapStore.getState().shapes);
  assert.equal(hasBooks(get(), useFloorMapStore.getState().shapes), true);
  setBooks(get(), false, useFloorMapStore.getState().shapes);
  assert.equal(get().metadata?.books, undefined);
});

test('a wall shelf gets one row on top, with board left free at both ends', () => {
  const row = wallShelfBooks(thing('board_shelf'))!;
  assert.ok(row.width < 800 - 2 * 60 + 1, `width ${row.width}`);
  assert.equal(row.bottom, 1200 + 18);
  // Centred along the shelf, pushed to the back.
  assert.ok(Math.abs(row.center.x - 200) < 0.01);
});

test('a sofa holds no books', () => {
  assert.equal(holdsBooks(thing('furniture_sofa_3')), false);
  assert.equal(wallShelfBooks(thing('furniture_sofa_3')), null);
});

test('a plant is one card with six models, told apart by its species and found by name', () => {
  assert.equal(modelOf('decor_plant', {})?.id, 'plant-monstera');
  assert.equal(modelOf('decor_plant', { plant: 'snake' })?.id, 'plant-snake');
  assert.equal(searchedModel('decor_plant', 'svärmor')?.id, 'plant-snake');
  for (const plant of PLANT_KINDS) {
    const spec = { kind: 'plant' as const, plant };
    assert.ok(furniturePlan(spec, { w: 600, d: 600 }).length > 1, plant);
    assert.ok(furnitureElevation(spec, { w: 600, h: 1200 }).length > 1, plant);
    const solids = furnitureSolids(spec, { w: 600, d: 600, h: 1200 }) ?? [];
    assert.ok(solids.some((s) => s.color && s.round), `${plant}: a pot`);
    assert.ok(solids.every((s) => s.z + s.h <= 1200 + 1), `${plant}: inside its height`);
  }
});

test('every kind of art is a picture of its own', () => {
  const drawn = ART_MOTIFS.map((motif) => JSON.stringify(furnitureElevation({ kind: 'artwork' }, { w: 600, h: 800 }, undefined, false, motif)));
  assert.equal(new Set(drawn).size, ART_MOTIFS.length);
});

test('a built-in bookcase: the boxes follow its size, the base cupboards take their height', () => {
  const wide = builtinLayout(2400, 2400);
  const narrow = builtinLayout(1200, 2400);
  assert.ok(wide.cols.length > narrow.cols.length);
  for (const c of wide.cols) assert.ok(Math.abs(c.w - 400) < 60, `box ${c.w}`);
  const based = builtinLayout(2400, 2400, undefined, 800);
  assert.ok(based.rows.length < wide.rows.length);
  assert.ok(based.rows[0].z >= 800);
  const solids = furnitureSolids({ kind: 'builtin', baseMM: 800 }, { w: 2400, d: 350, h: 2400 }) ?? [];
  assert.ok(solids.every((s) => s.x >= 0 && s.x + s.w <= 2400 + 0.01 && s.z + s.h <= 2400 + 0.01));
  // Books go in the boxes of a built-in bookcase too, some boxes left open.
  const rows = shelfBookRows({ kind: 'builtin', books: true }, 2400, 2400);
  const boxes = wide.cols.length * wide.rows.length;
  assert.ok(rows.length > boxes / 2 && rows.length < boxes, `${rows.length} of ${boxes}`);
});

test('a built-in bookcase with a desk, a TV or a passage: open there, the boxes go on round it', () => {
  const desk = builtinLayout(3600, 2500, undefined, 800, true, [{ kind: 'desk', at: 1800, width: 1200 }]);
  const n = desk.niches[0];
  assert.equal(n.c1 - n.c0 + 1, 3, 'a 1 200 desk takes three 400 boxes');
  assert.equal(n.z0, 0);
  assert.ok(n.z1 >= 1440);
  const deskSolids = furnitureSolids({ kind: 'builtin', baseMM: 800, niches: [{ kind: 'desk', at: 1800, width: 1200 }] }, { w: 3600, d: 350, h: 2500 })!;
  assert.ok(deskSolids.some((b) => Math.abs(b.z + b.h - 740) < 1 && b.w > 1000), 'a desk top at 740');
  assert.ok(!deskSolids.some((b) => b.z === 0 && b.h === 800 && b.x <= n.x && b.x + b.w >= n.x + n.w), 'no cupboard under the desk');
  const tv = builtinLayout(3600, 2500, undefined, 800, true, [{ kind: 'tv', at: 1800, width: 1400 }]).niches[0];
  assert.ok(tv.z0 >= 790 && tv.z1 - tv.z0 > 700, `tv ${tv.z0}–${tv.z1}`);
  const pass = furnitureSolids({ kind: 'builtin', niches: [{ kind: 'pass', at: 1000, width: 1000, heightMM: 2180 }] }, { w: 3600, d: 350, h: 2500 })!;
  // Nothing stands in the passage below the door's top: one walks through.
  const inPass = pass.filter((b) => b.x < 1000 + 300 && b.x + b.w > 1000 - 300 && b.z < 2100 && b.z + b.h > 100);
  assert.deepEqual(inPass, []);
  // And books never go into a niche.
  const rows = shelfBookRows({ kind: 'builtin', books: true, baseMM: 800, niches: [{ kind: 'tv', at: 1800, width: 1400 }] }, 3600, 2500);
  assert.ok(rows.every((r) => r.left + r.wide < tv.x + 1 || r.left > tv.x + tv.w - 1 || r.z + r.tall < tv.z0 + 20 || r.z > tv.z1 - 1));
});
