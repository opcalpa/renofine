/**
 * Elevation sheet, doors: a frame standing on the floor line, door-wide and
 * door-high, is a door — also when a toilet in front hides the foot of one
 * jamb. A box that stops short of the floor (a mirror, a wall cabinet) is not.
 * Page points at 1:20.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { elevationDoors } from '@/lib/vectorPlan/elevationDoors';
import type { Segment } from '@/lib/vectorPlan/segments';

const MM = (25.4 / 72) * 20;
const pt = (mm: number) => mm / MM;
const seg = (x1: number, y1: number, x2: number, y2: number): Segment => ({ x1, y1, x2, y2, layer: '' });
const FLOOR = 500;
const view = { x0: 0, x1: pt(1330), floorY: FLOOR };

test('a door frame on the floor line is found, its position in mm from the left end', () => {
  const left = pt(560), right = pt(1310), top = FLOOR - pt(2100);
  // The right jamb reaches the floor; the left one stops 420 mm up, behind the toilet.
  const doors = elevationDoors([seg(left, top, right, top), seg(right, top, right, FLOOR), seg(left, top, left, FLOOR - pt(420))], view, MM);
  assert.equal(doors.length, 1);
  assert.ok(Math.abs(doors[0].leftMm - 560) <= 2 && Math.abs(doors[0].rightMm - 1310) <= 2, JSON.stringify(doors));
});

test('a frame and its leaf are one door', () => {
  const box = (l: number, r: number, h: number) => {
    const top = FLOOR - pt(h);
    return [seg(pt(l), top, pt(r), top), seg(pt(l), top, pt(l), FLOOR), seg(pt(r), top, pt(r), FLOOR)];
  };
  assert.equal(elevationDoors([...box(560, 1310, 2100), ...box(610, 1260, 2050)], view, MM).length, 1);
});

test('a mirror hung on the wall is no door', () => {
  const top = FLOOR - pt(2100), bottom = FLOOR - pt(1200);
  assert.equal(elevationDoors([seg(pt(200), top, pt(900), top), seg(pt(200), top, pt(200), bottom), seg(pt(900), top, pt(900), bottom)], view, MM).length, 0);
});
