/**
 * A copied loose object lands within reach (Carl 30 nov): beside its original in its own room, never past the room's
 * far wall, on another object or in a wall. Cmd+V and Cmd+D share the rule.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { execute } from '@/components/floormap/editor/core/commands';
import { getShapes, resetHistory } from '@/components/floormap/editor/core/executor';
import { copySelection, pasteClipboard } from '@/components/floormap/editor/core/clipboard';
import { shapeBounds } from '@/components/floormap/editor/geometry/bounds';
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


/** A 4 × 3 m room (0.1 px per mm: 400 × 300 world units). */
function room() {
  useFloorMapStore.setState({
    scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: 0.1 },
    currentPlanId: 'plan',
    shapes: [],
  });
  resetHistory();
  execute('wall.draw', { points: [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 300 }, { x: 0, y: 300 }, { x: 0, y: 0 }] });
}
const place = (definitionId: string, x: number, y: number) =>
  (execute('object.place', { definitionId, center: { x, y } }) as FloorMapShape).id;
const inRoom = (id: string) => {
  const b = shapeBounds(getShapes().find((s) => s.id === id)!)!;
  return b.minX > 0 && b.maxX < 400 && b.minY > 0 && b.maxY < 300;
};
const clear = (a: string, b: string) => {
  const p = shapeBounds(getShapes().find((s) => s.id === a)!)!, q = shapeBounds(getShapes().find((s) => s.id === b)!)!;
  return p.maxX <= q.minX || q.maxX <= p.minX || p.maxY <= q.minY || q.maxY <= p.minY;
};

test('Cmd+V on an armchair by the right wall: the copy stands beside it in the room, not past the wall', () => {
  room();
  const chair = place('furniture_armchair', 340, 150);
  useFloorMapStore.getState().setSelectedShapeIds([chair]);
  copySelection();
  const [copy] = pasteClipboard();
  assert.ok(inRoom(copy), 'inside the room');
  assert.ok(clear(copy, chair), 'not on top of the original');
});

test('Cmd+D on a table between two chairs goes where it is free, still in the room', () => {
  room();
  const table = place('furniture_coffee_table', 200, 150);
  const left = place('furniture_chair', 120, 150);
  const right = place('furniture_chair', 280, 150);
  const [copy] = execute('selection.duplicate', { ids: [table] }) as string[];
  assert.ok(inRoom(copy));
  for (const other of [table, left, right]) assert.ok(clear(copy, other));
});
