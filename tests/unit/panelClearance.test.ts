/**
 * A details panel lies over the canvas's right edge (blind review 22 okt): the camera slides the
 * chosen room out from under it, only as far as it must, and leaves a room beside it alone.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { panBesidePanel } from '@/components/floormap/editor/panelClearance';

const free = { x0: 80, x1: 960 };

test('a room already beside the panel stays where it is', () => {
  assert.equal(panBesidePanel({ x0: 600, x1: 900 }, free), 0);
  assert.equal(panBesidePanel({ x0: -400, x1: 200 }, free), 0);
});

test('a room under the panel slides left just enough to clear it', () => {
  assert.equal(panBesidePanel({ x0: 1036, x1: 1217 }, free), 960 - 24 - 1217);
  assert.equal(panBesidePanel({ x0: 900, x1: 1000 }, free), -64);
});

test('a room wider than the free part keeps its left edge by the tool rail, and is never pushed right', () => {
  assert.equal(panBesidePanel({ x0: 500, x1: 1600 }, free), 80 + 24 - 500);
  assert.equal(panBesidePanel({ x0: 50, x1: 1600 }, free), 0);
});
