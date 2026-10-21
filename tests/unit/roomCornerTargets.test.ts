/**
 * "Runda hörnet" from a room's right-click: the room's corners are the
 * roundable corners of its walls, each once, and the one nearest the click
 * is the one offered. A corner of a room next door is not this room's.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { nearestRoomCorner, roomCornerTargets } from '@/components/floormap/editor/geometry/wallCornerTargets';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ currentPlanId: 'p', scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });
const wall = (id: string, x1: number, y1: number, x2: number, y2: number) =>
  ({ id, type: 'wall', planId: 'p', thicknessMM: 100, coordinates: { x1: x1 * K, y1: y1 * K, x2: x2 * K, y2: y2 * K } }) as unknown as FloorMapShape;
const room = (id: string, pts: [number, number][]) =>
  ({ id, type: 'room', planId: 'p', coordinates: { points: pts.map(([x, y]) => ({ x: x * K, y: y * K })) } }) as unknown as FloorMapShape;

// A 4 000 × 3 000 room, walls 100 mm thick: its floor is the walls' insides.
const walls = [wall('t', 0, 0, 4000, 0), wall('r', 4000, 0, 4000, 3000), wall('b', 4000, 3000, 0, 3000), wall('l', 0, 3000, 0, 0)];
const living = room('living', [[50, 50], [3950, 50], [3950, 2950], [50, 2950]]);
// A second, free-standing L far to the right: its corner belongs to no room here.
const other = [wall('o1', 8000, 0, 9000, 0), wall('o2', 9000, 0, 9000, 1000)];

test('a room has its four corners, each once, and none of the room next door', () => {
  const targets = roomCornerTargets([...walls, ...other, living], 'p', living);
  assert.equal(targets.length, 4);
  const at = targets.map((c) => `${Math.round(c.at.x / K)},${Math.round(c.at.y / K)}`).sort();
  assert.deepEqual(at, ['0,0', '0,3000', '4000,0', '4000,3000']);
});

test('the corner nearest the right-click is the one offered, on a wall that carries it', () => {
  const corner = nearestRoomCorner([...walls, living], 'p', living, { x: 300 * K, y: 2700 * K });
  assert.ok(corner);
  assert.equal(Math.round(corner.at.x / K), 0);
  assert.equal(Math.round(corner.at.y / K), 3000);
  assert.ok(['b', 'l'].includes(corner.wallId));
  assert.equal(corner.radiusMM, 0);
});

test('a corner already rounded is still the room\'s, so "Ändra det rundade hörnet" is offered again', () => {
  const r = 1000;
  const rounded = [
    wall('t', 0, 0, 4000, 0),
    wall('r', 4000, 0, 4000, 3000),
    { ...wall('b', 4000, 3000, 0, 3000), metadata: { cornerRadiiMM: { end: r } } } as FloorMapShape,
    { ...wall('l', 0, 3000, 0, 0), metadata: { cornerRadiiMM: { start: r } } } as FloorMapShape,
  ];
  // The floor follows the bend: its bottom-left corner is an arc, far from the sharp corner point.
  const arc: [number, number][] = Array.from({ length: 9 }, (_, i) => {
    const a = Math.PI / 2 + (i / 8) * (Math.PI / 2);
    return [50 + r + Math.cos(a) * r, 2950 - r + Math.sin(a) * r] as [number, number];
  });
  const floor = room('living', [[50, 50], [3950, 50], [3950, 2950], ...arc]);
  const corner = nearestRoomCorner([...rounded, floor], 'p', floor, { x: 400 * K, y: 2600 * K });
  assert.ok(corner);
  assert.equal(Math.round(corner.at.y / K), 3000);
  assert.equal(corner.radiusMM, r);
});
