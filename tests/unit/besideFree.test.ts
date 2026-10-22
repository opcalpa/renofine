/**
 * Code varv 4, F413: a pasted (or Cmd+D) room lands beside its original with
 * air between, past a free wall standing there, never edge to edge with its
 * walls on top of the original's.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { execute } from '@/components/floormap/editor/core/commands';
import { getShapes, resetHistory } from '@/components/floormap/editor/core/executor';
import { copySelection, pasteClipboard } from '@/components/floormap/editor/core/clipboard';
import { besideFreeShift } from '@/components/floormap/editor/geometry/besideFree';
import type { LineCoordinates } from '@/components/floormap/types';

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

test('besideFreeShift clears the original by the gap and jumps past what stands in the way', () => {
  const b = { minX: 0, minY: 0, maxX: 100, maxY: 50 };
  assert.equal(besideFreeShift(b, [b], 10), 110);
  const wall = { minX: 115, minY: 20, maxX: 118, maxY: 30 };
  assert.equal(besideFreeShift(b, [b, wall], 10), 128);
});

function setup() {
  useFloorMapStore.setState({
    scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: 0.1 },
    currentPlanId: 'plan',
    shapes: [],
  });
  resetHistory();
  execute('wall.draw', { points: [{ x: 0, y: 0 }, { x: 290, y: 0 }, { x: 290, y: 190 }, { x: 0, y: 190 }, { x: 0, y: 0 }] });
  // A free wall standing just right of the room.
  execute('wall.draw', { points: [{ x: 350, y: 20 }, { x: 350, y: 170 }] });
}

const xsOf = (ids: string[]) =>
  getShapes()
    .filter((s) => ids.includes(s.id) && s.type === 'wall')
    .flatMap((s) => [(s.coordinates as LineCoordinates).x1, (s.coordinates as LineCoordinates).x2]);

test('a pasted room keeps clear of its original and the free wall beside it', () => {
  setup();
  const room = getShapes().find((s) => s.type === 'room')!;
  useFloorMapStore.getState().setSelectedShapeIds([room.id]);
  copySelection();
  const ids = pasteClipboard();
  assert.ok(Math.min(...xsOf(ids)) > 350, 'past the free wall, not over it');
  assert.equal(getShapes().filter((s) => s.type === 'room').length, 2, 'two whole rooms');
});

test('Cmd+D on a room follows the same rule', () => {
  setup();
  const room = getShapes().find((s) => s.type === 'room')!;
  const ids = execute('selection.duplicate', { ids: [room.id] }) as string[];
  assert.ok(Math.min(...xsOf(ids)) > 350);
});
