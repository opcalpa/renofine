/**
 * The plan without what the sheet prints beside it (mainPlan.ts): a legend's
 * symbols and a header box go, a room's own walls and a second real plan stay.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mainPlanOnly } from '@/lib/vectorPlan/mainPlan';
import type { DetectResult } from '@/lib/vectorPlan/rooms';

const wall = (x1: number, y1: number, x2: number, y2: number) => ({ x1, y1, x2, y2, thicknessMm: 150 });
const box = (x0: number, y0: number, x1: number, y1: number) => [wall(x0, y0, x1, y0), wall(x1, y0, x1, y1), wall(x1, y1, x0, y1), wall(x0, y1, x0, y0)];
const room = (x0: number, y0: number, x1: number, y1: number) => ({ points: [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }], areaMm2: (x1 - x0) * (y1 - y0) });
const result = (walls: ReturnType<typeof wall>[], rooms: ReturnType<typeof room>[]): DetectResult => ({ walls, rooms, doors: [], passages: [], fixtures: [], bodies: [] });

test('a header box far from the flat goes, with the "room" inside it', () => {
  const flat = [...box(0, 0, 8000, 6000), wall(4000, 0, 4000, 6000)];
  const header = box(-9000, -9000, -8400, -8400);
  const out = mainPlanOnly(result([...flat, ...header], [room(0, 0, 4000, 6000), room(4000, 0, 8000, 6000), room(-9000, -9000, -8400, -8400)]));
  assert.equal(out.walls.length, flat.length);
  assert.equal(out.rooms.length, 2);
});

test("a room's walls that do not touch (unpaired corners) are one drawing through the room", () => {
  // Four walls with 1.5 m gaps at every corner, a room inside them.
  const walls = [wall(1500, 0, 6500, 0), wall(8000, 1500, 8000, 4500), wall(6500, 6000, 1500, 6000), wall(0, 4500, 0, 1500)];
  const out = mainPlanOnly(result(walls, [room(0, 0, 8000, 6000)]));
  assert.equal(out.walls.length, 4);
});

test('a second floor of real size beside the first stays', () => {
  const first = [...box(0, 0, 8000, 6000), wall(4000, 0, 4000, 6000)];
  const second = [...box(0, 9000, 6000, 14000)];
  const out = mainPlanOnly(result([...first, ...second], [room(0, 0, 4000, 6000), room(0, 9000, 6000, 14000)]));
  assert.equal(out.walls.length, first.length + second.length);
  assert.equal(out.rooms.length, 2);
});
