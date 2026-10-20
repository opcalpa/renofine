/**
 * How much of each wall the drawing draws: ink along it, an opening in it, a wall across it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inkShares } from '@/lib/vectorPlan/inkShare';

const wall = (x1: number, y1: number, x2: number, y2: number, thicknessMm = 100) => ({ x1, y1, x2, y2, thicknessMm });
const line = (x1: number, y1: number, x2: number, y2: number) => ({ x1, y1, x2, y2 });

test('a wall drawn its whole length is 1; drawn half of it, 0.5', () => {
  assert.deepEqual(inkShares([wall(0, 0, 4000, 0)], [line(0, 40, 4000, 40)]), [1]);
  assert.deepEqual(inkShares([wall(0, 0, 4000, 0)], [line(0, 0, 2000, 0)]), [0.5]);
});

test('ink off the wall, or across it, draws nothing of it', () => {
  assert.deepEqual(inkShares([wall(0, 0, 4000, 0)], [line(0, 500, 4000, 500), line(2000, -1000, 2000, 1000)]), [0]);
});

test('a door line in the gap and a wall meeting it count as drawn', () => {
  // Ink 0–1500 and 2400–3900, a door's threshold 1500–2400, the last 100 mm under the wall that meets it.
  const shares = inkShares([wall(0, 0, 4000, 0), wall(4000, 0, 4000, 3000, 200)], [line(0, 0, 1500, 0), line(1500, 0, 2400, 0), line(2400, 0, 3900, 0), line(4000, 0, 4000, 3000)]);
  assert.equal(shares[0], 1);
});

test('a picture is asked along the wall', () => {
  const drawn = (p: { x: number; y: number }) => p.x < 1000;
  assert.equal(inkShares([wall(0, 0, 4000, 0)], [], drawn)[0], 0.25);
});
