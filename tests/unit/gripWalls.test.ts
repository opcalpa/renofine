/**
 * A grip never takes a side into a wall (Carl 17 dec: "den går bara rakt igenom väggen"), and a thing standing with its
 * back against a wall is on that wall when its grip is taken, so the corner applies to it. For every sort.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { getShapes, resetHistory } from '@/components/floormap/editor/core/executor';
import { execute } from '@/components/floormap/editor/core/commands';
import { onWallWhereItStands, wallRoomAlong } from '@/components/floormap/editor/objects/gripWalls';
import { aroundCorner } from '@/components/floormap/editor/objects/builtinCorner';
import type { FloorMapShape } from '@/components/floormap/types';

const memory = new Map<string, string>();
(globalThis as { localStorage?: Storage }).localStorage ??= {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => void memory.set(k, String(v)),
  removeItem: (k: string) => void memory.delete(k),
  clear: () => memory.clear(),
  key: (i: number) => [...memory.keys()][i] ?? null,
  get length() {
    return memory.size;
  },
} as Storage;

const K = 0.1;
const wall = (id: string, x1: number, y1: number, x2: number, y2: number) =>
  ({ id, type: 'wall', planId: 'plan', thicknessMM: 120, heightMM: 2700, coordinates: { x1: x1 * K, y1: y1 * K, x2: x2 * K, y2: y2 * K } }) as unknown as FloorMapShape;
const walls = [wall('w', 0, 0, 4000, 0), wall('w2', 4000, 0, 4000, 3000)];

test('a free side stops at the wall face', () => {
  // A side going +x from 3 000 mm, 300 mm deep in front of the wall: the next wall's face is at 3 940.
  const room = wallRoomAlong('x', 3000 * K, 1, [60 * K, 360 * K], 0, 2400, walls, 'plan');
  assert.equal(Math.round(room), 940);
  assert.equal(wallRoomAlong('x', 3000 * K, -1, [60 * K, 360 * K], 0, 2400, walls, 'plan'), Infinity);
});

test('standing free with its back against the wall, it is on that wall, and its end can go round the corner', () => {
  useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K }, currentPlanId: 'plan', shapes: [...walls] });
  resetHistory();
  const id = execute('object.place', {
    definitionId: 'builtin_bookcase',
    center: { x: 2000 * K, y: 210 * K },
    rotation: 0,
    wallRelative: null,
    metadata: { customWidthMM: 2100, customDepthMM: 300 },
  })!.id as string;
  const free = getShapes().find((s) => s.id === id)!;
  assert.ok(!free.wallRelative?.wallId, 'free to begin with');
  const on = onWallWhereItStands(free, getShapes(), 'plan');
  assert.equal(on.wallRelative?.wallId, 'w');
  assert.equal(getShapes().find((s) => s.id === id)!.wallRelative?.wallId, 'w');
  assert.ok(aroundCorner(getShapes().find((s) => s.id === id)!, 'end', { x: 4100 * K, y: 200 * K }, getShapes()), 'the corner takes it');
  // Out in the room it stays free.
  const loose = execute('object.place', { definitionId: 'builtin_bookcase', center: { x: 2000 * K, y: 1500 * K }, rotation: 0, wallRelative: null })!.id as string;
  assert.ok(!onWallWhereItStands(getShapes().find((s) => s.id === loose)!, getShapes(), 'plan').wallRelative?.wallId);
});
