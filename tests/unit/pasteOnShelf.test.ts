/**
 * Books copied and pasted onto a marked shelf (Carl 17 dec: "markerar en tom hylla och klistrar in så vill jag att dom
 * hamnar ovanpå den markerade hyllan. justera höjden mot ... det som ligger ovanför så det inte sticker ut över").
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { getShapes, resetHistory, undo } from '@/components/floormap/editor/core/executor';
import { execute } from '@/components/floormap/editor/core/commands';
import { copySelection, pasteClipboard } from '@/components/floormap/editor/core/clipboard';
import { computeObjectPlacement } from '@/components/floormap/editor/objects/placeObject';
import { objectSize, objectSizeUpdates } from '@/components/floormap/editor/objects/objectSize';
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
const wall = { id: 'w', type: 'wall', planId: 'plan', thicknessMM: 120, heightMM: 2500, coordinates: { x1: 0, y1: 0, x2: 4000 * K, y2: 0 } } as unknown as FloorMapShape;
const place = (id: string, x: number, y: number, metadata?: Record<string, unknown>) => {
  const p = computeObjectPlacement(id, { x: x * K, y: y * K })!;
  return execute('object.place', { definitionId: id, ...p, metadata })!.id as string;
};
const size = (id: string) => objectSize(getShapes().find((s) => s.id === id)!)!;

test('books pasted onto a marked wall shelf: on it, lower than the shelf over it, no wider than it', () => {
  useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K }, currentPlanId: 'plan', shapes: [wall] });
  resetHistory();
  const high = place('board_shelf', 1000, 200);
  execute('shape.update', { id: high, updates: objectSizeUpdates(getShapes().find((s) => s.id === high)!, { bottom: 1400 }, getShapes())! });
  const low = place('board_shelf', 1000, 200);
  const books = place('decor_books', 3000, 1500);
  useFloorMapStore.getState().setSelectedShapeIds([books]);
  assert.equal(copySelection(), 1);
  const lowSize = size(low);
  const highSize = size(high);
  assert.ok(highSize.bottom > lowSize.bottom + lowSize.height!, `two shelves: ${lowSize.bottom} and ${highSize.bottom}`);
  useFloorMapStore.getState().setSelectedShapeIds([low]);
  const [copy] = pasteClipboard();
  const c = size(copy);
  const top = lowSize.bottom + lowSize.height!;
  assert.ok(Math.abs(c.bottom - top) < 2, `on the shelf: ${c.bottom} vs ${top}`);
  assert.ok(c.bottom + c.height! <= highSize.bottom - 10, `under the shelf over it: ${c.bottom + c.height!} vs ${highSize.bottom}`);
  assert.ok(c.width <= lowSize.width, `no wider: ${c.width}`);
  // One Ångra takes the paste back.
  undo();
  assert.ok(!getShapes().some((s) => s.id === copy));
});

test('books pasted onto a marked bookcase: on its lowest empty shelf, under the shelf over it', () => {
  useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K }, currentPlanId: 'plan', shapes: [wall] });
  resetHistory();
  const bookcase = place('furniture_bookshelf', 1000, 200);
  const books = place('decor_books', 3000, 1500);
  useFloorMapStore.getState().setSelectedShapeIds([books]);
  copySelection();
  useFloorMapStore.getState().setSelectedShapeIds([bookcase]);
  const [first] = pasteClipboard();
  const a = size(first);
  assert.ok(a.bottom > 0 && a.bottom < 600, `the lowest shelf: ${a.bottom}`);
  // Again: the next shelf up, that one is taken now.
  useFloorMapStore.getState().setSelectedShapeIds([bookcase]);
  const [second] = pasteClipboard();
  const b = size(second);
  assert.ok(b.bottom > a.bottom + 100, `the next shelf: ${b.bottom}`);
  assert.ok(b.width <= 800 && b.height! <= 400);
});

test('a second Cmd+V with the first copy marked pastes beside, never onto the books (code review 17 dec)', () => {
  useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K }, currentPlanId: 'plan', shapes: [wall] });
  resetHistory();
  const books = place('decor_books', 2000, 1500);
  useFloorMapStore.getState().setSelectedShapeIds([books]);
  copySelection();
  const [first] = pasteClipboard();
  assert.deepEqual(useFloorMapStore.getState().selectedShapeIds, [first]);
  const [second] = pasteClipboard();
  assert.ok(size(second).bottom < 10, `on the floor, not on the first copy: ${size(second).bottom}`);
});
