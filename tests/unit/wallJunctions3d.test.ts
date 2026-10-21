/**
 * planner-3d-wall-junction-flicker steg 2: where two walls meet in 3D, one of
 * them fills the junction and the other stops at its face — no two boxes
 * overlap, so no faces share a plane and nothing flickers.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wallEndShifts, type JunctionWall } from '@/components/floormap/3d/utils/wallJunctions';
import { buildWallRenderData } from '@/components/floormap/3d/utils/sceneModel';
import type { FloorMapShape } from '@/components/floormap/types';

const wall = (id: string, x1: number, y1: number, x2: number, y2: number, thickness = 200): JunctionWall => ({ id, x1, y1, x2, y2, thickness });
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.01, `${a} ≈ ${b}`);

test('T: the stub stops at the through wall’s face; the through wall is untouched', () => {
  const through = wall('a', 0, 0, 4000, 0);
  const stub = wall('b', 2000, 0, 2000, 3000, 100);
  const shifts = wallEndShifts([through, stub]);
  assert.equal(shifts.has('a'), false);
  near(shifts.get('b')!.start, 100);
  near(shifts.get('b')!.end, 0);
});

test('T: a through wall drawn as two pieces in a line still counts as through', () => {
  const left = wall('a1', 0, 0, 2000, 0);
  const right = wall('a2', 2000, 0, 4000, 0);
  const stub = wall('b', 2000, 3000, 2000, 0, 100);
  const shifts = wallEndShifts([left, right, stub]);
  assert.equal(shifts.has('a1'), false);
  assert.equal(shifts.has('a2'), false);
  near(shifts.get('b')!.end, 100);
});

test('L: the longer wall runs on to the corner’s outside, the shorter stops at its face', () => {
  const long = wall('long', 0, 0, 5000, 0);
  const short = wall('short', 0, 0, 0, 3000, 120);
  const shifts = wallEndShifts([long, short]);
  near(shifts.get('long')!.start, -60); // half the short wall's thickness, outward
  near(shifts.get('long')!.end, 0);
  near(shifts.get('short')!.start, 100); // half the long wall's thickness, inward
});

test('L: the end face filling the corner is painted like the outside face it continues, so no seam shows', () => {
  const shape = (w: JunctionWall, sides?: FloorMapShape['sides']) =>
    ({ id: w.id, type: 'wall', coordinates: { x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2 }, thicknessMM: w.thickness, heightMM: 2400, sides }) as FloorMapShape;
  const long = wall('long', 0, 0, 5000, 0);
  const short = wall('short', 0, 0, 0, 3000);
  // short's normal side (front) points to −x: the outside of this corner.
  assert.deepEqual(wallEndShifts([long, short]).get('long')!.startFace, { wallId: 'short', side: 'front' });
  const data = buildWallRenderData([shape(long), shape(short, { front: { color: '#aabbcc' } } as FloorMapShape['sides'])], [], []);
  assert.equal(data.get('long')!.startCap, '#aabbcc');
  assert.equal(data.get('long')!.endCap, undefined);
  assert.equal(data.get('short')!.startCap, undefined);
});

test('L: equal lengths are settled the same way from both walls', () => {
  const a = wall('a', 0, 0, 3000, 0);
  const b = wall('b', 0, 0, 0, 3000);
  const shifts = wallEndShifts([a, b]);
  near(shifts.get('a')!.start, -100);
  near(shifts.get('b')!.start, 100);
});

test('L drawn with ends already run to the outer faces: the corner is filled once', () => {
  const long = wall('long', -100, 0, 5000, 0);
  const short = wall('short', 0, -100, 0, 3000);
  const shifts = wallEndShifts([long, short]);
  assert.equal(shifts.has('long'), false);
  near(shifts.get('short')!.start, 200);
});

test('cross: two walls through each other are left alone', () => {
  const shifts = wallEndShifts([wall('a', 0, 0, 4000, 0), wall('b', 2000, -2000, 2000, 2000)]);
  assert.equal(shifts.size, 0);
});

test('a wall that only touches another’s face is left alone', () => {
  const shifts = wallEndShifts([wall('a', 0, 0, 4000, 0), wall('b', 2000, 100, 2000, 3000)]);
  assert.equal(shifts.size, 0);
});

test('a wall stopping short of another, or parallel beside it, is left alone', () => {
  assert.equal(wallEndShifts([wall('a', 0, 0, 4000, 0), wall('b', 2000, 400, 2000, 3000)]).size, 0);
  assert.equal(wallEndShifts([wall('a', 0, 0, 4000, 0), wall('b', 0, 150, 4000, 150)]).size, 0);
});

test('an oblique stub stops where its first corner reaches the face: no gap, none in the face', () => {
  const s = Math.SQRT1_2;
  const stub = wall('b', 2000, 0, 2000 + 3000 * s, 3000 * s, 100);
  const shift = wallEndShifts([wall('a', 0, 0, 4000, 0), stub]).get('b')!;
  // Corners at ±50 across the stub: one lies in the face (y = 100), the other still inside the wall.
  const ys = [shift.start * s + 50 * s, shift.start * s - 50 * s];
  near(Math.max(...ys), 100);
  assert.ok(Math.min(...ys) < 100 && Math.min(...ys) > -100);
});

test('the scene’s wall pieces follow the junction: the stub is shorter, the long wall fills the corner', () => {
  const shape = (w: JunctionWall) =>
    ({ id: w.id, type: 'wall', coordinates: { x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2 }, thicknessMM: w.thickness, heightMM: 2400 }) as FloorMapShape;
  const data = buildWallRenderData([shape(wall('long', 0, 0, 5000, 0)), shape(wall('short', 0, 0, 0, 3000))], [], []);
  assert.deepEqual(data.get('long')!.pieces, [{ start: -100, end: 5000, bottom: 0, top: 2400 }]);
  assert.deepEqual(data.get('short')!.pieces, [{ start: 100, end: 3000, bottom: 0, top: 2400 }]);
});
