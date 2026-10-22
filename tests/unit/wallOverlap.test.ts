/**
 * Code varv 4, F422: a wall drawn exactly over an existing one is not added a
 * second time, and a room drawn against another still closes on the wall
 * they share, without a doubled wall.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { execute } from '@/components/floormap/editor/core/commands';
import { getShapes, resetHistory } from '@/components/floormap/editor/core/executor';
import { wallUnder } from '@/components/floormap/editor/geometry/wallOverlap';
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

function fresh() {
  useFloorMapStore.setState({
    scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: 0.1 },
    currentPlanId: 'plan',
    shapes: [],
  });
  resetHistory();
}

const walls = () => getShapes().filter((s) => s.type === 'wall');
const rooms = () => getShapes().filter((s) => s.type === 'room');

test('the same wall drawn four times is one wall', () => {
  fresh();
  for (let i = 0; i < 4; i++) execute('wall.draw', { points: [{ x: 0, y: 0 }, { x: 200, y: 0 }] });
  assert.equal(walls().length, 1);
  execute('wall.draw', { points: [{ x: 200, y: 0 }, { x: 0, y: 0 }] });
  assert.equal(walls().length, 1, 'drawn backwards it is still the same wall');
  execute('wall.draw', { points: [{ x: 50, y: 0 }, { x: 150, y: 0 }] });
  assert.equal(walls().length, 1, 'a piece of it too');
});

test('a wall beside it, or carrying on past its end, is still drawn', () => {
  fresh();
  execute('wall.draw', { points: [{ x: 0, y: 0 }, { x: 200, y: 0 }] });
  execute('wall.draw', { points: [{ x: 0, y: 20 }, { x: 200, y: 20 }] });
  execute('wall.draw', { points: [{ x: 100, y: 0 }, { x: 300, y: 0 }] });
  assert.equal(walls().length, 3);
});

test('a room drawn against another closes on their shared wall', () => {
  fresh();
  const rect = (x0: number, x1: number) =>
    execute('wall.draw', { points: [{ x: x0, y: 0 }, { x: x1, y: 0 }, { x: x1, y: 200 }, { x: x0, y: 200 }, { x: x0, y: 0 }] });
  rect(0, 300);
  rect(300, 600);
  assert.equal(rooms().length, 2);
  const onShared = walls().filter((w) => {
    const c = w.coordinates as { x1: number; x2: number };
    return c.x1 === 300 && c.x2 === 300;
  });
  assert.equal(onShared.length, 1, 'one wall between them, not two');
});

test('wallUnder needs both ends on the wall', () => {
  const w = { id: 'w', type: 'wall', coordinates: { x1: 0, y1: 0, x2: 100, y2: 0 } } as unknown as FloorMapShape;
  assert.equal(wallUnder({ x: 10, y: 1 }, { x: 90, y: -1 }, [w], 3)?.id, 'w');
  assert.equal(wallUnder({ x: 10, y: 0 }, { x: 140, y: 0 }, [w], 3), null);
});
