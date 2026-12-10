/**
 * An opening's gaps read from the inside corner of the face you see, not the centre line (dom 3 dec § 2.4: what a tape
 * measure reads). A 4 000 mm wall between two 100 mm walls is 3 900 inside; a door typed 500 from the inside corner sits
 * 550 from the centre line's end.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { openingGaps, sideSeenFrom, slideOpeningTo } from '@/components/floormap/editor/geometry/openingResize';
import type { FloorMapShape } from '@/components/floormap/types';

const PPM = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: PPM } });

const wall = (id: string, x1: number, y1: number, x2: number, y2: number) =>
  ({ id, type: 'wall', coordinates: { x1: x1 * PPM, y1: y1 * PPM, x2: x2 * PPM, y2: y2 * PPM }, thicknessMM: 100 }) as FloorMapShape;
// A room 4 000 × 3 000 (centre lines), drawn clockwise on screen; the north wall runs west to east.
const north = wall('n', 0, 0, 4000, 0);
const walls = [north, wall('e', 4000, 0, 4000, 3000), wall('s', 4000, 3000, 0, 3000), wall('w', 0, 3000, 0, 0)];
const door = (centreMM: number) =>
  ({ id: 'd', type: 'opening', openingKind: 'door', parentWallId: 'n', positionOnWall: centreMM / 4000, coordinates: { x1: 0, y1: 0, x2: 0, y2: 0 }, metadata: { widthMM: 900 } }) as FloorMapShape;

const inside = { side: sideSeenFrom(north, { x: 2000 * PPM, y: 1500 * PPM }), walls };

test('seen from inside the room, the gaps run from the inside corners', () => {
  const g = openingGaps(door(1000), north, inside)!;
  assert.equal(Math.round(g.startMM), 1000 - 450 - 50);
  assert.equal(Math.round(g.lengthMM), 3900);
  assert.equal(Math.round(g.startMM + g.widthMM + g.endMM), 3900);
});

test('without a face the gaps are from the centre line, as before', () => {
  const g = openingGaps(door(1000), north)!;
  assert.equal(Math.round(g.startMM), 550);
  assert.equal(Math.round(g.lengthMM), 4000);
});

test('typed 500 from the inside corner: the door sits 500 from it', () => {
  const t = slideOpeningTo(door(1000), north, 500, false, inside)!;
  assert.equal(Math.round(openingGaps({ ...door(1000), positionOnWall: t }, north, inside)!.startMM), 500);
});

test('seen from outside, the face runs past the corner and the gap is read from the end', () => {
  const outside = { side: sideSeenFrom(north, { x: 2000 * PPM, y: -1000 * PPM }), walls };
  assert.notEqual(outside.side, inside.side);
  assert.equal(Math.round(openingGaps(door(1000), north, outside)!.startMM), 550);
});

test("the plan's guides run from the inside corners, the gap written on each", async () => {
  const { openingFaceGuides } = await import('@/components/floormap/editor/geometry/openingResize');
  const [start, end] = openingFaceGuides(door(1000), north, inside);
  assert.equal(Math.round(start.from.x / PPM), 50);
  assert.equal(Math.round(end.to.x / PPM), 3950);
  assert.match(start.distanceLabel, /500/);
  assert.match(end.distanceLabel, /2[\s ]?500/);
});

// Carl 10 dec: a window in a long wall shared by several rooms measured through the room's own walls.
test('a wall meeting the face along the way stops the gap at its inside, on that side only', () => {
  const long = wall('long', 0, 0, 8000, 0);
  const tee = wall('tee', 4000, 0, 4000, 3000); // meets the long wall's south face (screen down) at 4 000
  const face = { side: sideSeenFrom(long, { x: 2000 * PPM, y: 1500 * PPM }), walls: [long, tee] };
  const window_ = { ...door(0), parentWallId: 'long', positionOnWall: 2000 / 8000 } as FloorMapShape;
  const g = openingGaps(window_, long, face)!;
  assert.equal(Math.round(g.startMM), 2000 - 450);
  assert.equal(Math.round(g.endMM), 4000 - 50 - 2450);
  const other = { side: sideSeenFrom(long, { x: 2000 * PPM, y: -1500 * PPM }), walls: [long, tee] };
  assert.equal(Math.round(openingGaps(window_, long, other)!.endMM), 8000 - 2450);
});
