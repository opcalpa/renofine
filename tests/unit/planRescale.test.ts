/**
 * "Planen är ritad i fel skala" (kalibrera-om-hela-planen): one factor about
 * one point, one undo step. 1,25 makes every drawn length × 1,25 and an area
 * × 1,5625; the walls keep their thickness, so a typed inside length is hit
 * exactly by factorForWallLength.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { execute } from '@/components/floormap/editor/core/commands';
import { getShapes, resetHistory, undo } from '@/components/floormap/editor/core/executor';
import { alongWallAfterScale, drawnIds, factorForWallLength, rowShiftsAfterScale } from '@/components/floormap/editor/core/planRescale';
import { wallFaceLengthMm } from '@/components/floormap/editor/geometry/faceLength';
import { roomsBesideWall } from '@/components/floormap/editor/geometry/wallSides';
import type { FloorMapShape, LineCoordinates } from '@/components/floormap/types';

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

const K = 0.1; // world units per mm
const T = 120; // wall thickness, mm
type Pt = { x: number; y: number };

function freshPlan() {
  useFloorMapStore.setState({
    scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K },
    currentPlanId: 'plan',
    shapes: [],
  });
  resetHistory();
  // A kitchen 3 200 × 2 400 inside: centre lines half a wall out.
  const h = T / 2;
  const pts = [[-h, -h], [3200 + h, -h], [3200 + h, 2400 + h], [-h, 2400 + h], [-h, -h]].map(([x, y]) => ({ x: x * K, y: y * K }));
  execute('wall.draw', { points: pts, thicknessMM: T });
  // A free note-like room drawn by hand elsewhere: its outline and stored area scale as they are.
  const free: Pt[] = [{ x: 5000, y: 0 }, { x: 7000, y: 0 }, { x: 7000, y: 1000 }, { x: 5000, y: 1000 }].map((p) => ({ x: p.x * K, y: p.y * K }));
  execute('shape.add', { shape: { id: 'free', type: 'room', planId: 'plan', coordinates: { points: free }, area: 2, metadata: { manualShape: true } } as unknown as FloorMapShape });
}

const centreMm = (w: FloorMapShape) => {
  const c = w.coordinates as LineCoordinates;
  return Math.hypot(c.x2 - c.x1, c.y2 - c.y1) / K;
};
const outlineM2 = (pts: Pt[]) => {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    a += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
  }
  return Math.abs(a) / 2 / (K * K) / 1e6;
};

test('skala om 1,25: alla längder × 1,25, ytor × 1,5625, ett Ångra tar tillbaka allt', () => {
  freshPlan();
  const before = JSON.stringify(getShapes());
  const walls = getShapes().filter((s) => s.type === 'wall');
  const lengths = new Map(walls.map((w) => [w.id, centreMm(w)]));
  const free = getShapes().find((s) => s.id === 'free')!;
  const freeArea = outlineM2((free.coordinates as { points: Pt[] }).points);

  const factor = execute('plan.rescale', { ids: drawnIds(getShapes(), 'plan'), about: { x: 0, y: 0 }, factor: 1.25 });
  assert.equal(factor, 1.25);
  for (const w of getShapes().filter((s) => s.type === 'wall')) {
    assert.ok(Math.abs(centreMm(w) - lengths.get(w.id)! * 1.25) < 0.01, `${w.id}: ${centreMm(w)} ≠ ${lengths.get(w.id)! * 1.25}`);
    assert.equal(w.thicknessMM, T);
  }
  const scaled = getShapes().find((s) => s.id === 'free')!;
  assert.ok(Math.abs(outlineM2((scaled.coordinates as { points: Pt[] }).points) - freeArea * 1.5625) < 1e-6);
  assert.ok(Math.abs((scaled.area ?? 0) - 2 * 1.5625) < 0.01);
  // The kitchen follows its walls: its area is its outline's, larger.
  const kitchen = getShapes().find((s) => s.type === 'room' && s.id !== 'free')!;
  const kitchenArea = outlineM2((kitchen.coordinates as { points: Pt[] }).points);
  assert.ok(Math.abs((kitchen.area ?? 0) - kitchenArea) < 0.05, `${kitchen.area} vs ${kitchenArea}`);
  assert.ok(kitchenArea > 7.68 * 1.5);

  undo();
  assert.equal(JSON.stringify(getShapes()), before);
});

test('skriv 4 000 på en 3 200-vägg: faktorn ger exakt 4 000 invändigt, väggarna lika tjocka', () => {
  freshPlan();
  const north = getShapes().find((s) => s.type === 'wall' && Math.abs((s.coordinates as LineCoordinates).y1 - (s.coordinates as LineCoordinates).y2) < 1e-6 && (s.coordinates as LineCoordinates).y1 < 0)!;
  const beside = roomsBesideWall(north, getShapes(), 'plan');
  const face = beside.front ? 'front' : 'back';
  assert.equal(wallFaceLengthMm(getShapes(), north.id, face), 3200);
  const factor = factorForWallLength(getShapes(), north.id, 4000, face)!;
  assert.ok(factor > 1.24 && factor < 1.25, `factor ${factor}`);
  execute('plan.rescale', { ids: drawnIds(getShapes(), 'plan'), about: { x: 0, y: 0 }, factor });
  assert.equal(wallFaceLengthMm(getShapes(), north.id, face), 4000);
});

test('på väggen: avståndet till närmaste hörn eller T står kvar, hörnet flyttar med planen', () => {
  // A wall 0–6 000 with a T at 2 000 (bathroom | kitchen). A basin centred at 1 500 stays 500 before the T.
  assert.equal(alongWallAfterScale(1500, [0, 6000, 2000], 1.25), 2500 - 500);
  // A cabinet flush in the far corner (centre 300 from the end) stays 300 from it.
  assert.equal(alongWallAfterScale(5700, [0, 6000, 2000], 1.25), 7500 - 300);
  // Near the start: unchanged.
  assert.equal(alongWallAfterScale(300, [0, 6000, 2000], 1.25), 300);
});

test('en rad skåp flyttar som en: inget glapp öppnas i raden', () => {
  // Wall 0–4 000: a row 0–2 400 from the start corner, a lone unit flush in the far corner.
  const units = [
    { id: 'a', start: 0, end: 600, side: 1 },
    { id: 'b', start: 600, end: 1200, side: 1 },
    { id: 'c', start: 1200, end: 1800, side: 1 },
    { id: 'd', start: 1800, end: 2400, side: 1 },
    { id: 'e', start: 3400, end: 4000, side: 1 },
  ];
  const s = rowShiftsAfterScale(units, [0, 4000], 1.25);
  for (const id of ['a', 'b', 'c', 'd']) assert.equal(s.get(id), 0);
  assert.equal(s.get('e'), 1000);
});

test('rimlighet: faktor 1, 0 eller 50 gör ingenting', () => {
  freshPlan();
  const ids = drawnIds(getShapes(), 'plan');
  for (const f of [1, 0, -2, 50, Number.NaN]) {
    assert.equal(execute('plan.rescale', { ids, about: { x: 0, y: 0 }, factor: f }), null);
  }
});
