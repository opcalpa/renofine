/**
 * Ursprung: which drawing a part came from, read out of older imports too, and
 * whether the user has changed it since the drawing drew it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawingsOnPlan, originOf, openingHandEdited, revLetter, similarDrawingName, wallHandEdited } from '@/components/floormap/editor/drawingOrigin';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1; // world units per mm
const wall = (id: string, metadata: Record<string, unknown>, x2 = 4000) =>
  ({ id, type: 'wall', planId: 'p', thicknessMM: 120, metadata, coordinates: { x1: 0, y1: 0, x2: x2 * K, y2: 0 } }) as unknown as FloorMapShape;

test('an import from before origins existed is still its drawing, rev A', () => {
  assert.deepEqual(originOf(wall('a', { importId: 'vector-import-1760000000000' })), { drawingId: 'vector-import-1760000000000', kind: 'plan', rev: 1 });
  assert.deepEqual(originOf(wall('b', { traceId: 'trace-x' })), { drawingId: 'trace-x', kind: 'plan', rev: 1 });
  assert.equal(originOf(wall('c', { importId: 'elevation-import-1' }))?.kind, 'elevation');
  assert.equal(originOf(wall('d', {})), null, 'drawn by hand: no drawing');
  assert.deepEqual(originOf(wall('e', { importId: 'x', origin: { drawingId: 'D', kind: 'plan', rev: 2 } })), { drawingId: 'D', kind: 'plan', rev: 2 });
});

test('a wall moved more than 5 mm since the import drew it is changed by hand; never remembered is not', () => {
  const drawnAs = { x1: 0, y1: 0, x2: 4000 * K, y2: 0, thicknessMM: 120 };
  assert.equal(wallHandEdited(wall('a', { drawnAs }), 1 / K), false);
  assert.equal(wallHandEdited(wall('a', { drawnAs }, 4004), 1 / K), false, '4 mm is rounding');
  assert.equal(wallHandEdited(wall('a', { drawnAs }, 4300), 1 / K), true);
  assert.equal(wallHandEdited(wall('a', {}, 4300), 1 / K), false);
});

test('an opening slid, widened or made a window is changed by hand', () => {
  const o = (t: number, widthMM: number, kind = 'door') =>
    ({ id: 'o', type: 'opening', parentWallId: 'w', positionOnWall: t, openingKind: kind, metadata: { widthMM, drawnAs: { wallId: 'w', t: 0.5, widthMM: 900, kind: 'door' } } }) as unknown as FloorMapShape;
  assert.equal(openingHandEdited(o(0.5, 900), 4000), false);
  assert.equal(openingHandEdited(o(0.55, 900), 4000), true);
  assert.equal(openingHandEdited(o(0.5, 1000), 4000), true);
  assert.equal(openingHandEdited(o(0.5, 900, 'window'), 4000), true);
});

test('file names of the same drawing: revision marks and dates do not count', () => {
  assert.equal(similarDrawingName('plan-rev-a.pdf', 'plan-rev-b.pdf'), true);
  assert.equal(similarDrawingName('Furusundsgatan 14 plan.pdf', 'Furusundsgatan 14 plan rev B.pdf'), true);
  assert.equal(similarDrawingName('A-layout-revA.pdf', 'A-layout-revB.pdf'), true);
  assert.equal(similarDrawingName('Planlösning 20261001.pdf', 'Planlösning 20261020.pdf'), true);
  assert.equal(similarDrawingName('vektorplan-tre-rum.pdf', 'vektorplan-tre-rum.pdf'), true);
  assert.equal(similarDrawingName('kök väggvy.pdf', 'Furusundsgatan 14 plan.pdf'), false);
  assert.equal(similarDrawingName('elplan.pdf', null), false);
});

test('the drawings on a plan, with their latest revision and name', () => {
  const shapes = [
    wall('a', { importId: 'i1', importName: 'plan.pdf' }),
    wall('b', { importId: 'i2', importName: 'plan rev B.pdf', origin: { drawingId: 'i1', kind: 'plan', rev: 2 } }),
    wall('c', {}),
  ];
  assert.deepEqual(drawingsOnPlan(shapes, 'p'), [{ drawingId: 'i1', kind: 'plan', rev: 2, name: 'plan rev B.pdf', walls: 2 }]);
  assert.equal(revLetter(2), 'B');
});
