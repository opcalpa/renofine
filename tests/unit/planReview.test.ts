/**
 * Se över ritningen (editor/review/planReview.ts): geometry in, findings out, and
 * a finding's fix leaves nothing to find afterwards. A corner is closed along the
 * walls, never by turning one; walls side by side are no corner.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { planReview, type Finding } from '@/components/floormap/editor/review/planReview';
import { getWallGraph } from '@/components/floormap/editor/geometry/wallGraph';
import type { FloorMapShape, LineCoordinates } from '@/components/floormap/types';

const K = 0.1; // world units per mm
useFloorMapStore.setState({ currentPlanId: 'p', scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });

let n = 0;
const wall = (x1: number, y1: number, x2: number, y2: number, thicknessMM = 100): FloorMapShape =>
  ({ id: `w${++n}`, type: 'wall', planId: 'p', thicknessMM, coordinates: { x1: x1 * K, y1: y1 * K, x2: x2 * K, y2: y2 * K } }) as unknown as FloorMapShape;

const apply = (shapes: FloorMapShape[], f: Finding): FloorMapShape[] =>
  shapes.map((s) => {
    const c = f.fix?.changes.find((ch) => ch.id === s.id);
    return c ? ({ ...s, ...c.updates } as FloorMapShape) : s;
  });
const mm = (s: FloorMapShape) => {
  const c = s.coordinates as LineCoordinates;
  return [c.x1, c.y1, c.x2, c.y2].map((v) => Math.round(v / K));
};
const corners = (shapes: FloorMapShape[]) => planReview(shapes, 'p').filter((f) => f.kind === 'corner');

/** A 3 × 2 m rectangle of walls; `open` pulls the first wall's start back along itself. */
const box = (open = 0) => [wall(open, 0, 3000, 0), wall(3000, 0, 3000, 2000), wall(3000, 2000, 0, 2000), wall(0, 2000, 0, 0)];

test('a closed rectangle has nothing to look at', () => {
  assert.equal(planReview(box(), 'p').length, 0);
});

test('an L corner where both walls stop short is one finding; Rätta meets them where their lines cross', () => {
  const a = wall(80, 0, 3000, 0);
  const b = wall(0, 3000, 0, 60);
  const [f, ...rest] = corners([a, b]);
  assert.equal(rest.length, 0);
  assert.equal(f.text.key, 'planReview.corner');
  assert.equal(f.mm, 100);
  const after = apply([a, b], f);
  assert.deepEqual(mm(after[0]), [0, 0, 3000, 0]);
  assert.deepEqual(mm(after[1]), [0, 3000, 0, 0]);
  assert.equal(corners(after).length, 0);
});

test('a gap in a room loop closed by Rätta makes the loop a room', () => {
  const shapes = box(120);
  assert.equal(getWallGraph(shapes, 'p').faces.length, 0);
  const [f] = corners(shapes);
  assert.ok(f?.fix);
  const after = apply(shapes, f);
  assert.equal(corners(after).length, 0);
  assert.equal(getWallGraph(after, 'p').faces.length, 1);
});

test('ends closer than the drawn weld look closed but are said to be open', () => {
  const [f] = corners(box(20));
  assert.equal(f.text.key, 'planReview.cornerHidden');
  assert.equal(f.mm, 20);
});

test('a wall stopping short of another wall is run on straight to its centre line', () => {
  const across = wall(0, 0, 3000, 0);
  const stub = wall(1500, 2000, 1500, 150); // face at 50, so 100 mm short
  const [f] = corners([across, stub]);
  assert.equal(f.text.key, 'planReview.cornerToWall');
  assert.equal(f.mm, 100);
  const after = apply([across, stub], f);
  assert.deepEqual(mm(after[1]), [1500, 2000, 1500, 0]);
  assert.equal(corners(after).length, 0);
});

test('an end inside the other wall but off its centre line looks like a T and is said to be open (0 mm)', () => {
  const [f] = corners([wall(0, 0, 3000, 0), wall(1500, 2000, 1500, 30)]);
  assert.equal(f.text.key, 'planReview.cornerHidden');
  assert.equal(f.mm, 0);
});

test('ends further apart than 150 mm are a passage, not a slip', () => {
  assert.equal(corners(box(400)).length, 0);
});

test('a wall drawn on past another crosses it: the loop closes there, nothing to say', () => {
  assert.equal(corners([wall(0, 0, 3000, 0), wall(1500, 2000, 1500, -80)]).length, 0);
});

test('two walls side by side are no corner, and nothing is turned to make one', () => {
  assert.equal(corners([wall(0, 0, 2000, 0), wall(2000, 120, 4000, 120)]).length, 0);
});

test('a wall continuing another straight on is grown to it', () => {
  const a = wall(0, 0, 2000, 0);
  const b = wall(2080, 0, 4000, 0);
  const [f] = corners([a, b]);
  assert.ok(f);
  const after = apply([a, b], f);
  assert.equal(corners(after).length, 0);
  assert.deepEqual(mm(after[0]), [0, 0, 2080, 0]);
});

test('a dismissed finding is left out; its id survives a reload (same walls, same id)', () => {
  const shapes = box(120);
  const [f] = corners(shapes);
  assert.equal(planReview(shapes, 'p', [f.id]).length, 0);
  assert.equal(corners(shapes.map((s) => ({ ...s })))[0].id, f.id);
});

test('walls on another plan are not this plan’s business', () => {
  const other = box(120).map((s) => ({ ...s, planId: 'q' }) as FloorMapShape);
  assert.equal(planReview(other, 'p').length, 0);
});

// Våg 3a (agent A): 250 mm for an L, 150 for an end against a wall's side, side by side as "Dubbla väggar?", sort 4 sockel.
test('an L corner 200 mm short (the grid step) is still a slip where the two lines cross; Rätta closes it', () => {
  const a = wall(200, 0, 3000, 0);
  const b = wall(0, 3000, 0, 0);
  const [f, ...rest] = corners([a, b]);
  assert.equal(rest.length, 0);
  assert.equal(f.mm, 200);
  const after = apply([a, b], f);
  assert.deepEqual(mm(after[0]), [0, 0, 3000, 0]);
  assert.equal(corners(after).length, 0);
  // Past 250 it is a passage.
  assert.equal(corners([wall(300, 0, 3000, 0), wall(0, 3000, 0, 0)]).length, 0);
});

test('an end 200 mm short of another wall’s side stays a possible opening: 150 there', () => {
  const across = wall(0, 0, 3000, 0);
  assert.equal(corners([across, wall(1500, 2000, 1500, 250)]).length, 0); // face at 50: 200 short
  assert.equal(corners([across, wall(1500, 2000, 1500, 180)]).length, 1); // 130 short
});

test('two walls side by side are shown as "Dubbla väggar?", with no Rätta', () => {
  const shapes = [wall(0, 0, 2000, 0), wall(2000, 120, 4000, 120)];
  const doubles = planReview(shapes, 'p').filter((f) => f.kind === 'double');
  assert.equal(doubles.length, 1);
  assert.equal(doubles[0].text.key, 'planReview.double');
  assert.equal(doubles[0].mm, 120);
  assert.equal(doubles[0].fix, undefined);
  assert.equal(corners(shapes).length, 0);
  // A wall continuing another straight on is a corner, not a double.
  assert.equal(planReview([wall(0, 0, 2000, 0), wall(2080, 0, 4000, 0)], 'p').filter((f) => f.kind === 'double').length, 0);
});

test('a wall drawn over part of another, both ends joined, is one wall drawn twice (Treor, Cowork F605)', () => {
  // A box whose bottom side is two walls on one line overlapping 700 mm; a stem on each piece joins their inner ends.
  const left = wall(0, 0, 2000, 0);
  const right = wall(1300, 0, 3000, 0);
  const shapes = [left, right, wall(3000, 0, 3000, 2000), wall(3000, 2000, 0, 2000), wall(0, 2000, 0, 0), wall(1300, 0, 1300, 2000), wall(2000, 0, 2000, 2000)];
  const doubles = planReview(shapes, 'p').filter((f) => f.kind === 'double');
  assert.equal(doubles.length, 1);
  assert.equal(doubles[0].text.key, 'planReview.doubleOnTop');
  assert.equal(doubles[0].mm, 700);
  assert.deepEqual(doubles[0].fix?.merge?.ids, [left.id, right.id].sort());
  // Side by side on one line with a gap between the bodies is no wall drawn twice.
  const apart = [wall(0, 0, 2000, 0), wall(1300, 150, 3000, 150)];
  assert.equal(planReview(apart, 'p').filter((f) => f.text.key === 'planReview.doubleOnTop').length, 0);
});
