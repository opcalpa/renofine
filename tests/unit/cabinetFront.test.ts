/**
 * Drawers are the default in a base unit from 600 mm (the Nordic norm, Carl
 * 2026-10-13); a unit under the sink or in a corner keeps doors, and a front
 * picked by hand always wins.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cabinetFront } from '@/components/floormap/objectLibrary/grammar/rules';

const base = { kind: 'cabinet' } as const;
const floor = { bottomMM: 0 };

test('a base unit from 600 mm gets drawers, a narrower one doors', () => {
  assert.equal(cabinetFront(base, { w: 600, d: 870 }, floor), 'drawers');
  assert.equal(cabinetFront(base, { w: 400, d: 870 }, floor), 'doors');
});

test('under the sink or in a corner it keeps doors', () => {
  assert.equal(cabinetFront(base, { w: 800, d: 870 }, { ...floor, keepsDoors: true }), 'doors');
});

test('a front picked by hand wins; wall cabinets always have doors', () => {
  assert.equal(cabinetFront(base, { w: 800, d: 870 }, { ...floor, front: 'doors' }), 'doors');
  assert.equal(cabinetFront(base, { w: 400, d: 870 }, { ...floor, keepsDoors: true, front: 'drawers' }), 'drawers');
  assert.equal(cabinetFront(base, { w: 800, d: 700 }, { bottomMM: 1400 }), 'doors');
});
