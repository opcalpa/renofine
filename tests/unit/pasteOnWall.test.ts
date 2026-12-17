/**
 * Klistra in mot en vägg (Carl 17 dec: "peka och vila musen mot det jag vill klistra in objektet mot, eller klicka och
 * markera en vägg och sedan klistra in mot den väggen, samma höjd som det jag kopierat"): shelves copied off one wall go
 * onto the wall pointed at, or marked, together, turned with it, at their heights, centred on the pointer.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { execute } from '@/components/floormap/editor/core/commands';
import { getShapes, resetHistory, undo } from '@/components/floormap/editor/core/executor';
import { copySelection, pasteClipboard } from '@/components/floormap/editor/core/clipboard';
import { objectPlacement } from '@/components/floormap/editor/objects/objectModel';
import type { FloorMapShape } from '@/components/floormap/types';

const memory = new Map<string, string>();
(globalThis as { localStorage?: Storage }).localStorage ??= {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => void memory.set(k, String(v)),
  removeItem: (k: string) => void memory.delete(k),
  clear: () => memory.clear(),
  key: () => null,
  length: 0,
} as Storage;

const K = 0.1;
const wall = (id: string, x1: number, y1: number, x2: number, y2: number) =>
  ({ id, type: 'wall', planId: 'plan', thicknessMM: 120, heightMM: 2500, coordinates: { x1: x1 * K, y1: y1 * K, x2: x2 * K, y2: y2 * K } }) as unknown as FloorMapShape;
const at = (x: number, y: number) => ({ x: x * K, y: y * K });

function setUp(): string[] {
  useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K }, currentPlanId: 'plan', shapes: [wall('w', 0, 0, 4000, 0), wall('w2', 4000, 0, 4000, 3000)], selectedShapeIds: [] });
  resetHistory();
  return [1200, 1600].map((bottom) => {
    const rel = { wallId: 'w', distanceFromWallStart: 1000, perpendicularOffset: 60, width: 800, depth: 250, height: 30, elevationBottom: bottom };
    return execute('object.place', { definitionId: 'board_shelf', center: at(1400, 60 + 125), rotation: 0, wallRelative: rel, metadata: { books: true } })!.id as string;
  });
}

test('pointed at another wall, the shelves go onto it together, turned, at their heights, centred on the pointer', () => {
  const ids = setUp();
  useFloorMapStore.getState().setSelectedShapeIds(ids);
  assert.equal(copySelection(), 2);
  const made = pasteClipboard(null, { wallId: 'w2', alongMm: 1500, side: 1 });
  assert.equal(made.length, 2);
  const copies = made.map((id) => getShapes().find((s) => s.id === id)!);
  for (const c of copies) assert.equal(c.wallRelative?.wallId, 'w2');
  assert.deepEqual(copies.map((c) => c.wallRelative!.elevationBottom).sort(), [1200, 1600]);
  assert.equal(copies[0].wallRelative!.distanceFromWallStart, copies[1].wallRelative!.distanceFromWallStart, 'one above the other still');
  assert.ok(Math.abs(copies[0].wallRelative!.distanceFromWallStart + 400 - 1500) < 1, 'centred on the pointer');
  assert.equal(Math.round(objectPlacement(copies[0]).rotation - objectPlacement(getShapes().find((s) => s.id === ids[0])!).rotation) % 180 !== 0, true, 'turned with the wall');
  assert.equal(copies[0].metadata?.books, true);
  undo();
  assert.ok(!getShapes().some((s) => made.includes(s.id)), 'one Ångra');
});

test('a wall marked: the paste goes onto it, on the side the pointer is', () => {
  const ids = setUp();
  useFloorMapStore.getState().setSelectedShapeIds(ids);
  copySelection();
  useFloorMapStore.getState().setSelectedShapeIds(['w2']);
  // The pointer in the room (west of the east wall), level with 2 000 along it.
  const made = pasteClipboard(at(3000, 2000));
  const copies = made.map((id) => getShapes().find((s) => s.id === id)!);
  assert.ok(copies.every((c) => c.wallRelative?.wallId === 'w2'));
  assert.ok(copies.every((c) => objectPlacement(c).center.x / K < 4000), 'on the room side');
  assert.ok(Math.abs(copies[0].wallRelative!.distanceFromWallStart + 400 - 2000) < 1);
});

test('in plan, the pointer within a hand of a wall face pastes onto it; away from walls as before', () => {
  const ids = setUp();
  useFloorMapStore.getState().setSelectedShapeIds(ids);
  copySelection();
  const onWall = pasteClipboard(at(3900, 1800));
  assert.ok(onWall.every((id) => getShapes().find((s) => s.id === id)?.wallRelative?.wallId === 'w2'));
  useFloorMapStore.getState().setSelectedShapeIds(ids);
  copySelection();
  const beside = pasteClipboard(at(2000, 1500));
  assert.ok(beside.every((id) => getShapes().find((s) => s.id === id)?.wallRelative?.wallId !== 'w2'), 'the floor in the same room: as before');
});
