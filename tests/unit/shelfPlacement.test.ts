/**
 * Books onto shelves (Carl 17 dec: "klicka med böckerna direkt på ett hyllplan så landar dom där, även enklare att dra
 * upp ... böcker som råkat landa på golvet upp till ett hyllplan"): an open bookcase is its boards to the placement
 * rule, and in 3D a small thing is set down on the top the hand points at.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { clearBoxOf, clearanceOthers } from '@/components/floormap/editor/objects/objectClearance';
import { openPartBoxes } from '@/components/floormap/editor/objects/openParts';
import { settleMove, type MoveReach } from '@/components/floormap/editor/objects/settleMove';
import { setsDown, surfaceUnderRay } from '@/components/floormap/editor/objects/surfaceUnder';
import { shelfLevels } from '@/components/floormap/objectLibrary/grammar/furnitureRules';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });
const reach: MoveReach = { capture: 150 * K, release: 250 * K, edge: 60 * K, alongMm: 60 };
const thing = (id: string, def: string, xMM: number, yMM: number, meta: Record<string, unknown> = {}) =>
  ({ id, type: 'freehand', coordinates: { points: [] }, metadata: { isUnifiedObject: true, unifiedObjectId: def, placementX: xMM * K, placementY: yMM * K, rotation: 0, ...meta } }) as unknown as FloorMapShape;

// A bookcase 800 × 300 × 2 000 standing free at (2 000, 2 000), its front toward +y; books 400 × 200 × 240.
const shelf = thing('shelf', 'furniture_bookshelf', 2000, 2000);
const books = (x = 2000, y = 3000, meta: Record<string, unknown> = {}) => thing('books', 'decor_books', x, y, { customWidthMM: 400, customDepthMM: 200, elevationHeight: 240, ...meta });

test('an open bookcase is its boards: sides, top, floor, back and each shelf, all inside its box', () => {
  const parts = openPartBoxes(shelf)!;
  const box = clearBoxOf(shelf)!;
  assert.equal(parts.length, 5 + shelfLevels(800, 2000).length);
  for (const p of parts) assert.ok(p.minX >= box.minX - 1e-6 && p.maxX <= box.maxX + 1e-6 && p.minY >= box.minY - 1e-6 && p.maxY <= box.maxY + 1e-6 && p.top <= 2000 + 0.01);
  // The back board is at the back (−y), the front is open.
  const back = parts.find((p) => (p.maxY - p.minY) / K < 20 && p.top - p.bottom > 1000)!;
  assert.ok(back.minY - box.minY < 1e-6);
  assert.equal(openPartBoxes(thing('sofa', 'furniture_sofa_3', 0, 0)), null);
});

test('books pushed into the bookcase from the front go in and stand on its floor, not stopped against it', () => {
  const b = books();
  const s = settleMove({ shape: b, target: { x: 2000 * K, y: 1960 * K }, shapes: [shelf, b], planId: null, attached: false, free: false, reach });
  assert.equal(s.stoppedBy, undefined, 'not stopped against the bookcase');
  assert.ok(Math.abs(s.center.y / K - 1960) < 1, `centre at ${s.center.y / K}`);
  assert.ok(s.bottom !== undefined && s.bottom > 0 && s.bottom < 40, `stands on the floor board at ${s.bottom}`);
});

test('set down on a shelf: the books stand on it, inside the bookcase', () => {
  const b = books();
  const level = Math.max(...shelfLevels(800, 2000).filter((z) => z < 1400));
  const s = settleMove({ shape: b, target: { x: 2000 * K, y: 1980 * K }, shapes: [shelf, b], planId: null, attached: false, free: false, reach, standOn: level + 2 });
  assert.ok(Math.abs((s.bottom ?? 0) - (level + 2)) < 1, `bottom ${s.bottom}, shelf top ${level + 2}`);
  const out = s.center;
  assert.ok(Math.abs(out.x / K - 2000) < 5 && out.y / K > 1850 && out.y / K < 2150, `stays in the bookcase at ${out.x / K}, ${out.y / K}`);
});

test('set down where it cannot stand, it moves as before: nothing floats', () => {
  const b = books();
  const s = settleMove({ shape: b, target: { x: 4000 * K, y: 3000 * K }, shapes: [shelf, b], planId: null, attached: false, free: false, reach, standOn: 1200 });
  assert.ok(s.bottom === undefined || s.bottom === 0, `bottom ${s.bottom}`);
});

test('the hand pointing into a bookcase from the front finds the shelf under the spot it points at', () => {
  const b = books();
  const level = Math.max(...shelfLevels(800, 2000).filter((z) => z < 1400));
  // The eye 3 m in front at 1 600 mm, looking at the back board just over that shelf.
  const eye: [number, number, number] = [2000, 1600, 5000];
  const at: [number, number, number] = [2000, level + 60, 1860];
  const hit = surfaceUnderRay(eye, [at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]], b, [shelf, b])!;
  assert.ok(Math.abs(hit.top - (level + 2)) < 1, `top ${hit.top}, shelf ${level + 2}`);
  // Looking at the floor in front: the floor.
  const floor = surfaceUnderRay(eye, [0, -1600, -1000], b, [shelf, b])!;
  assert.equal(floor.top, 0);
});

test('only small things standing on something follow the surfaces: books yes, a chair or a lifted lamp no', () => {
  assert.ok(setsDown(books(), [shelf]));
  assert.equal(setsDown(thing('chair', 'furniture_chair', 0, 0), []), false);
  assert.equal(setsDown(books(5000, 5000, { elevationBottom: 900 }), [shelf]), false);
  // Books on a shelf of the bookcase still stand on something.
  const level = Math.max(...shelfLevels(800, 2000).filter((z) => z < 1400));
  assert.ok(setsDown(books(2000, 1980, { elevationBottom: level + 2 }), [shelf]));
  assert.ok(clearanceOthers(books(), [shelf]).length > 1);
});
