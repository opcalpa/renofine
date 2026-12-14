/**
 * Blind review at 390 px (2026-10-21): wall lengths were written across room names ("5 200 mm"
 * over "Hall"), and a room's name stood on a shower wall. The name goes in the room's widest free
 * spot, and its box is what the lengths keep clear of.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { centredInRun, roomLabelAnchor, roomLabelBox, roomLabelFit, ROOM_LABEL_MIN_SCALE } from '@/components/floormap/editor/geometry/roomLabel';

const rect = (w: number, h: number) => [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }];

test('a plain room keeps its name in the middle', () => {
  assert.deepEqual(roomLabelAnchor(rect(4000, 2000)), { x: 2000, y: 1000 });
});

test('the name moves off a partition standing across the middle', () => {
  const p = roomLabelAnchor(rect(4000, 2000), [{ a: { x: 2000, y: 0 }, b: { x: 2000, y: 1600 } }]);
  assert.ok(Math.abs(p.x - 2000) > 400, `x ${p.x}`);
});

test('a partition in another room is not this room\'s', () => {
  assert.deepEqual(roomLabelAnchor(rect(4000, 2000), [{ a: { x: 9000, y: 0 }, b: { x: 9000, y: 1600 } }]), { x: 2000, y: 1000 });
});

test('an L gets its name in the L, not in the missing corner', () => {
  const l = [{ x: 0, y: 0 }, { x: 6000, y: 0 }, { x: 6000, y: 1500 }, { x: 1500, y: 1500 }, { x: 1500, y: 6000 }, { x: 0, y: 6000 }];
  const p = roomLabelAnchor(l);
  assert.ok(p.x < 1500 || p.y < 1500, JSON.stringify(p));
});

test('the box grows with lines and shrinks as the plan zooms in', () => {
  const one = roomLabelBox({ x: 0, y: 0 }, 'Kök', 1);
  const two = roomLabelBox({ x: 0, y: 0 }, 'Kök\n8,0 m²', 1);
  assert.ok(two.y1 > one.y1);
  const near = roomLabelBox({ x: 0, y: 0 }, 'Kök', 4);
  assert.ok(Math.abs((near.x1 - near.x0) - (one.x1 - one.x0) / 4) < 1e-9);
});

// Kort room-label-fits-narrow-room (Gotlandsgatan 14 dec): the bath read "ADRUM", the bedroom's name lay under the bed.
test('a name finds free floor beside what stands in the room, never under it', () => {
  const room = rect(5000, 3400);
  const bed = [{ x: 1700, y: 0 }, { x: 3300, y: 0 }, { x: 3300, y: 2000 }, { x: 1700, y: 2000 }];
  const a = centredInRun(room, roomLabelAnchor(room, [], [bed]));
  assert.ok(a.y > 2000, `below the bed, y ${Math.round(a.y)}`);
  assert.ok(Math.abs(a.x - 2500) < 1, 'centred across the free run');
});

test('a name too wide for its room is lettered smaller, then along a tall narrow room', () => {
  assert.deepEqual(roomLabelFit('BADRUM', 1, { w: 1000, h: 1000 }), { scale: 1, vertical: false });
  const small = roomLabelFit('BADRUM', 1, { w: 45, h: 40 });
  assert.ok(small.scale < 1 && small.scale >= ROOM_LABEL_MIN_SCALE && !small.vertical);
  const turned = roomLabelFit('KAPPRUM', 1, { w: 25, h: 300 });
  assert.equal(turned.vertical, true);
  const box = roomLabelBox({ x: 0, y: 0 }, 'KAPPRUM', 1, { w: 25, h: 300 });
  assert.ok(box.y1 - box.y0 > box.x1 - box.x0, 'the box stands up with the name');
});
