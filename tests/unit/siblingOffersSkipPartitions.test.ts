/**
 * Nattvandraren 18 dec: a shower glass set to 2 000 offered "Same height on 4 more walls?" with Yes as the default,
 * one tap from lowering the bathroom's walls. A glass wall or a half wall standing in the room is no wall of the
 * room: it neither starts the height offer nor is a target for height, lower band or paint.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { wallHeightOffer, wallBandOffer } from '@/components/floormap/utils/siblings';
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
const w = (id: string, x1: number, y1: number, x2: number, y2: number, extra: Partial<FloorMapShape> = {}) =>
  ({ id, type: 'wall', planId: 'p', heightMM: 2400, thicknessMM: 100, coordinates: { x1: x1 * U, y1: y1 * U, x2: x2 * U, y2: y2 * U }, ...extra }) as unknown as FloorMapShape;
const room = {
  id: 'bath', type: 'room', planId: 'p', name: 'Badrum',
  coordinates: { points: [{ x: 0, y: 0 }, { x: 1800 * U, y: 0 }, { x: 1800 * U, y: 2400 * U }, { x: 0, y: 2400 * U }] },
} as unknown as FloorMapShape;
const walls = [w('n', 0, 0, 1800, 0), w('e', 1800, 0, 1800, 2400), w('s', 1800, 2400, 0, 2400), w('wst', 0, 2400, 0, 0)];
const glass = w('glass', 900, 0, 900, 900, { heightMM: 2000, thicknessMM: 10, metadata: { wallKind: 'partition' }, material: 'glass' } as Partial<FloorMapShape>);
const half = w('half', 0, 1500, 600, 1500, { heightMM: 1100, metadata: { wallKind: 'partition' } } as Partial<FloorMapShape>);

const base = { planId: 'p', worldToMm: (v: number) => v / U, faceName: (c: string, mm: number) => `${c} ${mm}`, colourName: () => '', bandName: () => '' };

function shapes() {
  const all = [room, ...walls, glass, half];
  useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: U }, currentPlanId: 'p', shapes: all });
  return all;
}

test('a shower glass at 2 000 offers nothing to the room walls', () => {
  const all = shapes();
  for (const side of ['front', 'back'] as const) {
    assert.equal(wallHeightOffer({ ...base, wall: glass, side, shapes: all }), null, side);
  }
});

test('a room wall at 2 250 offers the other room walls, never the glass or the half wall', () => {
  const all = shapes();
  const lowered = { ...walls[0], heightMM: 2250 } as FloorMapShape;
  const others = all.map((s) => (s.id === 'n' ? lowered : s));
  const offers = (['front', 'back'] as const).map((side) => wallHeightOffer({ ...base, wall: lowered, side, shapes: others })).filter(Boolean);
  assert.equal(offers.length, 1);
  assert.deepEqual(offers[0]!.targets.map((t) => t.id).sort(), ['e', 's', 'wst']);
});

test('tiles on a room wall are offered to the room walls, not to the glass', () => {
  const all = shapes();
  const tiled = { ...walls[1], sides: { front: { lower: { material: 'tile', heightMM: 2100 } }, back: { lower: { material: 'tile', heightMM: 2100 } } } } as unknown as FloorMapShape;
  const others = all.map((s) => (s.id === 'e' ? tiled : s));
  const offers = [wallBandOffer({ ...base, wall: tiled, side: 'front', roomId: 'bath', shapes: others })].filter(Boolean);
  assert.equal(offers.length, 1);
  assert.ok(offers[0]!.targets.length >= 3);
  for (const o of offers) assert.ok(o!.targets.every((t) => !t.id.startsWith('glass') && !t.id.startsWith('half')), JSON.stringify(o!.targets.map((t) => t.id)));
});
