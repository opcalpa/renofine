/**
 * Cabinet fronts as rows: the chips are macros, a row without a height shares
 * what is left, a set height is locked, and the last row takes the rest.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FRONT_GAP_MM, drawerCount, macroOf, macroRows, resolveRows } from '@/components/floormap/objectLibrary/grammar/frontRows';

test('the three chips write rows: doors, three drawers (two under 600), a drawer over doors', () => {
  assert.deepEqual(macroRows('doors', 720), [{ kind: 'doors' }]);
  assert.equal(macroRows('drawers', 720).length, 3);
  assert.equal(macroRows('drawers', 500).length, 2);
  assert.deepEqual(macroRows('drawerDoors', 720), [{ kind: 'drawer', heightMM: 200 }, { kind: 'doors' }]);
  assert.equal(macroOf(macroRows('drawerDoors', 720), 720), 'drawerDoors');
  assert.equal(macroOf([{ kind: 'drawer' }, { kind: 'drawer' }], 720), null);
});

test('rows without a height share what is left equally', () => {
  const r = resolveRows([{ kind: 'drawer' }, { kind: 'drawer' }], 723);
  assert.equal(r[0].h, 360);
  assert.equal(r[1].y, 360 + FRONT_GAP_MM);
  assert.equal(r[1].y + r[1].h, 723);
});

test('a set height is locked; the others share the rest (a slimmer top drawer)', () => {
  const r = resolveRows([{ kind: 'drawer', heightMM: 150 }, { kind: 'drawer' }, { kind: 'drawer' }], 720);
  assert.equal(r[0].h, 150);
  assert.ok(Math.abs(r[1].h - (720 - 150 - 2 * FRONT_GAP_MM) / 2) < 1e-9);
  assert.equal(r[2].y + r[2].h, 720);
});

test('set heights that do not fit shrink so every row keeps its minimum', () => {
  const r = resolveRows([{ kind: 'drawer', heightMM: 600 }, { kind: 'doors', heightMM: 600 }, { kind: 'drawer' }], 720);
  assert.ok(r.every((row) => row.h >= 79));
  assert.equal(r[2].y + r[2].h, 720);
});

test('drawers are counted for Mängder', () => {
  assert.equal(drawerCount(macroRows('drawers', 720)), 3);
  assert.equal(drawerCount(macroRows('drawerDoors', 720)), 1);
});

// ─── Dom 7 dec: every cabinet has a front, picked as a picture ───────────────
import { FRONT_PRESETS, presetOf, presetRows } from '@/components/floormap/objectLibrary/grammar/frontRows';
import { elevationPrims, frontRowsOf, frontSortOf } from '@/components/floormap/objectLibrary/grammar/rules';
import type { GrammarSpec } from '@/components/floormap/objectLibrary/grammar/types';

const CAB: GrammarSpec = { kind: 'cabinet' };
const DW: GrammarSpec = { kind: 'appliance', code: 'dishwasher', front: 'panel' };

test('the sort decides the pictures: base, wall, tall, and a dishwasher behind the fronts', () => {
  assert.equal(frontSortOf(CAB, { w: 800, d: 880 }, { bottomMM: 0 }), 'base');
  assert.equal(frontSortOf(CAB, { w: 800, d: 800 }, { bottomMM: 1487 }), 'wall');
  assert.equal(frontSortOf(CAB, { w: 600, d: 2087 }, { bottomMM: 0 }), 'tall');
  assert.equal(frontSortOf(DW, { w: 600, d: 880 }, { bottomMM: 0 }), 'panel');
  assert.equal(frontSortOf({ kind: 'appliance', code: 'oven', front: 'oven' }, { w: 600, d: 600 }, { bottomMM: 0 }), null);
  assert.equal(frontSortOf({ kind: 'cabinet', doors: 1 }, { w: 600, d: 880 }, { bottomMM: 0 }), null);
  for (const list of Object.values(FRONT_PRESETS)) assert.ok(list.length <= 5);
});

test('an 80 wall unit is "Två luckor" by default, a 40 one "En lucka"', () => {
  const rows80 = frontRowsOf(CAB, { w: 800, d: 800 }, { bottomMM: 1487 }, 800);
  assert.equal(presetOf('wall', rows80, 800, 2), 'doors2');
  const rows40 = frontRowsOf(CAB, { w: 400, d: 800 }, { bottomMM: 1487 }, 800);
  assert.equal(presetOf('wall', rows40, 800, 1), 'door1');
});

test('a tall unit is split on its height by default, as it was always drawn; Hel lucka is one door', () => {
  const rows = frontRowsOf(CAB, { w: 600, d: 2087 }, { bottomMM: 0 }, 1937);
  assert.equal(presetOf('tall', rows, 1937, 1), 'split');
  const doorsIn = (rs: ReturnType<typeof presetRows>) =>
    elevationPrims(CAB, { w: 600, d: 2087 }, { bottomMM: 0, frontRows: rs }).filter((p) => p.t === 'rect' && p.fill === 'tone').length;
  assert.equal(doorsIn(presetRows('full', 1937)), 1, 'one door, not split again');
  assert.equal(doorsIn(presetRows('split', 1937)), 2);
  assert.equal(doorsIn(presetRows('drawersLow', 1937)), 3);
});

test('Öppet draws no front, only shelves; Två fronter on the dishwasher draws two', () => {
  const open = elevationPrims(CAB, { w: 800, d: 800 }, { bottomMM: 1487, frontRows: presetRows('open', 800) });
  assert.equal(open.filter((p) => p.t === 'rect' && p.fill === 'tone').length, 0);
  assert.ok(open.some((p) => p.t === 'poly' || (p.t === 'rect' && p.fill === 'paper')));
  const two = elevationPrims(DW, { w: 600, d: 880 }, { bottomMM: 0, frontRows: presetRows('front2', 730) });
  assert.equal(two.filter((p) => p.t === 'rect' && p.fill === 'tone').length, 2);
});

test('own rows are no picture', () => {
  assert.equal(presetOf('base', [{ kind: 'drawer' }, { kind: 'open' }], 730, 2), null);
});
