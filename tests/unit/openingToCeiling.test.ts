/**
 * Dom 3 dec: an opening up to the ceiling is still an opening, "Till taket" is a relation that follows the wall,
 * and a window between two rooms is named Innerfönster.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { execute } from '@/components/floormap/editor/core/commands';
import { getShapes, resetHistory, undo } from '@/components/floormap/editor/core/executor';
import { openingNameKind } from '@/components/floormap/editor/geometry/openingName';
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
const wall = (id: string, x1: number, y1: number, x2: number, y2: number): FloorMapShape =>
  ({ id, type: 'wall', planId: 'plan', thicknessMM: 100, heightMM: 2400, coordinates: { x1: x1 * K, y1: y1 * K, x2: x2 * K, y2: y2 * K } }) as unknown as FloorMapShape;
const room = (id: string, pts: [number, number][]): FloorMapShape =>
  ({ id, type: 'room', planId: 'plan', name: id, coordinates: { points: pts.map(([x, y]) => ({ x: x * K, y: y * K })) } }) as unknown as FloorMapShape;

function fresh(shapes: FloorMapShape[]) {
  useFloorMapStore.setState({
    scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K },
    currentPlanId: 'plan',
    shapes,
  });
  resetHistory();
}
const opening = () => getShapes().find((s) => s.type === 'opening')!;

test('a passage dragged to the wall top goes Till taket, and down again the lintel comes back', () => {
  fresh([wall('w', 0, 0, 4000, 0)]);
  execute('opening.add', { wallId: 'w', t: 0.5, kind: 'passage' });
  execute('opening.setHeight', { id: opening().id, heightMM: 2400 });
  assert.equal(opening().metadata?.toCeiling, true);
  assert.equal(opening().metadata?.heightMM, 2400);
  execute('opening.setHeight', { id: opening().id, heightMM: 2100 });
  assert.equal(opening().metadata?.toCeiling, undefined);
  assert.equal(opening().metadata?.heightMM, 2100);
  assert.equal(opening().type, 'opening');
});

test('Till taket follows the wall: a higher wall takes the opening along, a lower one too', () => {
  fresh([wall('w', 0, 0, 4000, 0)]);
  execute('opening.add', { wallId: 'w', t: 0.5, kind: 'passage' });
  execute('opening.setHeight', { id: opening().id, toCeiling: true });
  execute('wall.setHeight', { ids: ['w'], heightMM: 2700 });
  assert.equal(opening().metadata?.heightMM, 2700);
  execute('wall.setHeight', { ids: ['w'], heightMM: 2200 });
  assert.equal(opening().metadata?.heightMM, 2200);
  undo();
  assert.equal(opening().metadata?.heightMM, 2700);
});

test('under a sloping top, Till taket reaches the lowest point of the top over the opening', () => {
  fresh([wall('w', 0, 0, 4000, 0)]);
  execute('opening.add', { wallId: 'w', t: 0.5, widthMM: 1000, kind: 'passage' });
  execute('opening.setHeight', { id: opening().id, toCeiling: true });
  // 2 400 at the start, 1 600 at the end: over 1 500–2 500 the top runs 2 100 → 1 900.
  execute('wall.setTop', { id: 'w', top: { end: 1600 } });
  assert.equal(opening().metadata?.heightMM, 1900);
});

test('a window to the ceiling on a wall lowered to a half wall: the sill comes down, the window never stands over the top', () => {
  fresh([wall('w', 0, 0, 4000, 0)]);
  execute('opening.add', { wallId: 'w', t: 0.5, kind: 'window' });
  execute('opening.setHeight', { id: opening().id, sillMM: 900, toCeiling: true });
  execute('wall.setHeight', { ids: ['w'], heightMM: 1000 });
  assert.equal(opening().metadata?.sillHeightMM, 800);
  assert.equal(opening().metadata?.heightMM, 200);
});

test('an opening is never lower than 200: typed 0 it stands 200 high', () => {
  fresh([wall('w', 0, 0, 4000, 0)]);
  execute('opening.add', { wallId: 'w', t: 0.5, kind: 'door' });
  execute('opening.setHeight', { id: opening().id, heightMM: 0 });
  assert.equal(opening().metadata?.heightMM, 200);
});

test('a window between two rooms is an Innerfönster; on an outer wall a Fönster', () => {
  const hall = room('hall', [[0, 0], [2000, 0], [2000, 2000], [0, 2000]]);
  const kitchen = room('kitchen', [[2000, 0], [4000, 0], [4000, 2000], [2000, 2000]]);
  fresh([wall('inner', 2000, 0, 2000, 2000), wall('outer', 4000, 0, 4000, 2000), hall, kitchen]);
  execute('opening.add', { wallId: 'inner', t: 0.5, kind: 'window' });
  execute('opening.add', { wallId: 'outer', t: 0.5, kind: 'window' });
  const [a, b] = getShapes().filter((s) => s.type === 'opening');
  assert.equal(openingNameKind(a, getShapes()), 'inner_window');
  assert.equal(openingNameKind(b, getShapes()), 'window');
});
