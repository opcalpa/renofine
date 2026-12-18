/**
 * Nattvandraren 18 dec: Ångra does only what you can see. A step that changed nothing in the end (a boundary drawn and
 * taken away again as a wall is finished) is no step, so one Cmd+Z takes back the wall.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { execute } from '@/components/floormap/editor/core/commands';
import { canUndo, getShapes, resetHistory, transaction, undo } from '@/components/floormap/editor/core/executor';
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

const box = (id: string, x: number) =>
  ({ id, type: 'rectangle', planId: 'p', coordinates: { left: x, top: 0, width: 10, height: 10 } }) as unknown as FloorMapShape;

function fresh() {
  useFloorMapStore.setState({ currentPlanId: 'p', shapes: [box('a', 0)] });
  resetHistory();
}

test('a step that adds and takes away the same thing leaves no undo step', () => {
  fresh();
  transaction('Rita vägg', () => execute('shape.update', { id: 'a', updates: { coordinates: { left: 50, top: 0, width: 10, height: 10 } } }));
  transaction('Stäng öppningar', () => {
    execute('shape.add', { shape: box('tmp', 100) });
    execute('shape.delete', { ids: ['tmp'] });
  });
  undo();
  const a = getShapes().find((s) => s.id === 'a')!;
  assert.equal((a.coordinates as { left: number }).left, 0, 'one undo takes back the real step');
  assert.equal(canUndo(), false);
});

test('an update put back as it was leaves no undo step', () => {
  fresh();
  transaction('Fram och tillbaka', () => {
    execute('shape.update', { id: 'a', updates: { coordinates: { left: 50, top: 0, width: 10, height: 10 } } });
    execute('shape.update', { id: 'a', updates: { coordinates: { top: 0, left: 0, width: 10, height: 10 } } });
  });
  assert.equal(canUndo(), false);
});

test('a real change still makes a step', () => {
  fresh();
  transaction('Flytta', () => execute('shape.update', { id: 'a', updates: { coordinates: { left: 50, top: 0, width: 10, height: 10 } } }));
  assert.equal(canUndo(), true);
});
