/**
 * guest-can-draw steg 7 / F205: the rooms a visitor gave the guide wait in the planner's one draft
 * key, and are drawn with the inside she typed, beside anything she drew before, never twice.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { draftRoomLoops } from '@/components/floormap/editor/sync/draftRooms';
import { isOwnSheet, queueDraftRooms, readDemoDraft, writeDemoDraft } from '@/components/floormap/editor/sync/demoDraft';
import { guestRoomsToDraft } from '@/lib/guestDraftRooms';

const store = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
};

test('a typed 2,4 × 1,8 m room is 2 400 × 1 800 inside, the centre lines one wall further out', () => {
  const [loop] = draftRoomLoops([{ name: 'Badrum', widthMm: 2400, depthMm: 1800 }], 150, { names: [], bounds: null });
  assert.equal(loop.name, 'Badrum');
  assert.deepEqual(loop.corners, [
    { x: 0, y: 0 },
    { x: 2550, y: 0 },
    { x: 2550, y: 1950 },
    { x: 0, y: 1950 },
  ]);
});

test('rooms already drawn by that name are not drawn again, the rest go beside the drawing', () => {
  const loops = draftRoomLoops(
    [
      { name: 'Badrum', widthMm: 2400, depthMm: 1800 },
      { name: 'Kök', widthMm: 3000, depthMm: 2000 },
      { name: 'kök ', widthMm: 3000, depthMm: 2000 },
    ],
    100,
    { names: ['badrum'], bounds: { minX: -500, maxX: 4000, minY: 200 } },
  );
  assert.equal(loops.length, 1);
  assert.equal(loops[0].name, 'Kök');
  assert.deepEqual(loops[0].corners[0], { x: 5000, y: 200 });
});

test('the guide’s measures win; an area alone gives a 4:3 room; nothing gives nothing', () => {
  assert.deepEqual(
    guestRoomsToDraft([
      { name: 'Badrum', width_mm: 2400, height_mm: 1800, area_sqm: 4.3 },
      { name: 'Hall', width_mm: null, height_mm: null, area_sqm: 12 },
      { name: 'Förråd', width_mm: null, height_mm: null, area_sqm: null },
    ]),
    [
      { name: 'Badrum', widthMm: 2400, depthMm: 1800 },
      { name: 'Hall', widthMm: 4000, depthMm: 3000 },
    ],
  );
});

test('queued rooms open on any plan the first time, and keep what was drawn before', () => {
  store.clear();
  queueDraftRooms([{ name: 'Badrum', widthMm: 2400, depthMm: 1800 }]);
  const fresh = readDemoDraft('plan-a');
  assert.ok(fresh);
  assert.equal(fresh.planId, null);
  assert.equal(fresh.shapes.length, 0);
  assert.equal(fresh.rooms?.[0].name, 'Badrum');

  store.set('rf:planner-draft:v1', JSON.stringify({ planId: 'plan-a', savedAt: 'x', shapes: [{ id: 'w1', type: 'wall' }] }));
  queueDraftRooms([{ name: 'Kök', widthMm: 3000, depthMm: 2000 }]);
  const kept = readDemoDraft('plan-a');
  assert.equal(kept?.shapes.length, 1);
  assert.equal(kept?.rooms?.[0].name, 'Kök');
  assert.equal(readDemoDraft('plan-b'), null);
});

test('her own sheet stays "own" after the planner first saves it to a plan; the demo drawn on never is', () => {
  store.clear();
  assert.equal(isOwnSheet(), false);
  queueDraftRooms([]);
  assert.equal(isOwnSheet(), true);
  writeDemoDraft('plan-a', []);
  assert.equal(readDemoDraft('plan-a')?.planId, 'plan-a');
  assert.equal(isOwnSheet(), true);

  store.set('rf:planner-draft:v1', JSON.stringify({ planId: 'plan-a', savedAt: 'x', shapes: [{ id: 'w1', type: 'wall' }] }));
  assert.equal(isOwnSheet(), false);
  queueDraftRooms([{ name: 'Kök', widthMm: 3000, depthMm: 2000 }]);
  assert.equal(isOwnSheet(), false);
});
