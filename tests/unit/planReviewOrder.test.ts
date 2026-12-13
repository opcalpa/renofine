/**
 * Se över ritningen after the UX-rond 4 Dec (sketch accepted 6 Dec): a wall a metre thick is the first question,
 * with a fix that says what it does; the small sure things are their own group; an import's tidying rights them
 * as one Ångra step and the plan remembers how many.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { planReview, SMALL_KINDS } from '@/components/floormap/editor/review/planReview';
import { canUndoTidy, fixFinding, tidyAfterImport, undoTidy } from '@/components/floormap/editor/review/reviewActions';
import { getShapes, resetHistory, undo } from '@/components/floormap/editor/core/executor';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });

const wall = (id: string, x1: number, y1: number, x2: number, y2: number, thicknessMM = 180) =>
  ({ id, type: 'wall', planId: 'p', thicknessMM, heightMM: 2400, coordinates: { x1: x1 * K, y1: y1 * K, x2: x2 * K, y2: y2 * K } }) as unknown as FloorMapShape;

const setPlan = (shapes: FloorMapShape[]) => {
  useFloorMapStore.setState({ shapes, currentPlanId: 'p', plans: [{ id: 'p', name: 'Plan 1', viewSettings: {} }] as never });
  resetHistory();
};

test('a wall a metre thick comes first, and its fix gives it the outer walls\' thickness', () => {
  const shapes = [wall('top', 0, 0, 4000, 60), wall('right', 4000, 60, 4000, 3000), wall('bottom', 4000, 3000, 0, 3000, 1040), wall('left', 0, 3000, 0, 0)];
  const found = planReview(shapes, 'p');
  assert.equal(found[0].kind, 'thick');
  assert.deepEqual(found[0].fix?.changes, [{ id: 'bottom', updates: { thicknessMM: 180 } }]);
  assert.equal(found[0].fixText?.vars?.mm, 180);
  assert.ok(!SMALL_KINDS.includes('thick'));
  assert.ok(found.some((f) => f.kind === 'slant' && SMALL_KINDS.includes(f.kind)));
});

test('the import\'s tidying straightens the askew wall in one step, remembers it, and Ångra takes it back', () => {
  setPlan([wall('top', 0, 0, 4000, 60), wall('right', 4000, 60, 4000, 3000), wall('bottom', 4000, 3000, 0, 3000), wall('left', 0, 3000, 0, 0)]);
  const before = JSON.stringify(getShapes());
  tidyAfterImport();
  assert.equal(planReview(getShapes(), 'p').filter((f) => f.kind === 'slant').length, 0);
  const tidied = useFloorMapStore.getState().plans[0].viewSettings?.reviewTidied;
  assert.equal(tidied?.kinds.slant, 1);
  assert.ok(canUndoTidy());
  undoTidy();
  assert.equal(JSON.stringify(getShapes()), before);
  assert.equal(useFloorMapStore.getState().plans[0].viewSettings?.reviewTidied, undefined);
});

test('a wall a metre thick is never tidied on its own: it stays a question', () => {
  setPlan([wall('a', 0, 0, 4000, 0, 1040)]);
  tidyAfterImport();
  assert.equal(getShapes()[0].thicknessMM, 1040);
  assert.equal(planReview(getShapes(), 'p')[0].kind, 'thick');
});

test('Rätta on a gap draws the piece and joins it to the wall it continues, in one Ångra step (Gotlandsgatan 13 dec)', () => {
  const boundary = { ...wall('gap', 1800, 0, 2100, 0, 1), metadata: { wallKind: 'boundary' } } as unknown as FloorMapShape;
  setPlan([wall('a', 0, 0, 1800, 0), boundary, wall('b', 2100, 0, 4000, 0), wall('right', 4000, 0, 4000, 3000), wall('bottom', 4000, 3000, 0, 3000), wall('left', 0, 3000, 0, 0)]);
  const gap = planReview(getShapes(), 'p').find((f) => f.kind === 'gap');
  assert.ok(gap, 'the gap is a row');
  fixFinding(gap);
  const after = planReview(getShapes(), 'p').map((f) => f.kind);
  assert.ok(!after.includes('gap') && !after.includes('inline'), `no second question about the same pieces: ${after.join(', ')}`);
  const top = getShapes().filter((s) => s.type === 'wall' && Math.abs((s.coordinates as { y1: number }).y1) < 1e-9 && Math.abs((s.coordinates as { y2: number }).y2) < 1e-9);
  assert.equal(top.length, 1, 'the top is one wall');
  undo();
  assert.equal(getShapes().filter((s) => s.type === 'wall').length, 6, 'one Ångra brings back the boundary and both pieces');
});
