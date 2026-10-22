/**
 * Code varv 4, F409/F407: Cmd+D on a cabinet whose wall is already full (three
 * 600 units on a 1 900 wall) goes round the corner against the next wall,
 * coupled to it like a unit from the palette, so Mängder leaves the skirting
 * out behind it. Before, the copy was pushed its own width through the wall,
 * free and uncounted.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { execute } from '@/components/floormap/editor/core/commands';
import { getShapes, resetHistory } from '@/components/floormap/editor/core/executor';
import { computeObjectPlacement } from '@/components/floormap/editor/objects/placeObject';
import { roomTakeoff } from '@/components/floormap/editor/takeoff/roomTakeoff';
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
const cabinets = () => getShapes().filter((s) => s.metadata?.unifiedObjectId === 'base_cabinet');

function kitchen() {
  useFloorMapStore.setState({
    scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K },
    currentPlanId: 'plan',
    shapes: [],
  });
  resetHistory();
  // Inside 3 440 × 1 900, 120 mm walls on the centre line.
  const W = 3440 * K, H = 1900 * K, t = 120 * K, x0 = 1000, y0 = 1000;
  execute('wall.draw', {
    points: [{ x: x0, y: y0 }, { x: x0 + W + t, y: y0 }, { x: x0 + W + t, y: y0 + H + t }, { x: x0, y: y0 + H + t }, { x: x0, y: y0 }],
    thicknessMM: 120,
  });
  // A cabinet against the short right wall, near its top corner, then the row filled with Duplicera.
  const at = { x: x0 + W + t / 2 - 280 * K, y: y0 + t / 2 + 320 * K };
  const placement = computeObjectPlacement('base_cabinet', at)!;
  assert.ok(placement.wallRelative, 'the palette couples it to the wall');
  execute('object.place', { definitionId: 'base_cabinet', ...placement });
  execute('selection.duplicate', { ids: [cabinets()[0].id] });
  execute('selection.duplicate', { ids: [cabinets()[1].id] });
  const wallId = placement.wallRelative!.wallId;
  assert.equal(cabinets().filter((c) => c.wallRelative?.wallId === wallId).length, 3);
  return wallId;
}

test('Cmd+D on a full wall: the copy goes round the corner, against the next wall', () => {
  const wallId = kitchen();
  const last = cabinets().sort((a, b) => a.wallRelative!.distanceFromWallStart - b.wallRelative!.distanceFromWallStart)[2];
  const [id] = execute('selection.duplicate', { ids: [last.id] }) as string[];
  const copy = getShapes().find((s) => s.id === id)!;
  assert.ok(copy.wallRelative, 'the copy is "mot vägg"');
  assert.notEqual(copy.wallRelative!.wallId, wallId, 'on the next wall, not through the full one');
  const room = getShapes().find((s) => s.type === 'room') as FloorMapShape;
  const pts = (room.coordinates as { points: { x: number; y: number }[] }).points;
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const px = copy.metadata!.placementX as number, py = copy.metadata!.placementY as number;
  assert.ok(px > Math.min(...xs) && px < Math.max(...xs) && py > Math.min(...ys) && py < Math.max(...ys), 'inside the room');
});

test('Mängder leaves the skirting out behind the copy too (F407)', () => {
  kitchen();
  const room = () => getShapes().find((s) => s.type === 'room') as FloorMapShape;
  const before = roomTakeoff(room(), getShapes(), 2400);
  execute('selection.duplicate', { ids: [cabinets()[0].id] });
  const after = roomTakeoff(room(), getShapes(), 2400);
  assert.equal(Math.round(after.skirtingBehindObjectsMm - before.skirtingBehindObjectsMm), 600);
  assert.equal(Math.round(before.skirtingMm - after.skirtingMm), 600);
});
