/**
 * A gap in a thick wall with a thin line across it is a window, unless a door's leaf and swing are
 * drawn beside it (Killinge's door out to the terrace came in as glass). Pinned: a drawn swing with
 * its leaf makes a door, an arc without the leaf or a gap narrower than a door does not.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hasSwing, type WindowGap } from '@/lib/rasterPlan/windowGaps';

/** A gap along x from (100, 50) to (134, 50), in a wall 10 px thick. */
const gap: WindowGap = { x1: 100, y1: 50, x2: 134, y2: 50, thickness: 10 };

/** Marked pixels: the swing drawn below the wall (face at y = 55), hinged at x = 100. */
function drawn(withLeaf: boolean, withArc: boolean) {
  const on = new Set<string>();
  const put = (x: number, y: number) => on.add(`${Math.round(x)},${Math.round(y)}`);
  for (let a = 0; a <= 90; a += 0.5) {
    const t = (a * Math.PI) / 180;
    if (withArc) put(100 + 34 * Math.cos(t), 55 + 34 * Math.sin(t));
  }
  if (withLeaf) for (let r = 0; r <= 34; r++) put(100, 55 + r);
  return (x: number, y: number) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (on.has(`${Math.round(x) + dx},${Math.round(y) + dy}`)) return true;
    return false;
  };
}

test('a leaf and its swing beside the gap make it a door', () => {
  assert.equal(hasSwing(gap, drawn(true, true)), true);
});

test('an arc without the leaf is not taken for a door', () => {
  assert.equal(hasSwing(gap, drawn(false, true)), false);
});

test('a bare gap is a window', () => {
  assert.equal(hasSwing(gap, drawn(false, false)), false);
});

test('a gap narrower than a door is a window even with marks around it', () => {
  assert.equal(hasSwing({ x1: 100, y1: 50, x2: 112, y2: 50, thickness: 10 }, () => true), false);
});
