/**
 * Fäste (Carl 17 dec: "alternativ för väggställda hyllplan och skrivbord att sätta dom med konsoler istället mot vägg
 * ... så att det går att dra och justera måtten mot väggen enligt dessa olika alternativ").
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { execute } from '@/components/floormap/editor/core/commands';
import { getShapes, resetHistory } from '@/components/floormap/editor/core/executor';
import { fixingUpdates } from '@/components/floormap/editor/objects/shelfFixing';
import { settleMove } from '@/components/floormap/editor/objects/settleMove';
import { objectPlacement } from '@/components/floormap/editor/objects/objectModel';
import { RAIL_GAP_MM, shelfFixingSolids, bracketXs } from '@/components/floormap/objectLibrary/grammar/fixingRules';
import { furnitureSolids } from '@/components/floormap/objectLibrary/grammar/furnitureRules';
import type { FloorMapShape } from '@/components/floormap/types';

const memory = new Map<string, string>();
(globalThis as { localStorage?: Storage }).localStorage ??= {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => void memory.set(k, String(v)),
  removeItem: (k: string) => void memory.delete(k),
  clear: () => memory.clear(),
  key: () => null,
  length: 0,
} as Storage;

const K = 0.1;
const reach = { capture: 150 * K, release: 250 * K, edge: 60 * K, alongMm: 60 };
const wall = (id: string, x1: number, y1: number, x2: number, y2: number) =>
  ({ id, type: 'wall', planId: 'plan', thicknessMM: 120, heightMM: 2500, coordinates: { x1: x1 * K, y1: y1 * K, x2: x2 * K, y2: y2 * K } }) as unknown as FloorMapShape;

function setUp(bottoms: number[]): string[] {
  useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K }, currentPlanId: 'plan', shapes: [wall('w', 0, 0, 4000, 0)], selectedShapeIds: [] });
  resetHistory();
  return bottoms.map((bottom) => {
    const rel = { wallId: 'w', distanceFromWallStart: 1000, perpendicularOffset: 60, width: 800, depth: 250, height: 18, elevationBottom: bottom };
    return execute('object.place', { definitionId: 'board_shelf', center: { x: 140, y: 18.5 }, rotation: 0, wallRelative: rel })!.id as string;
  });
}
const get = (id: string) => getShapes().find((s) => s.id === id)!;

test('Synliga konsoler: two angles under an 800 shelf, one more every 900 mm; the board stays its own size', () => {
  assert.equal(bracketXs(800).length, 2);
  assert.equal(bracketXs(2400).length, 4);
  const solids = shelfFixingSolids('brackets', 800, 250, 18);
  assert.deepEqual(solids[0], { x: 0, y: 0, z: 0, w: 800, d: 250, h: 18 }, 'the board');
  assert.ok(solids.slice(1).every((b) => b.z + b.h <= 0.01), 'the brackets under it');
  assert.equal(shelfFixingSolids('hidden', 800, 250, 18).length, 1, 'Dolda: only the board');
});

test('Skena: the shelf stands a rail off the wall, and keeps it when dragged along and to another wall', () => {
  const [id] = setUp([1200]);
  const was = get(id).wallRelative!.perpendicularOffset;
  execute('shape.update', { id, updates: fixingUpdates(get(id), 'rail', getShapes()) });
  assert.equal(get(id).metadata?.fixing, 'rail');
  assert.equal(get(id).wallRelative!.perpendicularOffset, was + RAIL_GAP_MM, 'out from the wall');
  const at = objectPlacement(get(id)).center;
  const r = settleMove({ shape: get(id), target: { x: at.x + 300 * K, y: at.y }, shapes: getShapes(), planId: 'plan', attached: true, free: false, reach });
  assert.equal(r.wallRelative?.perpendicularOffset, was + RAIL_GAP_MM, 'still out after a drag');
  execute('shape.update', { id, updates: fixingUpdates(get(id), 'brackets', getShapes()) });
  assert.equal(get(id).wallRelative!.perpendicularOffset, was, 'back against the wall');
  assert.equal(get(id).wallRelative!.standoffMM, undefined);
});

test('shelves above each other on rails share them: the lowest draws them up past the highest', () => {
  const ids = setUp([1000, 1400, 1800]);
  for (const id of ids) execute('shape.update', { id, updates: fixingUpdates(get(id), 'rail', getShapes()) });
  const spans = ids.map((id) => get(id).metadata?.rail as { up: number; down: number });
  assert.equal(spans[0].up, 1818 - 1018 + 100, 'up past the highest');
  assert.deepEqual([spans[1].up, spans[2].up], [0, 0], 'the others only their brackets');
  execute('shape.update', { id: ids[0], updates: fixingUpdates(get(ids[0]), 'hidden', getShapes()) });
  assert.equal(get(ids[0]).metadata?.rail, undefined);
  assert.ok((get(ids[1]).metadata?.rail as { up: number }).up > 0, 'the next one draws them now');
});

test('a desk on brackets has no legs, on brackets and one leg one, its corner form too', async () => {
  const { deskSolids } = await import('@/components/floormap/objectLibrary/grammar/deskRules');
  const legsOf = (s: { z: number; h: number }[]) => s.filter((b) => b.z === 0 && b.h > 600).length;
  assert.equal(legsOf(furnitureSolids({ kind: 'table' }, { w: 1200, d: 600, h: 740 }, false, undefined, 'brackets')!), 0);
  assert.equal(legsOf(furnitureSolids({ kind: 'table' }, { w: 1200, d: 600, h: 740 }, false, undefined, 'bracketsLeg')!), 1);
  assert.equal(legsOf(furnitureSolids({ kind: 'table' }, { w: 1200, d: 600, h: 740 })!), 4);
  const l = { side: 'right' as const, bodyMM: 600 };
  const onBrackets = deskSolids(l, 2400, 1400, 740, 'brackets');
  assert.equal(legsOf(onBrackets), 0);
  assert.ok(onBrackets.some((b) => b.x >= 2400 - 5 - 4 && b.y > 600), 'brackets on the side wall under the return');
  assert.equal(legsOf(deskSolids(l, 2400, 1400, 740, 'bracketsLeg')), 1);
});

test('a desk you sit at keeps the knees free: two legs at the ends of the front, one leg only in the middle', async () => {
  const { deskSolids, deskOutline } = await import('@/components/floormap/objectLibrary/grammar/deskRules');
  const legs = (s: { x: number; y: number; z: number; w: number; d: number; h: number }[]) => s.filter((b) => b.z === 0 && b.h > 600);
  // The knees: 600 wide across the middle of the front, 450 in from it, toward the wall (or the corner).
  const inKnees = (b: { x: number; y: number; w: number; d: number }, mid: [number, number], into: [number, number], along: [number, number]) => {
    const [cx, cy] = [b.x + b.w / 2 - mid[0], b.y + b.d / 2 - mid[1]];
    const depth = cx * into[0] + cy * into[1];
    const side = Math.abs(cx * along[0] + cy * along[1]);
    return depth > -50 && depth < 450 && side < 300;
  };
  const straight = furnitureSolids({ kind: 'table' }, { w: 1200, d: 600, h: 740 }, false, undefined, 'bracketsTwo')!;
  assert.equal(legs(straight).length, 2);
  assert.ok(legs(straight).every((b) => !inKnees(b, [600, 600], [0, -1], [1, 0])), 'a straight desk: the legs at the ends');

  const across = { side: 'right' as const, bodyMM: 600, look: 'across' as const };
  const [w, d] = [1200, 1200];
  // Its front from (0, 600) to (600, 1200); one sits in its middle facing the corner (1200, 0).
  const mid: [number, number] = [300, 900];
  const [into, along]: [[number, number], [number, number]] = [[Math.SQRT1_2, -Math.SQRT1_2], [Math.SQRT1_2, Math.SQRT1_2]];
  for (const base of ['legs', 'brackets', 'bracketsTwo'] as const) {
    assert.ok(legs(deskSolids(across, w, d, 740, base)).every((b) => !inKnees(b, mid, into, along)), `${base}: no leg where one sits`);
  }
  const two = legs(deskSolids(across, w, d, 740, 'bracketsTwo'));
  assert.equal(two.length, 2);
  const one = legs(deskSolids(across, w, d, 740, 'bracketsLeg'));
  assert.equal(one.length, 1);
  assert.ok(inKnees(one[0], mid, into, along), 'Ett ben across the corner: in the middle of the front, for a top nobody sits at');
  // Every leg under the top: its centre inside the outline.
  const outline = deskOutline(across, w, d);
  const inside = ([px, py]: [number, number]) =>
    outline.reduce((hit, [x1, y1], i) => {
      const [x2, y2] = outline[(i + 1) % outline.length];
      return (y1 > py) !== (y2 > py) && px < ((x2 - x1) * (py - y1)) / (y2 - y1) + x1 ? !hit : hit;
    }, false);
  for (const base of ['legs', 'bracketsTwo', 'bracketsLeg'] as const)
    assert.ok(legs(deskSolids(across, w, d, 740, base)).every((b) => inside([b.x + b.w / 2, b.y + b.d / 2])), `${base}: every leg under the top`);
  // Mirrored, the same.
  const left = legs(deskSolids({ ...across, side: 'left' }, w, d, 740, 'bracketsTwo'));
  assert.deepEqual(left.map((b) => Math.round(w - b.x - b.w)).sort(), two.map((b) => Math.round(b.x)).sort());
});

test('the wall view draws a desk on brackets with the legs where 3D stands them', async () => {
  const { furnitureElevation } = await import('@/components/floormap/objectLibrary/grammar/furnitureRules');
  const legRects = (base: 'bracketsTwo' | 'bracketsLeg', spec: Parameters<typeof furnitureElevation>[0]) =>
    furnitureElevation(spec, { w: 1200, d: 740 }, undefined, false, 'abstract', 0, undefined, base).filter((p) => p.t === 'rect' && p.line === 'outline' && (p as { h: number }).h > 600);
  assert.equal(legRects('bracketsTwo', { kind: 'table' }).length, 2);
  assert.equal(legRects('bracketsLeg', { kind: 'table' }).length, 1);
  assert.equal(legRects('bracketsTwo', { kind: 'table', l: { side: 'right', bodyMM: 600, look: 'across' } }).length, 2);
});
