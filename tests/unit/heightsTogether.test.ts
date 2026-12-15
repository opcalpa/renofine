/**
 * Dom 15 dec § 1.1: select the wall cabinets by hand, drag one up, all follow; near the ceiling they fasten there as
 * a relation that follows the ceiling. A height written by hand lets go of it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { execute } from '@/components/floormap/editor/core/commands';
import { getShapes, resetHistory, transaction, undo } from '@/components/floormap/editor/core/executor';
import { objectPlacement, worldFromWallRelative } from '@/components/floormap/editor/objects/objectModel';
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

// Code review 15 dec.

test('an outlet in the same box selection keeps its height', () => {
  const outlet = { ...cabinet('o', 2000, 80), metadata: { ...cabinet('o', 2000, 80).metadata, unifiedObjectId: 'double_outlet', elevationHeight: 80 } } as FloorMapShape;
  fresh([wall, cabinet('a', 0), outlet]);
  const r = drag(['a', 'o'], 'a', 1100);
  assert.equal(heightOf('a'), 1100);
  assert.equal(heightOf('o'), 80);
  assert.equal(r.moved, 1);
  assert.equal(r.of, 2);
});

test('the count stays right while the drag holds still at the ceiling', () => {
  fresh([wall, cabinet('a', 0), cabinet('b', 700)]);
  const ids = ['a', 'b'];
  const first = starts(ids);
  const r1 = heightsTogether(getShapes(), ids, 'a', first, 1100, false);
  transaction('Ändra storlek', () => r1.updates.forEach((u) => execute('shape.update', u)));
  const r2 = heightsTogether(getShapes(), ids, 'a', first, 1100, false);
  assert.equal(r2.moved, 2, 'both still follow, though this move changed nothing');
});

test('under a sloping top, the ceiling is the one over the cabinet, not the wall\'s lowest point', () => {
  const sloped = { ...wall, heightMM: 2700, wallTop: { startMM: 2700, endMM: 2200 } } as unknown as FloorMapShape;
  useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: U }, currentPlanId: 'p', shapes: [sloped] });
  const a = cabinet('a', 0);
  fresh([sloped, a]);
  const r = drag(['a'], 'a', 2000);
  // From 0 to 600 mm along a 4 000 mm wall falling 500: the top over its far edge is 2 625.
  assert.equal(r.toCeiling, true);
  assert.equal(heightOf('a'), 2625 - 1400);
});

test('a wardrobe with an överskåp keeps its own height on the grip', () => {
  const ward = { ...cabinet('ward', 0, 2700), metadata: { ...cabinet('ward', 0, 2700).metadata, unifiedObjectId: 'furniture_wardrobe', topCabinet: 'ceiling', bodyMM: 2100, elevationHeight: 1100, elevationBottom: 1400 } } as FloorMapShape;
  fresh([wall, ward]);
  const r = heightsTogether(getShapes(), ['ward'], 'ward', starts(['ward']), 900, false);
  assert.equal(r.updates.length, 1);
  assert.equal(r.toCeiling, false);
  assert.equal(r.updates[0].updates.metadata?.bodyMM, 900);
});

test('a base cabinet raised off the floor is still offered to base cabinets, not wall cabinets', async () => {
  const { objectMeasureOffer } = await import('@/components/floormap/utils/siblings');
  const room = { id: 'k', type: 'room', planId: 'p', name: 'Kök', coordinates: { points: [{ x: -100, y: -300 }, { x: 500, y: -300 }, { x: 500, y: 300 }, { x: -100, y: 300 }] } } as unknown as FloorMapShape;
  const baseAt = (id: string, from: number) => {
    const c = cabinet(id, from, 800);
    return { ...c, metadata: { ...c.metadata, unifiedObjectId: 'base_cabinet', elevationBottom: 0 }, wallRelative: { ...c.wallRelative!, elevationBottom: 0 } } as FloorMapShape;
  };
  fresh([wall, room, cabinet('a', 0), baseAt('c', 1500), baseAt('d', 2200)]);
  execute('shape.update', { id: 'c', updates: objectSizeUpdates(byId('c'), { bottom: 100 }, getShapes())! });
  const offer = objectMeasureOffer({ shape: byId('c'), shapes: getShapes(), measure: 'bottom', hungBefore: false, kindName: 'Underskåp', t: (_k, f) => f });
  assert.deepEqual(offer?.targets.map((x) => x.id), ['d']);
});

test('Rund on a 1 400 × 900 table makes a circle, Ø 1 150, standing where it stood', async () => {
  const { roundFormUpdates } = await import('@/components/floormap/editor/objects/objectSize');
  const c = cabinet('tbl', 0, 740);
  const t = { ...c, wallRelative: undefined, metadata: { ...c.metadata, unifiedObjectId: 'furniture_dining_table', elevationBottom: 0 } } as unknown as FloorMapShape;
  fresh([t]);
  assert.deepEqual([objectSize(byId('tbl'))!.width, objectSize(byId('tbl'))!.depth], [1400, 900]);
  const mid = objectPlacement(byId('tbl')).center;
  execute('shape.update', { id: 'tbl', updates: roundFormUpdates(byId('tbl'), getShapes()) });
  const after = objectSize(byId('tbl'))!;
  assert.deepEqual([after.width, after.depth], [1150, 1150]);
  assert.equal(byId('tbl').metadata?.form, 'round');
  const now = objectPlacement(byId('tbl')).center;
  assert.ok(Math.abs(now.x - mid.x) < 1e-6 && Math.abs(now.y - mid.y) < 1e-6, 'it stands where it stood');
});
