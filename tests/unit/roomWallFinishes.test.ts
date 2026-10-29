/**
 * F702 (Cowork varv 7): tiles set in Väggdetaljer never left the planner. The room's wall
 * finishes are written with its takeoff, worded like the worker's instructions.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FloorMapShape } from '@/components/floormap/types';
import { roomTakeoff } from '@/components/floormap/editor/takeoff/roomTakeoff';
import { roomWallFinishes } from '@/components/floormap/editor/takeoff/roomWallFinishes';
import { drawnWallFinishes } from '@/components/worker/drawnWallFinishes';
import { wallFinishLines } from '@/components/worker/wallFinishLines';

const U = 0.1;
const wall = (id: string, x1: number, y1: number, x2: number, y2: number, extra: Partial<FloorMapShape> = {}): FloorMapShape =>
  ({ id, type: 'wall', coordinates: { x1: x1 * U, y1: y1 * U, x2: x2 * U, y2: y2 * U }, thicknessMM: 100, heightMM: 2500, ...extra }) as FloorMapShape;
const rect = (x1: number, y1: number, x2: number, y2: number) =>
  [{ x: x1, y: y1 }, { x: x2, y: y1 }, { x: x2, y: y2 }, { x: x1, y: y2 }].map((p) => ({ x: p.x * U, y: p.y * U }));

const bath = { id: 'bath', type: 'room', name: 'Badrum', coordinates: { points: rect(50, 50, 2950, 2950) } } as unknown as FloorMapShape;
const hall = { id: 'hall', type: 'room', name: 'Korridor', coordinates: { points: rect(3050, 50, 5950, 2950) } } as unknown as FloorMapShape;
const shapes = [
  wall('n', 0, 0, 6000, 0),
  wall('e', 6000, 0, 6000, 3000),
  wall('s', 6000, 3000, 0, 3000),
  wall('w', 0, 3000, 0, 0),
  wall('mid', 3000, 0, 3000, 3000, {
    sides: {
      front: { lower: { material: 'tile', heightMM: 2050 } },
      back: { paint: { code: 'NCS S 0502-Y' } },
    },
  } as Partial<FloorMapShape>),
  bath,
  hall,
];
const t = (_k: string, fallback: string, o?: Record<string, unknown>) => fallback.replace(/\{\{(\w+)\}\}/g, (_m, k: string) => String(o?.[k] ?? ''));

test('the bathroom side of the shared wall is tiled to 2 050, the hall side painted', () => {
  const inBath = roomWallFinishes(roomTakeoff(bath, shapes, 2400), shapes, null);
  assert.deepEqual(inBath.map((f) => [f.wallId, f.otherRoomName, f.band, f.paint]), [['mid', 'Korridor', { material: 'tile', heightMM: 2050 }, null]]);
  const inHall = roomWallFinishes(roomTakeoff(hall, shapes, 2400), shapes, null);
  assert.deepEqual(inHall.map((f) => [f.otherRoomName, f.band, f.paint]), [['Badrum', null, 'NCS S 0502-Y']]);
});

test('read back off the rooms row, they word the same as the worker sees them', () => {
  const dims = { takeoff: { wall_finishes: roomWallFinishes(roomTakeoff(bath, shapes, 2400), shapes, null) } };
  const lines = wallFinishLines(drawnWallFinishes(dims, 'row-1'), 'row-1', t, 'sv');
  assert.deepEqual(lines.map((l) => l.replace(/\s/g, ' ')), ['Vägg mot Korridor: kakel till 2 050 mm']);
  assert.deepEqual(drawnWallFinishes({ area_sqm: 9 }, 'row-1'), []);
});
