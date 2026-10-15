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
