/**
 * What makes a room lived in (Carl 16 dec): books on the shelves ("Fyll med böcker"), plants as models of one card,
 * the common kinds of art, and the built-in bookcase whose boxes follow its size.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { modelOf, searchedModel } from '@/components/floormap/objectLibrary/modelFamilies';
import { ART_MOTIFS, PLANT_KINDS } from '@/components/floormap/objectLibrary/grammar/types';
import { furnitureElevation, furniturePlan, furnitureSolids } from '@/components/floormap/objectLibrary/grammar/furnitureRules';
import { booksAlong, builtinLayout } from '@/components/floormap/objectLibrary/grammar/decorRules';
import { bookRowsFor, holdsBooks } from '@/components/floormap/editor/objects/shelfBooks';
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

test('a bookcase gets a row of books on every shelf and its floor, inside its sides', () => {
  const shelf = thing('furniture_bookshelf');
  assert.ok(holdsBooks(shelf));
  const rows = bookRowsFor(shelf);
  // 2 000 mm high: four shelves and the floor.
  assert.equal(rows.length, 5);
  for (const r of rows) {
    assert.ok(r.width <= 800 - 2 * 20 && r.width > 700, `width ${r.width}`);
    assert.ok(r.height <= 240 && r.height >= 120);
  }
  const bottoms = rows.map((r) => r.bottom).sort((a, b) => a - b);
  for (let i = 1; i < bottoms.length; i++) assert.ok(bottoms[i] - bottoms[i - 1] >= 300, 'rows stand on different shelves');
});

test('a wall shelf gets one row on top, with board left free at both ends', () => {
  const board = thing('board_shelf');
  const [row, more] = bookRowsFor(board);
  assert.equal(more, undefined);
  assert.ok(row.width < 800 - 2 * 60 + 1, `width ${row.width}`);
  assert.equal(row.bottom, 1200 + 18);
  // Centred along the shelf, pushed to the back.
  assert.ok(Math.abs(row.center.x - 200) < 0.01);
});

test('a sofa holds no books', () => {
  assert.equal(holdsBooks(thing('furniture_sofa_3')), false);
  assert.deepEqual(bookRowsFor(thing('furniture_sofa_3')), []);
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
  const rows = bookRowsFor(thing('builtin_bookcase'));
  const boxes = wide.cols.length * wide.rows.length;
  assert.ok(rows.length > boxes / 2 && rows.length < boxes, `${rows.length} of ${boxes}`);
});
