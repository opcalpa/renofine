/**
 * The worktop is counted from the base units under it: one per run, its
 * description read from the run's units, its length the run plus the end
 * overhangs, and the sink and hob over it listed as cut-outs.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { worktopCutouts, worktopDepth, worktopLength, worktopRect, worktopRuns, type WallUnit } from '@/components/floormap/elevation/worktops';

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

test('length adds the end overhangs, depth the front one', () => {
  const [run] = worktopRuns([cab('a', 0, { worktop: { overhangLeftMM: 20, overhangRightMM: 30, overhangFrontMM: 40, thicknessMM: 12 } }), cab('b', 600)]);
  assert.equal(worktopLength(run), 1250);
  assert.equal(worktopDepth(run), 600);
  assert.deepEqual(worktopRect(run, 2400), { x: -20, y: 2400 - 870 - 12, w: 1250, h: 12 });
});

test('a sink and a hob standing over the run are its cut-outs; one beside it is not', () => {
  const units = [cab('a', 0), cab('b', 600), cab('c', 1200)];
  const [run] = worktopRuns(units);
  const sink: WallUnit = { leftMM: 50, widthMM: 500, bottomMM: 900, heightMM: 200, spec: { kind: 'sink' } };
  const hob: WallUnit = { leftMM: 1200, widthMM: 600, bottomMM: 900, heightMM: 10, spec: { kind: 'hob' } };
  const away: WallUnit = { leftMM: 2500, widthMM: 600, bottomMM: 900, heightMM: 10, spec: { kind: 'hob' } };
  assert.deepEqual(worktopCutouts(run, [...units, sink, hob, away]), [{ kind: 'sink', widthMM: 500 }, { kind: 'hob', widthMM: 600 }]);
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
