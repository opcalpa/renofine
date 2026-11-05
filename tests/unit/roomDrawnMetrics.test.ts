/**
 * What the drawing tells the estimate about a room (BACKLOG takeoff-from-the-drawing, step 0):
 * the walls' height and the doors and windows in them.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FloorMapShape } from '@/components/floormap/types';
import { roomDrawnMetrics, roomPolygonMetrics, wallsAroundRoom } from '@/components/floormap/editor/sync/roomDrawnMetrics';

const U = 0.1; // world units per mm (the store's default)

function wall(id: string, x1: number, y1: number, x2: number, y2: number, heightMM?: number): FloorMapShape {
  return { id, type: 'wall', coordinates: { x1: x1 * U, y1: y1 * U, x2: x2 * U, y2: y2 * U }, thicknessMM: 100, heightMM } as FloorMapShape;
}

function room(id: string, x1: number, y1: number, x2: number, y2: number): FloorMapShape {
  const points = [
    { x: x1 * U, y: y1 * U },
    { x: x2 * U, y: y1 * U },
    { x: x2 * U, y: y2 * U },
    { x: x1 * U, y: y2 * U },
  ];
  return { id, type: 'room', coordinates: { points } } as FloorMapShape;
}

function opening(id: string, wallId: string, kind: 'door' | 'window', widthMM: number, heightMM: number): FloorMapShape {
  return { id, type: 'opening', parentWallId: wallId, openingKind: kind, positionOnWall: 0.5, metadata: { widthMM, heightMM } } as unknown as FloorMapShape;
}

// A bathroom (0–4000 × 0–3000) with a built-down ceiling of 2 250, and a hall
// (4000–7000) at 2 400. They share the wall at x = 4000, which has a door.
const bath = room('bath', 0, 0, 4000, 3000);
const hall = room('hall', 4000, 0, 7000, 3000);
const shapes: FloorMapShape[] = [
  wall('bath-n', 0, 0, 4000, 0, 2250),
  wall('bath-w', 0, 0, 0, 3000, 2250),
  wall('bath-s', 0, 3000, 4000, 3000, 2250),
  wall('shared', 4000, 0, 4000, 3000, 2400),
  wall('hall-n', 4000, 0, 7000, 0, 2400),
  wall('hall-e', 7000, 0, 7000, 3000, 2400),
  wall('hall-s', 4000, 3000, 7000, 3000, 2400),
  opening('door', 'shared', 'door', 900, 2100),
  opening('window', 'bath-n', 'window', 1200, 1000),
  bath,
  hall,
];

test('the ceiling height is the one most of the wall length has', () => {
  assert.equal(roomDrawnMetrics(bath, shapes, 2400).ceilingHeightMm, 2250);
  assert.equal(roomDrawnMetrics(hall, shapes, 2400).ceilingHeightMm, 2400);
});

test('a door counts in both rooms it opens into, a window only in its own', () => {
  // bath: door 0.9 × 2.1 = 1.89 + window 1.2 × 1.0 = 1.2
  assert.equal(roomDrawnMetrics(bath, shapes, 2400).openingsAreaSqm, 3.09);
  assert.equal(roomDrawnMetrics(hall, shapes, 2400).openingsAreaSqm, 1.89);
});

test('a window on a long wall counts only in the room it sits in', () => {
  const long = [
    wall('n', 0, 0, 7000, 0, 2400),
    { ...opening('w', 'n', 'window', 1000, 1000), positionOnWall: 0.8 } as FloorMapShape, // at x = 5600, in the hall
    bath,
    hall,
  ];
  assert.equal(roomDrawnMetrics(bath, long, 2400).openingsAreaSqm, 0);
  assert.equal(roomDrawnMetrics(hall, long, 2400).openingsAreaSqm, 1);
});

test('walls without a height fall back to the default; no walls means no height', () => {
  const plain = [wall('a', 0, 0, 4000, 0), bath];
  assert.equal(roomDrawnMetrics(bath, plain, 2500).ceilingHeightMm, 2500);
  assert.equal(roomDrawnMetrics(bath, [bath], 2400).ceilingHeightMm, null);
});

test('area and perimeter of the polygon', () => {
  const pts = (bath.coordinates as { points: { x: number; y: number }[] }).points;
  assert.deepEqual(roomPolygonMetrics(pts), { areaSqM: 12, perimeterMm: 14000 });
});

test('a balcony has no ceiling: its railing height never becomes the room list\'s ceiling', () => {
  const balcony = { ...room('balcony', 0, 0, 4000, 3000), name: 'Balkong' } as FloorMapShape;
  const rail = [wall('r1', 0, 0, 4000, 0, 1100), wall('r2', 0, 0, 0, 3000, 1100), wall('r3', 0, 3000, 4000, 3000, 1100), balcony];
  assert.equal(roomDrawnMetrics(balcony, rail, 2400).ceilingHeightMm, null);
});

test('a long wall along two rooms belongs to both: the ceiling height typed in either room reaches it', () => {
  // Rooms to the walls' insides (50 mm off the centre line), one north wall along both.
  const kitchen = room('kitchen', 50, 50, 3950, 2950);
  const living = room('living', 4050, 50, 6950, 2950);
  const north = wall('north', 0, 0, 7000, 0, 2400);
  const all = [north, wall('k-w', 0, 0, 0, 3000), wall('mid', 4000, 0, 4000, 3000), kitchen, living];
  assert.ok(wallsAroundRoom(kitchen, all).some((w) => w.id === 'north'));
  assert.ok(wallsAroundRoom(living, all).some((w) => w.id === 'north'));
  assert.ok(!wallsAroundRoom(living, all).some((w) => w.id === 'k-w'));
});
