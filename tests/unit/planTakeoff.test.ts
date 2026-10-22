/**
 * Mängder för hela planen (takeoff-from-the-drawing, våg 4): two rooms side by
 * side with a door between them. The plan's sum is the rooms' sums, except the
 * shared door, which is one door.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FloorMapShape } from '@/components/floormap/types';
import { worldFromWallRelative } from '@/components/floormap/editor/objects/objectModel';
import { roomTakeoff } from '@/components/floormap/editor/takeoff/roomTakeoff';
import { planTakeoff } from '@/components/floormap/editor/takeoff/planTakeoff';

const U = 0.1;

function wall(id: string, x1: number, y1: number, x2: number, y2: number): FloorMapShape {
  return { id, type: 'wall', coordinates: { x1: x1 * U, y1: y1 * U, x2: x2 * U, y2: y2 * U }, thicknessMM: 100, heightMM: 2500 } as FloorMapShape;
}
const rect = (x1: number, y1: number, x2: number, y2: number) =>
  [{ x: x1, y: y1 }, { x: x2, y: y1 }, { x: x2, y: y2 }, { x: x1, y: y2 }].map((p) => ({ x: p.x * U, y: p.y * U }));

const walls = [
  wall('n', 0, 0, 6000, 0),
  wall('e', 6000, 0, 6000, 3000),
  wall('s', 6000, 3000, 0, 3000),
  wall('w', 0, 3000, 0, 0),
  wall('mid', 3000, 0, 3000, 3000),
];

function onWall(id: string, defId: string, wallId: string, from: number, width = 80, height = 80, bottom = 300, depth = 40, offset = 50): FloorMapShape {
  const host = walls.find((w) => w.id === wallId)!;
  const wallRelative = { wallId, distanceFromWallStart: from, perpendicularOffset: offset, width, depth, height, elevationBottom: bottom };
  const { center, rotation } = worldFromWallRelative(wallRelative, host)!;
  return {
    id,
    type: 'freehand',
    coordinates: { points: [center, { x: center.x + 1, y: center.y + 1 }] },
    rotation,
    wallRelative,
    metadata: { isUnifiedObject: true, unifiedObjectId: defId, placementX: center.x, placementY: center.y, customWidthMM: width, customDepthMM: depth, elevationHeight: height, elevationBottom: bottom },
  } as unknown as FloorMapShape;
}

const left = { id: 'left', type: 'room', name: 'Kök', surfaceLabel: 'klinker', coordinates: { points: rect(50, 50, 2950, 2950) } } as unknown as FloorMapShape;
const right = { id: 'right', type: 'room', name: 'Sovrum', surfaceLabel: 'parkett', coordinates: { points: rect(3050, 50, 5950, 2950) } } as unknown as FloorMapShape;
const door = { id: 'door', type: 'opening', parentWallId: 'mid', openingKind: 'door', positionOnWall: 0.5, metadata: { widthMM: 900, heightMM: 2100 } } as unknown as FloorMapShape;

const shapes: FloorMapShape[] = [
  ...walls,
  door,
  onWall('o1', 'double_outlet', 'n', 500),
  onWall('o2', 'double_outlet', 'n', 1500),
  onWall('o3', 'double_outlet', 'n', 4500),
  onWall('sw', 'light_switch', 'n', 2600, 80, 80, 1000),
  left,
  right,
];

test('the plan sums the rooms per sort, floor per material', () => {
  const a = roomTakeoff(left, shapes, 2400);
  const b = roomTakeoff(right, shapes, 2400);
  const plan = planTakeoff(shapes, null, 2400);
  assert.equal(plan.rooms, 2);
  assert.equal(plan.floorSqm, Math.round((a.floorSqm + b.floorSqm) * 100) / 100);
  assert.equal(plan.wallNetSqm, Math.round((a.wallNetSqm + b.wallNetSqm) * 100) / 100);
  assert.equal(plan.skirtingMm, a.skirtingMm + b.skirtingMm);
  assert.deepEqual(plan.floors.map((f) => f.material).sort(), ['klinker', 'parkett']);
  assert.equal(plan.objects.find((o) => o.defId === 'double_outlet')?.count, 3);
  assert.equal(plan.objects.find((o) => o.defId === 'light_switch')?.count, 1);
});

test('the door between the two rooms is in both rooms but one door on the plan', () => {
  assert.equal(roomTakeoff(left, shapes, 2400).openings.door, 1);
  assert.equal(roomTakeoff(right, shapes, 2400).openings.door, 1);
  assert.equal(planTakeoff(shapes, null, 2400).openings.door, 1);
});

test('only the current plan is summed', () => {
  const other = { ...right, id: 'other', planId: 'p2' } as FloorMapShape;
  const onP1 = [...shapes.map((s) => ({ ...s, planId: 'p1' }) as FloorMapShape), other];
  assert.equal(planTakeoff(onP1, 'p1', 2400).rooms, 2);
  assert.equal(planTakeoff(onP1, 'p2', 2400).rooms, 1);
});
