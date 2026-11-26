/**
 * Möbelläget's geometry, tried on Carl's nightstand (23 nov): 400 × 300 × 550
 * in 18 mm oak, the top over everything, a shelf between the sides at 169 and a
 * rail under the top at the back, its back to the bedroom wall, the bed beside.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FloorMapShape } from '@/components/floormap/types';
import {
  boardRole,
  boxOf,
  defaultTurn,
  frameOf,
  gapsAround,
  hiddenIds,
  moveBox,
  placeUpdates,
  project,
  resizeUpdates,
  roomBoxes,
  snapMove,
} from '@/components/floormap/furniture/furnitureGeometry';

const U = 0.1; // world units per mm

function board(id: string, cx: number, cy: number, w: number, d: number, h: number, bottom: number, extra: Partial<FloorMapShape> = {}): FloorMapShape {
  return {
    id,
    type: 'freehand',
    coordinates: { points: [] },
    rotation: 0,
    groupId: 'g',
    metadata: {
      isUnifiedObject: true,
      unifiedObjectId: 'custom_box',
      placementX: cx * U,
      placementY: cy * U,
      customWidthMM: w,
      customDepthMM: d,
      elevationHeight: h,
      elevationBottom: bottom,
    },
    ...extra,
  } as unknown as FloorMapShape;
}

const wall = (id: string, x1: number, y1: number, x2: number, y2: number) =>
  ({ id, type: 'wall', coordinates: { x1: x1 * U, y1: y1 * U, x2: x2 * U, y2: y2 * U }, thicknessMM: 100 }) as unknown as FloorMapShape;

// Centred on the origin; the back is y = −150 (the plan's up), the front y = +150.
const top = board('top', 0, 0, 400, 300, 18, 532);
const sideL = board('sideL', -191, 0, 18, 300, 532, 0);
const sideR = board('sideR', 191, 0, 18, 300, 532, 0);
const shelf = board('shelf', 0, 0, 364, 300, 18, 169);
const rail = board('rail', 0, -141, 364, 18, 80, 452);
const stand = [top, sideL, sideR, shelf, rail];
const f = frameOf(0);
const boxes = stand.map((s) => boxOf(s, f)!);
const box = (id: string) => boxes.find((b) => b.id === id)!;
const rounded = (b: ReturnType<typeof box>) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, typeof v === 'number' ? Math.round(v * 1000) / 1000 + 0 : v]));

test('each board is a box in the furniture frame, mm from the floor', () => {
  assert.deepEqual(rounded(box('top')), { id: 'top', a0: -200, a1: 200, b0: -150, b1: 150, z0: 532, z1: 550 });
  assert.deepEqual(rounded(box('rail')), { id: 'rail', a0: -182, a1: 182, b0: -150, b1: -132, z0: 452, z1: 532 });
});

test('the front is the side whose back stands nearest a wall', () => {
  assert.equal(defaultTurn(stand, [wall('behind', -2000, -200, 2000, -200)]), 0);
  // A wall to the right: a quarter turn, so the back is the right side.
  assert.equal(defaultTurn(stand, [wall('right', 250, -2000, 250, 2000)]), 1);
  assert.equal(defaultTurn(stand, []), 0);
});

test('from the side, the shelf, the rail and the far side are behind the near side, dashed', () => {
  const hidden = hiddenIds(boxes.map((b) => project(b, 'side')));
  assert.deepEqual([...hidden].sort(), ['rail', 'shelf', 'sideL']);
  // From the front nothing is behind anything: the rail sits between the sides, under the top.
  assert.equal(hiddenIds(boxes.map((b) => project(b, 'front'))).size, 0);
});

test('a dragged shelf fastens to the side it nears, and never sinks through the floor', () => {
  const others = boxes.filter((b) => b.id !== 'shelf').map((b) => project(b, 'front'));
  const s = snapMove(project(box('shelf'), 'front'), others, 'front', 6, 0, 10);
  assert.ok(Math.abs(s.dx) < 1e-9); // its end was on the side's inner face; 6 mm out it lands back on it
  assert.deepEqual(s.guides, [{ axis: 'x', at: 182 }]);
  const down = snapMove(project(box('shelf'), 'front'), others, 'front', 0, 500, 10);
  assert.equal(down.dy, 169); // to the floor and no further
});

test('the gaps around the shelf are numbers: none to the sides, 169 to the floor, 265 up to the rail', () => {
  const p = project(box('shelf'), 'front');
  const gaps = gapsAround(p, boxes.filter((b) => b.id !== 'shelf').map((b) => project(b, 'front')), 'front');
  assert.deepEqual(gaps.map((g) => [g.axis, Math.round(g.mm)]), [['y', 169], ['y', 265]]);
});

test('moving a board up writes its height; moving it sideways moves its plan centre', () => {
  const up = placeUpdates(shelf, box('shelf'), moveBox(box('shelf'), 'front', 0, -10), f)!;
  assert.equal(up.metadata?.elevationBottom, 179);
  assert.equal(up.coordinates, undefined);
  const left = placeUpdates(shelf, box('shelf'), moveBox(box('shelf'), 'front', -5, 0), f)!;
  assert.ok(Math.abs((left.metadata?.placementX as number) - -0.5) < 1e-9);
  assert.equal(left.metadata?.elevationBottom, 169);
  assert.equal(left.metadata?.customWidthMM, 364);
});

test('a longer top grows to the right: its left end stays', () => {
  const up = resizeUpdates(top, { width: 450 }, stand, f)!;
  assert.equal(up.metadata?.customWidthMM, 450);
  assert.ok(Math.abs((up.metadata?.placementX as number) - 2.5) < 1e-9);
});

test('a board is named by where it sits', () => {
  assert.deepEqual(
    boxes.map((b) => boardRole(b, boxes)),
    ['top', 'side', 'side', 'shelf', 'rail']
  );
});

test('the room around is the bed beside it and the wall behind, not the sofa across the room', () => {
  const bed = { ...board('bed', -1250, 800, 1600, 2000, 550, 0), groupId: undefined } as FloorMapShape;
  const sofa = { ...board('sofa', 4000, 0, 2000, 900, 800, 0), groupId: undefined } as FloorMapShape;
  const room = roomBoxes([...stand, bed, sofa, wall('behind', -5000, -200, 5000, -200)], stand, f);
  assert.deepEqual(room.things.map((b) => b.id), ['bed']);
  assert.equal(room.walls.length, 1);
  assert.equal(room.walls[0].a1 - room.walls[0].a0, 400 + 2 * 700); // cut to the margin
});
