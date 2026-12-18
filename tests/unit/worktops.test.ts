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

test('a dresser carries no worktop, alone or beside base units', () => {
  const dresser = (id: string, leftMM: number) => cab(id, leftMM, { heightMM: 800, depthMM: 420, spec: { kind: 'cabinet', front: 'drawers', loose: true } });
  assert.equal(worktopRuns([dresser('d', 0)]).length, 0);
  assert.deepEqual(worktopRuns([cab('a', 0), dresser('d', 600), cab('b', 1400)]).map((r) => r.ids), [['a'], ['b']]);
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

test('the demo row: one worktop over cabinets, dishwasher, sink and hob, not 2 400 in three pieces', () => {
  // Våg 4: 3 600 of units under a 2 400 worktop. The sink and the hob sit at counter height with no
  // cabinet drawn under them; the row is still one top, the fridge ends it.
  const sink: WallUnit = { id: 'sink', leftMM: 1200, widthMM: 800, bottomMM: 900, heightMM: 200, depthMM: 500, spec: { kind: 'sink' } as WallUnit['spec'] };
  const hob: WallUnit = { id: 'hob', leftMM: 2500, widthMM: 600, bottomMM: 900, heightMM: 50, depthMM: 520, spec: { kind: 'hob' } as WallUnit['spec'] };
  const runs = worktopRuns([
    cab('a', 100),
    cab('dw', 700, { heightMM: 820, spec: { kind: 'appliance', code: 'dishwasher', front: 'panel' } as WallUnit['spec'] }),
    sink,
    cab('b', 1900),
    hob,
    cab('c', 3100),
    cab('fridge', 3700, { heightMM: 1850, spec: { kind: 'appliance', code: 'fridge', front: 'tall' } as WallUnit['spec'] }),
  ]);
  assert.equal(runs.length, 1);
  assert.equal(runs[0].leftMM, 100);
  assert.equal(runs[0].widthMM, 3600);
  assert.equal(runs[0].bottomMM, 870, 'the sink does not lift the top');
  assert.deepEqual(runs[0].ids, ['a', 'dw', 'b', 'c'], 'what holds it up; the sink and hob are cut-outs');
});

test('an oven or a freezer under the bench carries the worktop on; a washer alone gets none', () => {
  const oven = cab('oven', 600, { heightMM: 600, bottomMM: 100, spec: { kind: 'appliance', code: 'oven', front: 'oven' } as WallUnit['spec'] });
  const freezer = cab('freezer', 1200, { heightMM: 850, spec: { kind: 'appliance', code: 'freezer', front: 'tall' } as WallUnit['spec'] });
  const [run] = worktopRuns([cab('a', 0), oven, freezer]);
  assert.equal(run.widthMM, 1800);
  assert.equal(run.bottomMM, 870);
  const washer = cab('washer', 0, { heightMM: 850, spec: { kind: 'appliance', code: 'washer', front: 'drum' } as WallUnit['spec'] });
  assert.deepEqual(worktopRuns([washer]), []);
});

test('"Dela här": a joint after a cabinet starts a new piece there, even edge to edge (Carl 11 dec)', () => {
  const runs = worktopRuns([cab('a', 0), cab('b', 600, { worktop: { jointAfter: true } }), cab('c', 1200), cab('d', 1800)]);
  assert.deepEqual(runs.map((r) => r.ids), [['a', 'b'], ['c', 'd']]);
  assert.equal(runs[0].widthMM, 1200);
  assert.equal(runs[0].jointAfterId, 'b');
  assert.equal(runs[1].leftMM, 1200);
  assert.equal(runs[1].jointAfterId, undefined);
});

test('a hob across the joint stays in the piece it starts in, and that piece still ends at the joint', () => {
  const hob: WallUnit = { id: 'hob', leftMM: 900, widthMM: 600, bottomMM: 900, heightMM: 50, depthMM: 520, spec: { kind: 'hob' } as WallUnit['spec'] };
  const runs = worktopRuns([cab('a', 0), cab('b', 600, { worktop: { jointAfter: true } }), hob, cab('c', 1200)]);
  assert.deepEqual(runs.map((r) => [r.leftMM, r.widthMM]), [[0, 1200], [1200, 600]]);
});

test('the joint is never part of the piece description handed on', () => {
  const [run] = worktopRuns([cab('a', 0, { worktop: { material: 'stone', jointAfter: true } })]);
  assert.deepEqual(run.spec, { material: 'stone' });
});

test('worktopOf reads the joint from its own key only: a copied jointAfter in the description cuts nothing', async () => {
  const { worktopOf } = await import('@/components/floormap/elevation/worktops');
  assert.deepEqual(worktopOf({ worktop: { material: 'stone', jointAfter: true } }), { material: 'stone' });
  assert.deepEqual(worktopOf({ worktop: { material: 'stone' }, worktopJoint: true }), { material: 'stone', jointAfter: true });
  assert.deepEqual(worktopOf({ worktopJoint: true }), { jointAfter: true });
  assert.equal(worktopOf({}), undefined);
});
