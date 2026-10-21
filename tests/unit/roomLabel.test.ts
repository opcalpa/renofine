/**
 * Blind review at 390 px (2026-10-21): wall lengths were written across room names ("5 200 mm"
 * over "Hall"), and a room's name stood on a shower wall. The name goes in the room's widest free
 * spot, and its box is what the lengths keep clear of.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roomLabelAnchor, roomLabelBox } from '@/components/floormap/editor/geometry/roomLabel';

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
