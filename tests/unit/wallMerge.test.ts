/**
 * Slå ihop väggarna (Carl 27 Oct): two walls on one line become the longer one,
 * and the doors and cabinets on the other stay where they are in the room.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { mergeWalls, whyNotMergeable } from '@/components/floormap/editor/geometry/wallMerge';
import { worldFromWallRelative } from '@/components/floormap/editor/objects/objectModel';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });

const wall = (id: string, x1: number, y1: number, x2: number, y2: number, thicknessMM = 100) =>
  ({ id, type: 'wall', planId: 'p', thicknessMM, heightMM: 2400, coordinates: { x1: x1 * K, y1: y1 * K, x2: x2 * K, y2: y2 * K } }) as unknown as FloorMapShape;
const mm = (w: number) => Math.round(w / K);
const coordsOf = (plan: ReturnType<typeof mergeWalls>) => plan!.changes[0].updates.coordinates as { x1: number; y1: number; x2: number; y2: number };

test('two walls in a row become the longer one, over both', () => {
  const a = wall('a', 0, 0, 3000, 0);
  const b = wall('b', 3000, 0, 4000, 0);
  const plan = mergeWalls(a, b, [a, b]);
  assert.equal(plan!.keepId, 'a');
  assert.equal(plan!.dropId, 'b');
  const c = coordsOf(plan);
  assert.deepEqual([mm(c.x1), mm(c.y1), mm(c.x2), mm(c.y2)], [0, 0, 4000, 0]);
});

test('a wall drawn the other way merges too, and keeps the long one\'s direction', () => {
  const a = wall('a', 0, 0, 3000, 0);
  const b = wall('b', 4000, 0, 2900, 0);
  const c = coordsOf(mergeWalls(a, b, [a, b]));
  assert.deepEqual([mm(c.x1), mm(c.x2)], [0, 4000]);
});

test('parallel walls at different depths are a jog, not one wall', () => {
  const a = wall('a', 0, 0, 3000, 0);
  const b = wall('b', 3000, 300, 4000, 300);
  assert.equal(whyNotMergeable(a, b), 'aside');
  assert.equal(mergeWalls(a, b, [a, b]), null);
});

test('a wall across the line, or far along it, is not one with it', () => {
  const a = wall('a', 0, 0, 3000, 0);
  assert.equal(whyNotMergeable(a, wall('t', 1500, 0, 1500, 2000)), 'not-parallel');
  assert.equal(whyNotMergeable(a, wall('f', 4000, 0, 5000, 0)), 'apart');
});

test('the same wall drawn twice, a little aside, merges when the review allows the reach', () => {
  const a = wall('a', 0, 0, 3000, 0);
  const b = wall('b', 500, 80, 2500, 80);
  assert.equal(whyNotMergeable(a, b), 'aside');
  assert.equal(whyNotMergeable(a, b, 150), null);
});

test('a door on the short wall stays where it was in the room, and turns with a reversed wall', () => {
  const a = wall('a', 0, 0, 3000, 0);
  const b = wall('b', 4000, 0, 3000, 0); // drawn right to left
  const door = { id: 'd', type: 'opening', parentWallId: 'b', positionOnWall: 0.5, openingDirection: 'left', metadata: { widthMM: 800, swingSide: 'left' } } as unknown as FloorMapShape;
  const plan = mergeWalls(a, b, [a, b, door])!;
  const moved = plan.changes.find((c) => c.id === 'd')!.updates;
  assert.equal(moved.parentWallId, 'a');
  assert.ok(Math.abs((moved.positionOnWall as number) * 4000 - 3500) < 1);
  assert.equal(moved.openingDirection, 'right');
  assert.equal((moved.metadata as { swingSide: string }).swingSide, 'right');
});

test('a door on the kept wall keeps its place when the wall grows backwards', () => {
  const a = wall('a', 1000, 0, 4000, 0);
  const b = wall('b', 0, 0, 1000, 0);
  const door = { id: 'd', type: 'opening', parentWallId: 'a', positionOnWall: 0.5, metadata: { widthMM: 800 } } as unknown as FloorMapShape;
  const moved = mergeWalls(a, b, [a, b, door])!.changes.find((c) => c.id === 'd')!.updates;
  assert.ok(Math.abs((moved.positionOnWall as number) * 4000 - 2500) < 1);
});

test('a cabinet on the short wall stays in the same place, on the same side', () => {
  const a = wall('a', 0, 0, 3000, 0);
  const b = wall('b', 3000, 0, 4000, 0);
  const rel = { wallId: 'b', distanceFromWallStart: 200, perpendicularOffset: 50, width: 600, depth: 600, height: 850, elevationBottom: 0 };
  const cab = { id: 'c', type: 'freehand', wallRelative: rel, metadata: {} } as unknown as FloorMapShape;
  const before = worldFromWallRelative(rel, b)!;
  const moved = mergeWalls(a, b, [a, b, cab])!.changes.find((c) => c.id === 'c')!.updates;
  assert.equal(moved.wallRelative!.wallId, 'a');
  assert.equal(Math.round(moved.wallRelative!.distanceFromWallStart), 3200);
  const kept = { ...a, coordinates: { x1: 0, y1: 0, x2: 4000 * K, y2: 0 } } as FloorMapShape;
  const after = worldFromWallRelative(moved.wallRelative!, kept)!;
  assert.ok(Math.hypot(after.center.x - before.center.x, after.center.y - before.center.y) < 0.01);
  assert.equal(Math.round(after.rotation), Math.round(before.rotation));
});

test('the chosen thickness applies, and a cabinet stays flush with the face', () => {
  const a = wall('a', 0, 0, 3000, 0, 100);
  const b = wall('b', 3000, 0, 4000, 0, 150);
  const rel = { wallId: 'a', distanceFromWallStart: 200, perpendicularOffset: 50, width: 600, depth: 600, height: 850, elevationBottom: 0 };
  const cab = { id: 'c', type: 'freehand', wallRelative: rel, metadata: {} } as unknown as FloorMapShape;
  const plan = mergeWalls(a, b, [a, b, cab], { thicknessMM: 150 })!;
  assert.equal(plan.changes[0].updates.thicknessMM, 150);
  assert.equal(plan.changes.find((c) => c.id === 'c')!.updates.wallRelative!.perpendicularOffset, 75);
});
