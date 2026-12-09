/**
 * A face two rooms share (the bar of a T, Carl 27 okt): a band per room. The long wall between the
 * corridor and the bath, with a wall standing on its bath side splitting bath from WC.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { faceRooms, sideFinish, sidesPaintLine, withSideFinish } from '@/components/floormap/editor/geometry/wallSides';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });

const wall = (id: string, x1: number, y1: number, x2: number, y2: number) =>
  ({ id, type: 'wall', planId: 'p', thicknessMM: 100, heightMM: 2400, coordinates: { x1: x1 * K, y1: y1 * K, x2: x2 * K, y2: y2 * K } }) as unknown as FloorMapShape;
const room = (id: string, name: string, pts: [number, number][]) =>
  ({ id, type: 'room', planId: 'p', name, coordinates: { points: pts.map(([x, y]) => ({ x: x * K, y: y * K })) } }) as unknown as FloorMapShape;

// The bar runs along y = 0 from x 0 to 4000; front (normal -uy, ux = (0, 1)) is y > 0.
const bar = wall('bar', 0, 0, 4000, 0);
const stem = wall('stem', 2500, 0, 2500, 2000);
const bath = room('bath', 'Badrum', [[50, 50], [2450, 50], [2450, 2000], [50, 2000]]);
const wc = room('wc', 'WC', [[2550, 50], [3950, 50], [3950, 2000], [2550, 2000]]);
const hall = room('hall', 'Korridor', [[0, -50], [4000, -50], [4000, -1500], [0, -1500]]);
const shapes = [bar, stem, bath, wc, hall];

test('the bar of a T has a part per room on the side the stem stands on, one on the other', () => {
  const front = faceRooms(bar, 'front', shapes, 'p');
  assert.deepEqual(front.map((f) => f.room.id), ['bath', 'wc']);
  assert.ok(Math.abs(front[0].to - 0.625) < 0.03, 'bath ends at the stem');
  assert.deepEqual(faceRooms(bar, 'back', shapes, 'p').map((f) => f.room.id), ['hall']);
});

test('tile to 2 050 in the bath only: the WC keeps the face\'s paint, the corridor side is untouched', () => {
  const painted = { ...bar, sides: withSideFinish(bar, 'front', { color: '#ffffff' }) } as FloorMapShape;
  const tiled = { ...painted, sides: withSideFinish(painted, 'front', { lower: { material: 'tile', heightMM: 2050 } }, 'bath') } as FloorMapShape;
  assert.equal(sideFinish(tiled, 'front', 'bath')?.lower?.heightMM, 2050);
  assert.equal(sideFinish(tiled, 'front', 'bath')?.color, '#ffffff', 'the room starts from the face\'s finish');
  assert.equal(sideFinish(tiled, 'front', 'wc')?.lower, undefined);
  assert.equal(sideFinish(tiled, 'front', 'wc')?.color, '#ffffff');
  assert.equal(sideFinish(tiled, 'front')?.byRoom, undefined, 'the face read whole has no parts in it');
  assert.equal(tiled.sides?.back, undefined);
});

test('taking the room\'s band away again leaves no empty part behind', () => {
  const tiled = { ...bar, sides: withSideFinish(bar, 'front', { lower: { material: 'tile', heightMM: 2050 } }, 'bath') } as FloorMapShape;
  const plain = { ...tiled, sides: withSideFinish(tiled, 'front', { lower: null }, 'bath') } as FloorMapShape;
  assert.equal(plain.sides?.front, undefined);
});

test('a paint code given to one room\'s part is in the wall\'s colour line', () => {
  const sides = withSideFinish(bar, 'front', { paint: { system: 'ncs', code: 'S 0502-Y' } as never }, 'wc');
  assert.ok(sidesPaintLine(sides)?.includes('0502'));
});

test('a click picks the room\'s part of the face, the corridor side is the whole face (dom 9 dec D2)', async () => {
  const { faceSpanAt } = await import('@/components/floormap/3d/wallFace');
  const inBath = faceSpanAt(bar, 'front', 0.3, shapes, 'p');
  assert.equal(inBath.room?.id, 'bath');
  // The part is the room's inside, from its own corners (kodgranskning 9 dec), not 100 mm steps: 50 → 2 450 = 2 400 mm.
  assert.ok(Math.abs(inBath.from * 4000 - 50) < 1, `the bath's part starts at its corner, ${inBath.from * 4000}`);
  assert.ok(Math.abs(inBath.to * 4000 - 2450) < 1, `the bath's part ends at the stem's face, ${inBath.to * 4000}`);
  const inWc = faceSpanAt(bar, 'front', 0.8, shapes, 'p');
  assert.equal(inWc.room?.id, 'wc');
  assert.ok(Math.abs(inWc.from * 4000 - 2550) < 1 && Math.abs(inWc.to * 4000 - 3950) < 1, 'the WC\'s part runs from the stem\'s face to its corner');
  const corridor = faceSpanAt(bar, 'back', 0.8, shapes, 'p');
  assert.deepEqual([corridor.room?.id, corridor.from, corridor.to], ['hall', 0, 1]);
});

test('a click in the plan reads the room at the click, not at the wall\'s midpoint (9 dec)', async () => {
  const { wallFaceAtPoint, faceRoomAt } = await import('@/components/floormap/3d/wallFace');
  const roomAt = (x: number, y: number) => {
    const f = wallFaceAtPoint(bar, { x: x * K, y: y * K }, shapes, 'p')!;
    return faceRoomAt(bar, f.side, f.t, shapes, 'p').room?.id;
  };
  assert.equal(roomAt(1000, 10), 'bath', 'the bath half of the bar, front side');
  assert.equal(roomAt(3500, 10), 'wc', 'the WC half: the midpoint (2 000) would say bath');
  assert.equal(roomAt(3500, -10), 'hall', 'the corridor side');
  // An outside wall: a click on its outer half means the room inside.
  const outer = wall('outer', 0, 2000, 4000, 2000);
  const f = wallFaceAtPoint(outer, { x: 1000 * K, y: 2010 * K }, shapes, 'p')!;
  assert.equal(faceRoomAt(outer, f.side, f.t, shapes, 'p').room?.id, 'bath');
});

test('a face\'s colour in a room: the room\'s part, else the face\'s own, else the room\'s wall colour (en sanning per sak)', async () => {
  const { wallFaceColor } = await import('@/components/floormap/editor/geometry/wallSides');
  const painted = { ...bar, sides: withSideFinish(bar, 'front', { color: '#ffffff' }) } as FloorMapShape;
  const parted = { ...painted, sides: withSideFinish(painted, 'front', { color: '#aa0000' }, 'bath') } as FloorMapShape;
  const bathRoom = { ...bath, wallSurfaceColor: '#00aa00' } as FloorMapShape;
  const wcRoom = { ...wc, wallSurfaceColor: '#0000aa' } as FloorMapShape;
  assert.equal(wallFaceColor(parted, 'front', bathRoom), '#aa0000', 'the bath\'s part');
  assert.equal(wallFaceColor(parted, 'front', wcRoom), '#ffffff', 'the face\'s own in the WC');
  assert.equal(wallFaceColor(bar, 'front', wcRoom), '#0000aa', 'the room\'s wall colour');
});
