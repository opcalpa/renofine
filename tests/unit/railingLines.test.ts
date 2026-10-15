/**
 * Railings on the plan: a run of railings bends round where two meet, stops
 * where it meets a wall, and gets a cap at a free end.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filletCorners, railingLines, railingRuns, type RailingSeg } from '@/components/floormap/editor/geometry/railingLines';
import type { Junction } from '@/components/floormap/editor/geometry/wallGraph';

// A balcony: facade wall F along y=0 from x=0..300; railings R1 (0,0)->(0,100), R2 (0,100)->(300,100), R3 (300,100)->(300,0).
const segs: RailingSeg[] = [
  { id: 'R1', a: { x: 0, y: 0 }, b: { x: 0, y: 100 }, thickness: 4 },
  { id: 'R2', a: { x: 0, y: 100 }, b: { x: 300, y: 100 }, thickness: 4 },
  { id: 'R3', a: { x: 300, y: 100 }, b: { x: 300, y: 0 }, thickness: 4 },
];
const junctions: Junction[] = [
  { id: 'j0', at: { x: 0, y: 0 }, ends: [{ wallId: 'R1', end: 'start' }, { wallId: 'F', end: 'start' }] },
  { id: 'j1', at: { x: 0, y: 100 }, ends: [{ wallId: 'R1', end: 'end' }, { wallId: 'R2', end: 'start' }] },
  { id: 'j2', at: { x: 300, y: 100 }, ends: [{ wallId: 'R2', end: 'end' }, { wallId: 'R3', end: 'start' }] },
  { id: 'j3', at: { x: 300, y: 0 }, ends: [{ wallId: 'R3', end: 'end' }, { wallId: 'F', end: 'end' }] },
];
const at = (id: string, end: 'start' | 'end') => junctions.find((j) => j.ends.some((e) => e.wallId === id && e.end === end));

test('three railings joined end to end are one run that ends on the facade at both ends', () => {
  const runs = railingRuns(segs, at);
  assert.equal(runs.length, 1);
  assert.deepEqual(runs[0].points, [{ x: 0, y: 0 }, { x: 0, y: 100 }, { x: 300, y: 100 }, { x: 300, y: 0 }]);
  assert.equal(runs[0].freeStart, false);
  assert.equal(runs[0].freeEnd, false);
});

test('the run is found the same whichever piece it starts from', () => {
  const runs = railingRuns([segs[2], segs[0], segs[1]], at);
  assert.equal(runs.length, 1);
  assert.equal(runs[0].points.length, 4);
});

test('a corner bends with the radius: the arc stays inside the corner and touches both legs', () => {
  const bent = filletCorners([{ x: 0, y: 0 }, { x: 0, y: 100 }, { x: 300, y: 100 }], 15, false);
  assert.ok(bent.length > 3);
  assert.deepEqual(bent[1], { x: 0, y: 85 });
  const last = bent[bent.length - 2];
  assert.ok(Math.abs(last.x - 15) < 1e-9 && Math.abs(last.y - 100) < 1e-9);
  // No point of the bend reaches the sharp corner.
  assert.ok(bent.every((p) => Math.hypot(p.x, p.y - 100) > 4));
});

test('two lines per run, and a cap only at a free end', () => {
  assert.equal(railingLines(segs, at, 15).length, 2);
  const lone = railingLines([{ id: 'X', a: { x: 0, y: 0 }, b: { x: 100, y: 0 }, thickness: 4 }], () => undefined, 15);
  assert.equal(lone.length, 4);
});

test('a short piece is never overshot by a large radius', () => {
  const bent = filletCorners([{ x: 0, y: 0 }, { x: 0, y: 10 }, { x: 10, y: 10 }], 1000, false);
  assert.ok(bent.every((p) => p.x >= -1e-9 && p.x <= 10 + 1e-9 && p.y >= -1e-9 && p.y <= 10 + 1e-9));
});
