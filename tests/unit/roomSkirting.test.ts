/**
 * Golvsockel per rum (BACKLOG skirting-as-room-surface): the length is the
 * room's walled outline minus doors, units standing on the floor and the
 * wall faces set to "no skirting here"; switched off, none is counted.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FloorMapShape } from '@/components/floormap/types';
import { worldFromWallRelative } from '@/components/floormap/editor/objects/objectModel';
import { roomTakeoff } from '@/components/floormap/editor/takeoff/roomTakeoff';
import { intervalsLength, skirtingOf, subtractIntervals } from '@/components/floormap/editor/geometry/roomSurfaces';
import { skirtingInView } from '@/components/floormap/elevation/skirting';
import { skirtingBoards } from '@/components/floormap/3d/utils/sceneSkirting';
import { ceilingSpecFields, skirtingSpecFields } from '@/components/floormap/editor/sync/roomSurfaceMirror';

const U = 0.1;

function wall(id: string, x1: number, y1: number, x2: number, y2: number, sides?: FloorMapShape['sides']): FloorMapShape {
  return { id, type: 'wall', coordinates: { x1: x1 * U, y1: y1 * U, x2: x2 * U, y2: y2 * U }, thicknessMM: 100, heightMM: 2500, sides } as FloorMapShape;
}
const rect = (x1: number, y1: number, x2: number, y2: number) =>
  [{ x: x1, y: y1 }, { x: x2, y: y1 }, { x: x2, y: y2 }, { x: x1, y: y2 }].map((p) => ({ x: p.x * U, y: p.y * U }));

const baseWalls = () => [wall('n', 0, 0, 4000, 0), wall('e', 4000, 0, 4000, 3000), wall('s', 4000, 3000, 0, 3000), wall('w', 0, 3000, 0, 0)];
const door = { id: 'door', type: 'opening', parentWallId: 's', openingKind: 'door', positionOnWall: 0.5, metadata: { widthMM: 900, heightMM: 2100 } } as unknown as FloorMapShape;

function base(host: FloorMapShape, from: number, width: number): FloorMapShape {
  const wallRelative = { wallId: host.id, distanceFromWallStart: from, perpendicularOffset: 50, width, depth: 600, height: 720, elevationBottom: 100 };
  const { center, rotation } = worldFromWallRelative(wallRelative, host)!;
  return {
    id: `base-${from}`, type: 'freehand', coordinates: { points: [center, { x: center.x + 1, y: center.y + 1 }] }, rotation, wallRelative,
    metadata: { isUnifiedObject: true, unifiedObjectId: 'base_cabinet', placementX: center.x, placementY: center.y, customWidthMM: width, customDepthMM: 600, elevationHeight: 720, elevationBottom: 100 },
  } as unknown as FloorMapShape;
}

const room = (skirting?: unknown) =>
  ({ id: 'r', type: 'room', name: 'Vardagsrum', coordinates: { points: rect(50, 50, 3950, 2950) }, metadata: skirting ? { skirting } : {} }) as unknown as FloorMapShape;

test('intervals: cuts that overlap and stick out are taken out once', () => {
  assert.deepEqual(subtractIntervals(0, 1000, [[-50, 100], [80, 300], [900, 1200]]), [[300, 900]]);
  assert.deepEqual(subtractIntervals(0, 1000, []), [[0, 1000]]);
  assert.deepEqual(subtractIntervals(0, 1000, [[0, 1000]]), []);
  assert.equal(intervalsLength([[0, 100], [200, 250]]), 150);
});

test('skirting runs round the room minus the door', () => {
  const t = roomTakeoff(room({ on: true, heightMM: 70, kind: 'smooth' }), [...baseWalls(), door], 2400);
  assert.equal(t.skirtingMm, 13600 - 900);
  const south = t.faces.find((f) => f.wallId === 's')!;
  assert.equal(south.skirtingRuns.length, 2);
  assert.equal(intervalsLength(south.skirtingRuns), 3900 - 900);
});

test('a face set to "no skirting here" is left out and counted apart', () => {
  const walls = baseWalls();
  const north = walls[0];
  // The room lies on the north wall's front (its normal points into the room).
  north.sides = { front: { noSkirting: true } };
  const t = roomTakeoff(room({ on: true, heightMM: 70, kind: 'smooth' }), [...walls, door], 2400);
  assert.equal(t.faces.find((f) => f.wallId === 'n')!.side, 'front');
  assert.equal(t.skirtingExceptMm, 3900);
  assert.equal(t.skirtingMm, 13600 - 900 - 3900);
  assert.deepEqual(t.faces.find((f) => f.wallId === 'n')!.skirtingRuns, []);
});

test('the other face of the wall does not count as this room\'s exception', () => {
  const walls = baseWalls();
  walls[0].sides = { back: { noSkirting: true } };
  const t = roomTakeoff(room({ on: true, heightMM: 70, kind: 'smooth' }), walls, 2400);
  assert.equal(t.skirtingExceptMm, 0);
  assert.equal(t.skirtingMm, 13600);
});

test('a cabinet run on the floor has its own plinth: the skirting stops at it, the exception is not counted twice', () => {
  const walls = baseWalls();
  const cabinets = [base(walls[0], 100, 600), base(walls[0], 700, 600)];
  const t = roomTakeoff(room({ on: true, heightMM: 70, kind: 'smooth' }), [...walls, ...cabinets], 2400);
  assert.equal(t.skirtingMm, 13600 - 1200);
  walls[0].sides = { front: { noSkirting: true } };
  const t2 = roomTakeoff(room({ on: true, heightMM: 70, kind: 'smooth' }), [...walls, ...cabinets], 2400);
  assert.equal(t2.skirtingExceptMm, 3900 - 1200);
  assert.equal(t2.skirtingMm, 13600 - 3900);
});

test('switched off, no skirting is counted; never chosen, it is estimated', () => {
  assert.equal(roomTakeoff(room({ on: false, heightMM: 70, kind: 'smooth' }), baseWalls(), 2400).skirtingMm, 0);
  assert.equal(roomTakeoff(room(), baseWalls(), 2400).skirtingMm, 13600);
  assert.equal(skirtingOf(room()), null);
  assert.equal(skirtingOf(room({ on: true, heightMM: 95 }))!.kind, 'smooth');
});

test('the wall view gets the runs along its own edge, even when the edge runs the other way than the wall', () => {
  const t = roomTakeoff(room({ on: true, heightMM: 70, kind: 'smooth' }), [...baseWalls(), door], 2400);
  // The south wall runs 4000 → 0; the room's edge along it is walked 50 → 3950 (left to right seen from inside).
  const edge = { start: { x: 3950 * U, y: 2950 * U }, end: { x: 50 * U, y: 2950 * U } };
  const runs = skirtingInView(t.faces, baseWalls(), ['s'], edge, U);
  assert.equal(runs.length, 2);
  assert.deepEqual(runs.map(([a, b]) => [Math.round(a), Math.round(b)]), [[0, 1500], [2400, 3900]]);
});

test('3D boards stand on the room side of the wall, as long as the runs', () => {
  const walls = baseWalls();
  const t = roomTakeoff(room({ on: true, heightMM: 70, kind: 'smooth' }), [...walls, door], 2400);
  const boards = skirtingBoards(t.faces, walls, { on: true, heightMM: 70, kind: 'smooth' }, U);
  assert.equal(Math.round(boards.reduce((n, b) => n + b.length, 0)), t.skirtingMm);
  // The north wall's board lies inside the room, against the face 50 mm in, plus half the board.
  const north = boards.find((b) => Math.abs(b.z - 56) < 1 && b.length > 3000);
  assert.ok(north, 'a board along the north face');
  assert.equal(north!.height, 70);
});

test('the rooms row gets readable skirting and ceiling fields; off reads "ingen"', () => {
  const on = skirtingSpecFields({ on: true, heightMM: 70, kind: 'smooth', color: '#f4f3ef', paint: { code: 'NCS S 0502-Y' }, link: 'https://example.com/list' });
  assert.equal(on.skirting_type, 'smooth');
  assert.equal(on.skirting_height_mm, 70);
  assert.equal(on.skirting_color, 'NCS S 0502-Y');
  assert.equal(on.skirting_link, 'https://example.com/list');
  assert.equal(skirtingSpecFields({ on: false, heightMM: 70, kind: 'smooth' }).skirting_type, 'ingen');
  const ceiling = ceilingSpecFields({ color: '#d4d4d0', finish: 'puts' });
  assert.equal(ceiling.color, '#d4d4d0');
  assert.equal(ceiling.material, 'puts');
});
