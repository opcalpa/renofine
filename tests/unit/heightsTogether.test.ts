/**
 * Dom 15 dec § 1.1: select the wall cabinets by hand, drag one up, all follow; near the ceiling they fasten there as
 * a relation that follows the ceiling. A height written by hand lets go of it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { execute } from '@/components/floormap/editor/core/commands';
import { getShapes, resetHistory, transaction, undo } from '@/components/floormap/editor/core/executor';
import { worldFromWallRelative } from '@/components/floormap/editor/objects/objectModel';
import { objectSize, objectSizeUpdates } from '@/components/floormap/editor/objects/objectSize';
import { heightsTogether, keepsToCeiling } from '@/components/floormap/editor/objects/heightsTogether';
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

const U = 0.1;
const wall = { id: 'w', type: 'wall', planId: 'p', heightMM: 2500, thicknessMM: 100, coordinates: { x1: 0, y1: 0, x2: 4000 * U, y2: 0 } } as unknown as FloorMapShape;

function cabinet(id: string, from: number, height = 700, meta: Record<string, unknown> = {}): FloorMapShape {
  const wallRelative = { wallId: 'w', distanceFromWallStart: from, perpendicularOffset: 50, width: 600, depth: 370, height, elevationBottom: 1400 };
  const { center, rotation } = worldFromWallRelative(wallRelative, wall)!;
  return {
    id, type: 'freehand', planId: 'p', rotation, wallRelative,
    coordinates: { points: [center, { x: center.x + 1, y: center.y + 1 }] },
    metadata: { isUnifiedObject: true, unifiedObjectId: 'wall_cabinet', placementX: center.x, placementY: center.y, elevationHeight: height, elevationBottom: 1400, ...meta },
  } as unknown as FloorMapShape;
}

function fresh(shapes: FloorMapShape[]) {
  useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: U }, currentPlanId: 'p', shapes });
  resetHistory();
}
const byId = (id: string) => getShapes().find((s) => s.id === id)!;
const heightOf = (id: string) => objectSize(byId(id))!.height;
const starts = (ids: string[]) => new Map(ids.map((id) => [id, heightOf(id)!]));
const drag = (ids: string[], anchor: string, mm: number, free = false) => {
  const r = heightsTogether(getShapes(), ids, anchor, starts(ids), mm, free);
  transaction('Ändra storlek', () => r.updates.forEach((u) => execute('shape.update', u)));
  return r;
};

test('two cabinets selected, one dragged 100 up: both are 100 taller, one undo', () => {
  fresh([wall, cabinet('a', 0), cabinet('b', 700, 600)]);
  const r = drag(['a', 'b'], 'a', 800);
  assert.equal(heightOf('a'), 800);
  assert.equal(heightOf('b'), 700, 'the lower one keeps its step');
  assert.equal(r.toCeiling, false);
  assert.equal(r.moved, 2);
  undo();
  assert.equal(heightOf('a'), 700);
  assert.equal(heightOf('b'), 600);
});

test('near the ceiling they all fasten there, as a relation that follows a higher wall', () => {
  fresh([wall, cabinet('a', 0), cabinet('b', 700, 600)]);
  const r = drag(['a', 'b'], 'a', 1080);
  assert.equal(r.toCeiling, true);
  assert.equal(heightOf('a'), 1100);
  assert.equal(heightOf('b'), 1100, 'every one at the ceiling, not 100 below');
  assert.ok(keepsToCeiling(byId('a')) && keepsToCeiling(byId('b')));
  execute('shape.update', { id: 'w', updates: { heightMM: 2700 } });
  assert.equal(heightOf('a'), 1300, 'the top follows the ceiling');
  assert.equal(heightOf('b'), 1300);
});

test('Cmd/free never fastens, and nothing goes past the ceiling', () => {
  fresh([wall, cabinet('a', 0)]);
  const r = drag(['a'], 'a', 1500, true);
  assert.equal(r.toCeiling, false);
  assert.equal(heightOf('a'), 1100);
  assert.equal(keepsToCeiling(byId('a')), false);
});

test('a height written by hand lets go of the ceiling', () => {
  fresh([wall, cabinet('a', 0)]);
  drag(['a'], 'a', 1100);
  assert.ok(keepsToCeiling(byId('a')));
  execute('shape.update', { id: 'a', updates: objectSizeUpdates(byId('a'), { height: 900 }, getShapes())! });
  assert.equal(heightOf('a'), 900);
  assert.equal(keepsToCeiling(byId('a')), false);
  execute('shape.update', { id: 'w', updates: { heightMM: 2700 } });
  assert.equal(heightOf('a'), 900, 'no longer follows');
});

test('a locked cabinet stays, and the count says so', () => {
  fresh([wall, cabinet('a', 0), { ...cabinet('b', 700), locked: true } as FloorMapShape]);
  const r = drag(['a', 'b'], 'a', 800);
  assert.equal(heightOf('b'), 700);
  assert.equal(r.moved, 1);
  assert.equal(r.of, 2);
});

test('a wall cabinet made taller offers the room\'s other wall cabinets, never its base cabinets (dom 15 dec § 1.2)', async () => {
  const { objectMeasureOffer, acceptOffer } = await import('@/components/floormap/utils/siblings');
  const room = { id: 'k', type: 'room', planId: 'p', name: 'Kök', coordinates: { points: [{ x: -100, y: -300 }, { x: 500, y: -300 }, { x: 500, y: 300 }, { x: -100, y: 300 }] } } as unknown as FloorMapShape;
  const base = { ...cabinet('c', 1500, 800), metadata: { ...cabinet('c', 1500, 800).metadata, unifiedObjectId: 'base_cabinet', elevationBottom: 0 }, wallRelative: { ...cabinet('c', 1500, 800).wallRelative!, elevationBottom: 0 } } as FloorMapShape;
  fresh([wall, room, cabinet('a', 0), cabinet('b', 700), base]);
  execute('shape.update', { id: 'a', updates: objectSizeUpdates(byId('a'), { height: 900 }, getShapes())! });
  const offer = objectMeasureOffer({ shape: byId('a'), shapes: getShapes(), measure: 'height', kindName: 'Väggskåp', t: (_k, f) => f });
  assert.ok(offer, 'an offer');
  assert.deepEqual(offer!.targets.map((x) => x.id), ['b']);
  assert.equal(offer!.values.room, 'Kök');
  acceptOffer(offer!);
  assert.equal(heightOf('b'), 900);
  assert.equal(heightOf('c'), 800);
  undo();
  assert.equal(heightOf('b'), 700);
});
