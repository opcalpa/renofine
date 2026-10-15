/**
 * The worktop is counted from the base units under it: one per run, its
 * description read from the run's units, its length the run plus the end
 * overhangs, and the sink and hob over it listed as cut-outs.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { worktopLength, worktopRect, worktopRuns, type WallUnit } from '@/components/floormap/elevation/worktops';

const cab = (id: string, leftMM: number, extra: Partial<WallUnit> = {}): WallUnit => ({
  id, leftMM, widthMM: 600, bottomMM: 0, heightMM: 870, depthMM: 560, spec: { kind: 'cabinet' }, ...extra,
});

test('units edge to edge make one run; a gap starts another', () => {
  const runs = worktopRuns([cab('a', 0), cab('b', 600), cab('c', 2000)]);
  assert.deepEqual(runs.map((r) => r.ids), [['a', 'b'], ['c']]);
  assert.equal(runs[0].widthMM, 1200);
});

test("the run's description is its leftmost unit's that has one", () => {
  const [run] = worktopRuns([cab('a', 0), cab('b', 600, { worktop: { material: 'stone' } })]);
  assert.equal(run.spec?.material, 'stone');
});

test('length adds the end overhangs', () => {
  const [run] = worktopRuns([cab('a', 0, { worktop: { overhangLeftMM: 20, overhangRightMM: 30, overhangFrontMM: 40, thicknessMM: 12 } }), cab('b', 600)]);
  assert.equal(worktopLength(run), 1250);
  assert.deepEqual(worktopRect(run, 2400), { x: -20, y: 2400 - 870 - 12, w: 1250, h: 12 });
});

test('a wall cabinet carries no worktop', () => {
  assert.equal(worktopRuns([cab('w', 0, { bottomMM: 1400, heightMM: 700 })]).length, 0);
});

test('thickness follows the material until one is typed: stone 20, laminate 30', async () => {
  const { worktopThickness } = await import('@/components/floormap/elevation/worktops');
  assert.equal(worktopThickness(undefined), 30);
  assert.equal(worktopThickness({ material: 'marble' }), 20);
  assert.equal(worktopThickness({ material: 'stone' }), 20);
  assert.equal(worktopThickness({ material: 'laminate' }), 30);
  assert.equal(worktopThickness({ material: 'stone', thicknessMM: 30 }), 30);
});

test('"ingen bänkskiva här" on one cabinet: it carries none, and the run breaks there', () => {
  const runs = worktopRuns([cab('a', 0), cab('b', 600, { worktop: { none: true } }), cab('c', 1200)]);
  assert.deepEqual(runs.map((r) => r.ids), [['a'], ['c']]);
  // A lone 600 told so leaves no worktop at all (Carl's undeletable bit, 15 okt).
  assert.deepEqual(worktopRuns([cab('x', 0, { worktop: { none: true } })]), []);
});
