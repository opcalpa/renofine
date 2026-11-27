/**
 * Something flat on the wall and something standing before it pass each other (Carl 27 nov: Louisas skrivbord
 * in Rum 1 flipped between two places, stopped at a double outlet's edge). Two of a kind still stop at each other.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FloorMapShape } from '@/components/floormap/types';
import { worldFromWallRelative } from '@/components/floormap/editor/objects/objectModel';
import { snapAlongWall } from '@/components/floormap/editor/objects/objectSnap';

const U = 0.1;
const wall = { id: 'w', type: 'wall', coordinates: { x1: 0, y1: 0, x2: 4000 * U, y2: 0 }, thicknessMM: 100 } as FloorMapShape;

function onWall(id: string, from: number, width: number, height: number, bottom: number, depth: number, category: string): FloorMapShape {
  const wallRelative = { wallId: 'w', distanceFromWallStart: from, perpendicularOffset: 50, width, depth, height, elevationBottom: bottom };
  const { center, rotation } = worldFromWallRelative(wallRelative, wall)!;
  return {
    id,
    type: 'freehand',
    objectCategory: category,
    coordinates: { points: [center, { x: center.x + 1, y: center.y + 1 }] },
    rotation,
    wallRelative,
  } as unknown as FloorMapShape;
}

// Carl's plan: the outlet 1 831–1 981, 45 deep, category 'electrical'.
const outlet = onWall('outlet', 1831, 150, 80, 200, 45, 'electrical');

test('a desk slides over an outlet instead of jumping past it', () => {
  const desk = onWall('desk', 1500, 1200, 740, 0, 600, 'furniture');
  const at = snapAlongWall('desk', { ...desk.wallRelative!, distanceFromWallStart: 1500 }, [wall, outlet, desk], 30);
  assert.equal(at, 1500);
});

test('an outlet dragged over another outlet still stops at it', () => {
  const other = onWall('other', 1850, 150, 80, 200, 45, 'electrical');
  const at = snapAlongWall('other', other.wallRelative!, [wall, outlet, other], 30);
  assert.ok(at >= 1981 || at + 150 <= 1831);
});

test('two cabinets still stop at each other', () => {
  const a = onWall('a', 1000, 600, 870, 0, 600, 'floor_cabinet');
  const b = onWall('b', 1300, 600, 870, 0, 600, 'floor_cabinet');
  const at = snapAlongWall('b', b.wallRelative!, [wall, a, b], 30);
  assert.ok(at >= 1600 || at + 600 <= 1000);
});
