/**
 * Things on a wall stay where they stand when the wall changes length: lengthening the bedroom at one end of a façade
 * slid the toilet at the other end through the bathroom's wall (blind review 16 dec).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { rebasedDistance } from '@/components/floormap/editor/geometry/objectRebase';

const K = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });
const line = (x1: number, y1: number, x2: number, y2: number) => ({ x1: x1 * K, y1: y1 * K, x2: x2 * K, y2: y2 * K });
const was = line(0, 0, 4000, 0);
/** A 400 mm wide thing 1000 mm from the start. */
const after = (l: ReturnType<typeof line>, at = 1000) => Math.round(rebasedDistance(at, 400, was, l));

test('the far end pulled: nothing changes', () => assert.equal(after(line(0, 0, 5000, 0)), 1000));
test('the near end pulled out: 500 further from the start, the same spot in the room', () => assert.equal(after(line(-500, 0, 4000, 0)), 1500));
test('the whole wall moved or turned: it goes along', () => {
  assert.equal(after(line(0, 700, 4000, 700)), 1000);
  assert.equal(after(line(300, 700, 4300, 700)), 1000);
  assert.equal(after(line(0, 0, 0, 4000)), 1000);
});
test('both ends pulled: the spot in the room is kept', () => assert.equal(after(line(-500, 0, 5000, 0)), 1500));
test('a corner pulled in past it pushes it along, as close to the corner as it may stand', () => {
  assert.equal(after(line(1500, 0, 4000, 0)), 100);
  assert.equal(after(line(0, 0, 1200, 0)), 700);
  assert.equal(after(line(500, 0, 4000, 0), 50), 50);
});
