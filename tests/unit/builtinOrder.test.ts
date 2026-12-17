/**
 * Both orders (Carl 17 dec: "antingen ritar hyllan först och sen kommer på att man vill ha in en tv eller skrivbord
 * ... eller tvärt om börjar med skrivbordet och tv och ritar hyllan runt dom"): through the real placing path.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { getShapes, resetHistory } from '@/components/floormap/editor/core/executor';
import { computeObjectPlacement, placeObjectWithLinkage } from '@/components/floormap/editor/objects/placeObject';
import { objectGrammarContext } from '@/components/floormap/editor/objects/objectModel';
import { objectSize } from '@/components/floormap/editor/objects/objectSize';
import '@/components/floormap/editor/objects/builtinAround';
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
const wall = { id: 'w', type: 'wall', planId: 'plan', thicknessMM: 120, heightMM: 2500, coordinates: { x1: 0, y1: 0, x2: 5000 * K, y2: 0 } } as unknown as FloorMapShape;
const fresh = () => {
  useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K }, currentPlanId: 'plan', shapes: [wall] });
  resetHistory();
};
/** Dropped from the library at a point in front of the wall, mm. */
const drop = (id: string, alongMM: number, outMM = 250) => {
  const p = computeObjectPlacement(id, { x: alongMM * K, y: outMM * K });
  assert.ok(p?.wallRelative, `${id} lands on the wall`);
  return placeObjectWithLinkage(id, p!)!;
};
const of = (id: string) => getShapes().find((s) => s.metadata?.unifiedObjectId === id)!;
const report = () => {
  const b = of('builtin_bookcase');
  const desk = of('furniture_desk');
  return {
    holes: (objectGrammarContext(b).builtin?.holes ?? []).map((h) => h.kind),
    width: objectSize(b)!.width,
    deskOn: desk ? { start: desk.wallRelative?.distanceFromWallStart, out: desk.wallRelative?.perpendicularOffset, legs: objectGrammarContext(desk).tableBase } : null,
  };
};

test('A: the bookcase first, then a desk and a TV dropped into it', () => {
  fresh();
  drop('builtin_bookcase', 2500);
  drop('furniture_desk', 1500, 400);
  drop('furniture_tv', 3500, 100);
  const r = report();
  console.error('A', JSON.stringify(r));
  assert.ok(r.width > 4800, `the bookcase fills the wall: ${r.width}`);
  assert.deepEqual([...r.holes].sort(), ['desk', 'tv']);
  assert.equal(r.deskOn!.legs, 'builtIn');
  assert.ok(Math.abs(r.deskOn!.start! - 900) < 60, `the desk stays where it was dropped: ${r.deskOn!.start}`);
});

test('B: a desk and a TV first, then the bookcase drawn round them', () => {
  fresh();
  drop('furniture_desk', 1500, 400);
  drop('furniture_tv', 3500, 100);
  drop('builtin_bookcase', 2500);
  const r = report();
  console.error('B', JSON.stringify(r));
  assert.ok(r.width > 4800, `the bookcase fills the wall past them: ${r.width}`);
  assert.deepEqual([...r.holes].sort(), ['desk', 'tv']);
  assert.equal(r.deskOn!.legs, 'builtIn');
});
