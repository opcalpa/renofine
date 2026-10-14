/**
 * Mängder ur ritningen (BACKLOG takeoff-from-the-drawing, step 1): one kitchen,
 * measured the way a builder would.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FloorMapShape } from '@/components/floormap/types';
import { worldFromWallRelative } from '@/components/floormap/editor/objects/objectModel';
import { roomTakeoff } from '@/components/floormap/editor/takeoff/roomTakeoff';

const U = 0.1; // world units per mm (the store's default)
const H = 2500;

function wall(id: string, x1: number, y1: number, x2: number, y2: number, heightMM = H): FloorMapShape {
  return { id, type: 'wall', coordinates: { x1: x1 * U, y1: y1 * U, x2: x2 * U, y2: y2 * U }, thicknessMM: 100, heightMM } as FloorMapShape;
}
const rect = (x1: number, y1: number, x2: number, y2: number) =>
  [{ x: x1, y: y1 }, { x: x2, y: y1 }, { x: x2, y: y2 }, { x: x1, y: y2 }].map((p) => ({ x: p.x * U, y: p.y * U }));
function opening(id: string, wallId: string, kind: 'door' | 'window', widthMM: number, heightMM: number, t = 0.5): FloorMapShape {
  return { id, type: 'opening', parentWallId: wallId, openingKind: kind, positionOnWall: t, metadata: { widthMM, heightMM } } as unknown as FloorMapShape;
}

// Walls drawn clockwise on screen, so their +normal points into the room.
const walls = [
  wall('n', 0, 0, 4000, 0),
  wall('e', 4000, 0, 4000, 3000),
  wall('s', 4000, 3000, 0, 3000),
  wall('w', 0, 3000, 0, 0),
];

function onWall(id: string, defId: string, wallId: string, from: number, width: number, height: number, bottom: number, depth: number): FloorMapShape {
  const host = walls.find((w) => w.id === wallId)!;
  const wallRelative = { wallId, distanceFromWallStart: from, perpendicularOffset: 50, width, depth, height, elevationBottom: bottom };
  const { center, rotation } = worldFromWallRelative(wallRelative, host)!;
  return {
    id,
    type: 'freehand',
    coordinates: { points: [center, { x: center.x + 1, y: center.y + 1 }] },
    rotation,
    wallRelative,
    metadata: {
      isUnifiedObject: true, unifiedObjectId: defId, placementX: center.x, placementY: center.y,
      customWidthMM: width, customDepthMM: depth, elevationHeight: height, elevationBottom: bottom,
    },
  } as unknown as FloorMapShape;
}

// The room's outline runs along the walls' inner faces (50 mm in from the centre lines).
const kitchen = {
  id: 'kitchen', type: 'room', name: 'Kök', coordinates: { points: rect(50, 50, 3950, 2950) },
  floorZones: [{ id: 'z', label: 'Klinker', material: 'tile', points: rect(50, 50, 1050, 1050) }],
} as unknown as FloorMapShape;

const shapes: FloorMapShape[] = [
  ...walls,
  opening('door', 's', 'door', 900, 2100),
  opening('window', 'n', 'window', 1200, 1000),
  onWall('base', 'base_cabinet', 'n', 100, 600, 720, 100, 600),
  onWall('upper', 'wall_cabinet', 'n', 100, 600, 700, 1400, 350),
  onWall('outlet', 'single_outlet', 'e', 1000, 80, 80, 200, 40),
  kitchen,
];

test('the outline along the walls gives wall area, cornice and skirting minus the door and the base cabinet', () => {
  const t = roomTakeoff(kitchen, shapes, 2400);
  assert.equal(t.faces.length, 4);
  assert.equal(t.corniceMm, 13600);
  assert.equal(t.skirtingBehindObjectsMm, 600); // the base cabinet on its plinth; the wall cabinet hangs
  assert.equal(t.skirtingMm, 13600 - 900 - 600);
  assert.equal(t.wallGrossSqm, 34);
  assert.equal(t.wallOpeningsSqm, 3.09);
});

test('cabinets against the wall hide it; an outlet does not', () => {
  const t = roomTakeoff(kitchen, shapes, 2400);
  const north = t.faces.find((f) => f.wallId === 'n')!;
  assert.equal(north.behindObjectsSqm, 0.85); // 0.6 × 0.72 + 0.6 × 0.70
  assert.equal(t.wallBehindObjectsSqm, 0.85);
  assert.equal(t.wallNetSqm, Math.round((34 - 3.09 - 0.85) * 100) / 100);
});

test('openings and objects are counted, each once', () => {
  const t = roomTakeoff(kitchen, shapes, 2400);
  assert.deepEqual(t.openings, { door: 1, window: 1 });
  const counts = Object.fromEntries(t.objects.map((o) => [o.defId, o.count]));
  assert.deepEqual(counts, { base_cabinet: 1, wall_cabinet: 1, single_outlet: 1 });
});

test('the floor splits into the zone and the room\'s own floor', () => {
  const t = roomTakeoff(kitchen, shapes, 2400);
  assert.equal(t.floorSqm, 11.31);
  assert.deepEqual(t.zones.map((z) => [z.label, z.sqm]), [['Klinker', 1]]);
  assert.equal(t.floorOwnSqm, 10.31);
});

test('an open side (no wall) has no wall area and no skirting', () => {
  const open = shapes.filter((s) => s.id !== 'e' && s.id !== 'outlet');
  const t = roomTakeoff(kitchen, open, 2400);
  assert.equal(t.faces.length, 3);
  assert.equal(t.corniceMm, 13600 - 2900);
});

test('a wall through the whole flat counts only the stretch that bounds this room', () => {
  const long = [wall('long', 0, 0, 9000, 0), opening('far', 'long', 'window', 1000, 1000, 0.8), kitchen];
  const t = roomTakeoff(kitchen, long, 2400);
  assert.equal(t.faces[0].lengthMm, 3900);
  assert.equal(t.wallOpeningsSqm, 0); // the window at 7 200 mm is in the next room
});

test('no skirting behind a cabinet run: overlapping units counted once, hung units not at all (user test F18)', () => {
  const run = [
    onWall('b1', 'base_cabinet', 'e', 200, 600, 720, 100, 600),
    onWall('b2', 'base_cabinet', 'e', 700, 600, 720, 100, 600), // overlaps b1 by 100
    onWall('tall', 'base_cabinet', 'e', 1300, 600, 2100, 0, 600),
    onWall('hung', 'wall_cabinet', 'e', 2000, 600, 700, 1400, 350),
  ];
  const t = roomTakeoff(kitchen, [...shapes, ...run], 2400);
  assert.equal(t.skirtingBehindObjectsMm, 600 + 1700);
  assert.equal(t.skirtingMm, 13600 - 900 - 600 - 1700);
});
