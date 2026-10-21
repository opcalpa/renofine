/**
 * "Ben" under a base unit (cabinet-plinth-height-and-run, beslut 21 okt): the
 * body stands on legs as high as the plinth it stood on, so the total height
 * and the worktop stay; no plinth is drawn, the wall view draws legs and an
 * open space under the body. A row saved before with `plinthMM: 0` and no
 * `legsMM` keeps meaning what it did: no plinth, no legs, the body on the
 * floor at its stored 720.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FloorMapShape } from '@/components/floormap/types';
import { worldFromWallRelative, objectGrammarContext } from '@/components/floormap/editor/objects/objectModel';
import { objectSize, plinthUpdates } from '@/components/floormap/editor/objects/objectSize';
import { elevationPrims, frontHeightOf, legsUnderMM, plinthUnderMM, standUnderMM } from '@/components/floormap/objectLibrary/grammar/rules';
import { getUnifiedObjectById } from '@/components/floormap/objectLibrary';
import { resolveSceneObject } from '@/components/floormap/3d/utils/sceneObjects';

const U = 0.1;
const wall = { id: 'w', type: 'wall', coordinates: { x1: 0, y1: 0, x2: 4000 * U, y2: 0 }, thicknessMM: 100 } as FloorMapShape;

function unit(id: string, height: number, meta: Record<string, unknown> = {}): FloorMapShape {
  const wallRelative = { wallId: 'w', distanceFromWallStart: 0, perpendicularOffset: 50, width: 600, depth: 600, height, elevationBottom: 0 };
  const { center, rotation } = worldFromWallRelative(wallRelative, wall)!;
  return {
    id,
    type: 'freehand',
    coordinates: { points: [center, { x: center.x + 1, y: center.y + 1 }] },
    rotation,
    wallRelative,
    metadata: { isUnifiedObject: true, unifiedObjectId: 'base_cabinet', placementX: center.x, placementY: center.y, elevationHeight: height, elevationBottom: 0, ...meta },
  } as unknown as FloorMapShape;
}

const base = getUnifiedObjectById('base_cabinet')!.grammar;
const after = (s: FloorMapShape, mm: number) => ({ ...s, ...plinthUpdates(s, mm, [wall, s]) }) as FloorMapShape;
const ctxOf = (s: FloorMapShape) => objectGrammarContext(s);
const h = (s: FloorMapShape) => objectSize(s)!.height!;

test('Ben from a 150 plinth: 870 stays, the body 720 stands on 150 legs, no plinth', () => {
  const legs = after(unit('a', 870), 0);
  assert.equal(h(legs), 870);
  assert.equal(legs.metadata?.plinthMM, 0);
  assert.equal(legs.metadata?.legsMM, 150);
  assert.equal(plinthUnderMM(base, 870, ctxOf(legs)), 0);
  assert.equal(legsUnderMM(base, 870, ctxOf(legs)), 150);
  assert.equal(standUnderMM(base, 870, ctxOf(legs)), 150);
  assert.equal(frontHeightOf(base, 870, ctxOf(legs)), 720);
});

test('Ben from a 200 plinth keeps 920: legs as high as the plinth was', () => {
  const legs = after(after(unit('a', 870), 200), 0);
  assert.equal(h(legs), 920);
  assert.equal(legs.metadata?.legsMM, 200);
  assert.equal(frontHeightOf(base, 920, ctxOf(legs)), 720);
});

test('back from legs to a plinth: the legs go, the body stays 720', () => {
  const plinth = after(after(unit('a', 870), 0), 100);
  assert.equal(h(plinth), 820);
  assert.equal(plinth.metadata?.legsMM, undefined);
  assert.equal(frontHeightOf(base, 820, ctxOf(plinth)), 720);
});

test('an old row with plinthMM 0 and no legsMM is untouched: 720 on the floor, nothing under it', () => {
  const old = unit('old', 720, { plinthMM: 0 });
  assert.equal(plinthUnderMM(base, 720, ctxOf(old)), 0);
  assert.equal(legsUnderMM(base, 720, ctxOf(old)), 0);
  assert.equal(frontHeightOf(base, 720, ctxOf(old)), 720);
  const prims = elevationPrims(base!, { w: 600, d: 720 }, ctxOf(old));
  assert.equal((prims[0] as { h: number }).h, 720, 'the body is drawn to the floor');
  // In 3D: no plinth, no legs.
  const scene = resolveSceneObject(old, U)!;
  assert.equal(scene.plinthMM, 0);
  assert.equal(scene.legsMM, 0);
});

test('the wall view draws the body above the legs and two legs under it, no plinth', () => {
  const legs = after(unit('a', 870), 0);
  const prims = elevationPrims(base!, { w: 600, d: 870 }, ctxOf(legs));
  const body = prims[0] as { t: string; y: number; h: number };
  assert.equal(body.t, 'rect');
  assert.equal(body.h, 720, 'the body ends 150 above the floor');
  const legRects = prims.filter((p) => p.t === 'rect' && (p as { y: number }).y === 720 && (p as { h: number }).h === 150);
  assert.equal(legRects.length, 2);
  // In 3D: legs, no plinth.
  const scene = resolveSceneObject(legs, U)!;
  assert.equal(scene.plinthMM, 0);
  assert.equal(scene.legsMM, 150);
});
