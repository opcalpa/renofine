/**
 * The body stands ON the plinth (Carl 2026-10-21, cabinet-plinth-height-and-run):
 * a unit's stored height is body + plinth, so a new plinth lifts the unit and
 * the worktop on it — 100 → 820, 150 → 870, 200 → 920 with the 720 body — and
 * a row saved before (870, no plinth of its own) is drawn exactly as it was:
 * 720 body on the standard 150 plinth.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FloorMapShape } from '@/components/floormap/types';
import { worldFromWallRelative, objectGrammarContext } from '@/components/floormap/editor/objects/objectModel';
import { objectSize, plinthUpdates } from '@/components/floormap/editor/objects/objectSize';
import { frontHeightOf, plinthUnderMM, PLINTH_MM } from '@/components/floormap/objectLibrary/grammar/rules';
import { worktopRuns } from '@/components/floormap/elevation/worktops';
import { getUnifiedObjectById } from '@/components/floormap/objectLibrary';
import { plinthRowPatches, plinthTargets } from '@/components/floormap/elevation/plinthRow';

const U = 0.1;
const wall = { id: 'w', type: 'wall', coordinates: { x1: 0, y1: 0, x2: 4000 * U, y2: 0 }, thicknessMM: 100 } as FloorMapShape;

function unit(id: string, defId: string, from: number, height: number, plinthMM?: number, bottom = 0): FloorMapShape {
  const wallRelative = { wallId: 'w', distanceFromWallStart: from, perpendicularOffset: 50, width: 600, depth: 600, height, elevationBottom: bottom };
  const { center, rotation } = worldFromWallRelative(wallRelative, wall)!;
  return {
    id,
    type: 'freehand',
    coordinates: { points: [center, { x: center.x + 1, y: center.y + 1 }] },
    rotation,
    wallRelative,
    metadata: {
      isUnifiedObject: true,
      unifiedObjectId: defId,
      placementX: center.x,
      placementY: center.y,
      elevationHeight: height,
      elevationBottom: bottom,
      ...(plinthMM === undefined ? {} : { plinthMM }),
    },
  } as unknown as FloorMapShape;
}

const base = getUnifiedObjectById('base_cabinet')!.grammar;
const body = (s: FloorMapShape) => frontHeightOf(base, objectSize(s)!.height!, objectGrammarContext(s));
const after = (s: FloorMapShape, mm: number) => ({ ...s, ...plinthUpdates(s, mm, [wall, s]) }) as FloorMapShape;

test('a row saved before the change keeps its 870: a 720 body on the standard 150 plinth', () => {
  const old = unit('old', 'base_cabinet', 0, 870);
  assert.equal(PLINTH_MM, 150);
  assert.equal(objectSize(old)!.height, 870);
  assert.equal(plinthUnderMM(base, 870, objectGrammarContext(old)), 150);
  assert.equal(body(old), 720);
});

test('the plinth lifts the unit: 100 → 820, 150 → 870, 200 → 920, the body stays 720', () => {
  const old = unit('a', 'base_cabinet', 0, 870);
  for (const [mm, total] of [[100, 820], [150, 870], [200, 920]] as const) {
    const next = after(old, mm);
    assert.equal(objectSize(next)!.height, total, `plinth ${mm}`);
    assert.equal(next.metadata?.plinthMM, mm);
    assert.equal(body(next), 720, `body on plinth ${mm}`);
  }
  // And back again: 200 then 100 is 820, not 770.
  assert.equal(objectSize(after(after(old, 200), 100))!.height, 820);
});

test('legs (Ben, beslut 21 okt): no plinth, the body stands on legs as high as the plinth was; the worktop stays', () => {
  const legs = after(unit('a', 'base_cabinet', 0, 870), 0);
  assert.equal(objectSize(legs)!.height, 870);
  assert.equal(legs.metadata?.legsMM, 150);
  assert.equal(plinthUnderMM(base, 870, objectGrammarContext(legs)), 0);
  assert.equal(body(legs), 720);
});

test('the worktop lies on the units: its underside follows the plinth', () => {
  const units = (h: number) => [0, 600, 1200].map((left) => ({ leftMM: left, widthMM: 600, bottomMM: 0, heightMM: h, spec: base }));
  assert.equal(worktopRuns(units(870))[0].bottomMM, 870);
  assert.equal(worktopRuns(units(920))[0].bottomMM, 920);
  assert.equal(worktopRuns(units(820))[0].bottomMM, 820);
});

test('wall cabinets and tall units: no plinth to lift', () => {
  const wallCab = getUnifiedObjectById('wall_cabinet')!.grammar;
  assert.equal(plinthUnderMM(wallCab, 700, { bottomMM: 1400 }), 0);
  assert.equal(plinthUnderMM(base, 400, { bottomMM: 0 }), 0);
});

test('the pick goes to the whole kitchen wall: the units on a plinth, past a gap, not the wall cabinets', () => {
  const a = unit('a', 'base_cabinet', 0, 870);
  const b = unit('b', 'base_cabinet', 1200, 870);
  const hung = unit('h', 'wall_cabinet', 0, 700, undefined, 1400);
  assert.deepEqual(plinthTargets(['a'], [], [wall, a, b, hung]), ['a', 'b']);
});

test('the sink and the hob on the worktop are lifted with the units; a basin past the fridge and the outlets stay', () => {
  const a = unit('a', 'base_cabinet', 0, 870);
  const b = unit('b', 'base_cabinet', 1200, 870);
  const sink = unit('sink', 'kitchen_sink', 400, 200, undefined, 900);
  const hob = unit('hob', 'cooktop', 600, 50, undefined, 900); // over the gap, edge to edge with b
  const basin = unit('basin', 'plumbing_sink', 2400, 200, undefined, 850); // 600 past b
  const outlet = unit('outlet', 'double_outlet', 100, 80, undefined, 200);
  const shapes = [wall, a, b, sink, hob, basin, outlet];
  const patches = plinthRowPatches(plinthTargets(['a'], [], shapes), 200, shapes);
  const bottomOf = (id: string) => patches.find((p) => p.id === id)?.updates.wallRelative?.elevationBottom;
  assert.deepEqual(patches.map((p) => p.id).sort(), ['a', 'b', 'hob', 'sink']);
  assert.equal(bottomOf('sink'), 950);
  assert.equal(bottomOf('hob'), 950);
  assert.equal(patches.find((p) => p.id === 'b')?.updates.wallRelative?.height, 920);
});
