/**
 * Kodgranskning 9 dec: Rotera 90° (R, the row) on one object takes the object's own turn, and that shortcut skipped
 * the lock. A locked cabinet, or a sort that never turns, stays as it is.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { execute } from '@/components/floormap/editor/core/commands';
import { getShapes, resetHistory } from '@/components/floormap/editor/core/executor';
import { computeObjectPlacement } from '@/components/floormap/editor/objects/placeObject';
import { objectPlacement } from '@/components/floormap/editor/objects/objectModel';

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

function oneCabinet(locked: boolean) {
  useFloorMapStore.setState({
    scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: 0.1 },
    currentPlanId: 'plan',
    shapes: [],
  });
  resetHistory();
  const placed = computeObjectPlacement('base_cabinet', { x: 500, y: 500 })!;
  execute('object.place', { definitionId: 'base_cabinet', ...placed });
  const s = getShapes().find((x) => x.metadata?.unifiedObjectId === 'base_cabinet')!;
  if (locked) execute('shape.update', { id: s.id, updates: { locked: true } });
  return getShapes().find((x) => x.id === s.id)!;
}

test('a locked object does not turn on Rotera 90°', () => {
  const s = oneCabinet(true);
  const before = objectPlacement(s).rotation;
  execute('selection.rotate', { ids: [s.id], quarterTurns: 1 });
  assert.equal(objectPlacement(getShapes().find((x) => x.id === s.id)!).rotation, before);
});

test('an unlocked object still turns a quarter', () => {
  const s = oneCabinet(false);
  const before = objectPlacement(s).rotation;
  execute('selection.rotate', { ids: [s.id], quarterTurns: 1 });
  assert.notEqual(objectPlacement(getShapes().find((x) => x.id === s.id)!).rotation, before);
});
