/**
 * F215: a unit clicked in the wall view stays wholly on the wall, and a click
 * near the floor (or the worktop height) lands on it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keepInView, settleBottom } from '@/components/floormap/elevation/placeInView';

test('keepInView: aldrig utanför väggens ändar', () => {
  assert.equal(keepInView(-200, 600, 1560), 0);
  assert.equal(keepInView(1200, 600, 1560), 960);
  assert.equal(keepInView(300, 600, 1560), 300);
  // Wider than the wall: it starts at the corner.
  assert.equal(keepInView(100, 2000, 1560), 0);
});

test('keepInView: 200 slumpade klick ligger alla på väggen', () => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 200; i++) {
    const L = 600 + rnd() * 4000;
    const w = 300 + rnd() * Math.min(900, L - 300);
    const left = keepInView(-1000 + rnd() * (L + 2000), w, L);
    assert.ok(left >= 0 && left + w <= L + 1e-9, `left ${left} w ${w} L ${L}`);
  }
});

test('settleBottom: närmaste höjd inom räckvidd, annars klickets', () => {
  assert.equal(settleBottom(80, [0, 900, 1400], 150), 0);
  assert.equal(settleBottom(860, [0, 900, 1400], 150), 900);
  assert.equal(settleBottom(600, [0, 900, 1400], 150), 600);
  assert.equal(settleBottom(-40, [0, 900], 150), 0);
});
