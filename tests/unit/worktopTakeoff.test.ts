/**
 * C-F19: Mängder counts the worktop (running metres, pieces), the splashback
 * and the plinth under the cabinets, from the same worktops the plan draws.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FloorMapShape } from '@/components/floormap/types';
import { worldFromWallRelative } from '@/components/floormap/editor/objects/objectModel';
import { worktopTakeoff } from '@/components/floormap/editor/takeoff/worktopTakeoff';
import { hasUnderLightChoice } from '@/components/floormap/editor/objects/underLight';

const U = 0.1; // world units per mm (the store's default)

function wall(id: string, x1: number, y1: number, x2: number, y2: number): FloorMapShape {
  return { id, type: 'wall', coordinates: { x1: x1 * U, y1: y1 * U, x2: x2 * U, y2: y2 * U }, thicknessMM: 100, heightMM: 2500 } as FloorMapShape;
}
const rect = (x1: number, y1: number, x2: number, y2: number) =>
  [{ x: x1, y: y1 }, { x: x2, y: y1 }, { x: x2, y: y2 }, { x: x1, y: y2 }].map((p) => ({ x: p.x * U, y: p.y * U }));

const walls = [wall('n', 0, 0, 4000, 0), wall('e', 4000, 0, 4000, 3000), wall('s', 4000, 3000, 0, 3000), wall('w', 0, 3000, 0, 0)];

function onWall(id: string, defId: string, from: number, width: number, extra: Record<string, unknown> = {}): FloorMapShape {
  const host = walls[0];
  const height = defId === 'wall_cabinet' ? 700 : 870;
  const bottom = defId === 'wall_cabinet' ? 1400 : 0;
  const depth = defId === 'wall_cabinet' ? 350 : 600;
  const wallRelative = { wallId: 'n', distanceFromWallStart: from, perpendicularOffset: 50, width, depth, height, elevationBottom: bottom };
  const { center, rotation } = worldFromWallRelative(wallRelative, host)!;
  return {
    id,
    type: 'freehand',
    coordinates: { points: [center, { x: center.x + 1, y: center.y + 1 }] },
    rotation,
    wallRelative,
    metadata: {
      isUnifiedObject: true, unifiedObjectId: defId, placementX: center.x, placementY: center.y, rotation,
      customWidthMM: width, customDepthMM: depth, elevationHeight: height, elevationBottom: bottom, ...extra,
    },
  } as unknown as FloorMapShape;
}

const kitchen = { id: 'kitchen', type: 'room', name: 'Kök', coordinates: { points: rect(50, 50, 3950, 2950) } } as unknown as FloorMapShape;

test('tre underskåp i rad: en bänkskiva lika lång som raden, en bit, sockel lika lång', () => {
  const shapes = [...walls, onWall('a', 'base_cabinet', 50, 600), onWall('b', 'base_cabinet', 650, 800), onWall('c', 'base_cabinet', 1450, 600), kitchen];
  const k = worktopTakeoff(kitchen, shapes)!;
  assert.ok(k, 'a kitchen with base units has a worktop');
  assert.equal(k.pieces, 1);
  assert.ok(Math.abs(k.worktopMm - 2000) <= 40, `worktop ${k.worktopMm} ≈ 2000`);
  assert.equal(k.plinthMm, 2000);
  assert.equal(k.splashbackMm, 0);
});

test('stänkskiva vald i Bänkskivedetaljer räknas i meter längs väggen', () => {
  const spec = { worktop: { splashbackMM: 60 } };
  const shapes = [...walls, onWall('a', 'base_cabinet', 50, 600, spec), onWall('b', 'base_cabinet', 650, 600, spec), kitchen];
  const k = worktopTakeoff(kitchen, shapes)!;
  assert.equal(k.splashbackHeightMm, 60);
  assert.equal(k.splashbackMm, k.worktopMm);
});

test('bara överskåp: ingen bänkskiva, inget att räkna', () => {
  const shapes = [...walls, onWall('u', 'wall_cabinet', 50, 600), kitchen];
  assert.equal(worktopTakeoff(kitchen, shapes), null);
});

test('belysning under överskåpen räknas i meter längs skåpen som har den, och bara överskåp får valet', () => {
  const shapes = [
    ...walls,
    onWall('a', 'base_cabinet', 50, 600),
    onWall('u1', 'wall_cabinet', 50, 600, { underLight: true }),
    onWall('u2', 'wall_cabinet', 650, 800, { underLight: true }),
    onWall('u3', 'wall_cabinet', 1450, 600),
    onWall('b', 'base_cabinet', 650, 600, { underLight: true }),
    kitchen,
  ];
  const k = worktopTakeoff(kitchen, shapes)!;
  assert.equal(k.underLightMm, 1400);
  assert.equal(hasUnderLightChoice(shapes.find((s) => s.id === 'b')!), false, 'a base unit has no light under it');
});
