/**
 * Nattvandraren 18 dec, click-place-skips-placement-rule: what is clicked out of the library lands as when it is dropped
 * and as when it is moved there, by one rule: edge to edge with the neighbour along the wall, never inside another thing.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { resetHistory, getShapes, undo } from '@/components/floormap/editor/core/executor';
import { ObjectPlaceTool } from '@/components/floormap/editor/tools/ObjectPlaceTool';
import { clearBoxOf } from '@/components/floormap/editor/objects/objectClearance';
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
// A wall along y = 0 from x 0 to 4 000 mm, 100 thick: the room below it (y > 0), its face at y = 50.
const wall = { id: 'w', type: 'wall', planId: 'p', thicknessMM: 100, heightMM: 2400, coordinates: { x1: 0, y1: 0, x2: 4000 * K, y2: 0 } } as unknown as FloorMapShape;
const room = { id: 'r', type: 'room', planId: 'p', name: 'Kök', coordinates: { points: [{ x: 0, y: 0 }, { x: 4000 * K, y: 0 }, { x: 4000 * K, y: 3000 * K }, { x: 0, y: 3000 * K }] } } as unknown as FloorMapShape;

function fresh() {
  useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K }, viewState: { ...useFloorMapStore.getState().viewState, zoom: 1 }, currentPlanId: 'p', shapes: [wall, room], pendingObjectId: null });
  resetHistory();
}
/** The library card armed, the pointer moved to the spot, a click: as the hand does it. */
const click = (def: string, xMM: number, yMM: number) => {
  const tool = new ObjectPlaceTool();
  useFloorMapStore.getState().setPendingObjectId(def);
  const e = { world: { x: xMM * K, y: yMM * K }, screen: { x: 0, y: 0 }, shiftKey: false, metaOrCtrl: false, altKey: false, hitShape: null, hitName: null, button: 0 };
  const before = new Set(getShapes().map((s) => s.id));
  tool.onPointerMove(e);
  tool.onPointerDown(e);
  return getShapes().find((s) => !before.has(s.id))!;
};
const along = (s: FloorMapShape) => getShapes().find((x) => x.id === s.id)!.wallRelative?.distanceFromWallStart;

test('a base unit clicked 40 mm from the one before goes edge to edge with it', () => {
  fresh();
  const a = click('base_cabinet', 300, 330);
  assert.equal(Math.round(along(a)!), 0, 'the first one goes into the corner');
  const b = click('base_cabinet', 940, 330);
  assert.equal(Math.round(along(b)!), 600);
});

test('a hat shelf clicked onto a hook rail is never left inside it', () => {
  fresh();
  const rail = click('furniture_hook_rail', 1500, 100);
  const shelf = click('furniture_hat_shelf', 1500, 100);
  const a = clearBoxOf(getShapes().find((s) => s.id === rail.id)!)!;
  const b = clearBoxOf(getShapes().find((s) => s.id === shelf.id)!)!;
  const over =
    Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX) > 1 * K &&
    Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY) > 1 * K &&
    Math.min(a.top, b.top) - Math.max(a.bottom, b.bottom) > 1;
  assert.equal(over, false, `rail ${a.bottom}–${a.top}, shelf ${b.bottom}–${b.top}`);
});

test('putting out and settling is one undo step', () => {
  fresh();
  click('base_cabinet', 300, 330);
  const b = click('base_cabinet', 940, 330);
  undo();
  assert.equal(getShapes().some((s) => s.id === b.id), false);
});

test('a desk clicked in front of a built-in bookcase is built into it, with its back to the wall (C-33)', () => {
  fresh();
  const shelf = click('builtin_bookcase', 2000, 200);
  const desk = click('furniture_desk', 2000, 500);
  const d = getShapes().find((s) => s.id === desk.id)!;
  assert.equal(d.wallRelative?.wallId, 'w', 'on the bookcase wall');
  const rot = (((d.rotation ?? 0) % 360) + 360) % 360;
  const s = getShapes().find((x) => x.id === shelf.id)!;
  assert.equal(rot, (((s.rotation ?? 0) % 360) + 360) % 360, 'turned as the bookcase');
});
