/**
 * Visa bara rummet (Carl 17 dec): every view shows one room, its walls whole with their doors and windows, and what
 * stands in it. What was made while it was on stays in sight; things on other plans are not this filter's business.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FloorMapShape } from '@/components/floormap/types';
import { focusableRooms, hiddenWalls, roomFocusShapes } from '@/components/floormap/editor/roomFocus';
import { sceneShapes } from '@/components/floormap/3d/isolate';

const U = 0.1;
const wall = (id: string, x1: number, y1: number, x2: number, y2: number): FloorMapShape =>
  ({ id, type: 'wall', planId: 'p', coordinates: { x1: x1 * U, y1: y1 * U, x2: x2 * U, y2: y2 * U }, thicknessMM: 100 }) as unknown as FloorMapShape;
const room = (id: string, x1: number, x2: number): FloorMapShape =>
  ({
    id,
    type: 'room',
    name: id,
    planId: 'p',
    coordinates: { points: [{ x: x1 * U, y: 0 }, { x: x2 * U, y: 0 }, { x: x2 * U, y: 3000 * U }, { x: x1 * U, y: 3000 * U }] },
  }) as unknown as FloorMapShape;
const thing = (id: string, x: number, y: number, extra: Partial<FloorMapShape> = {}): FloorMapShape =>
  ({
    id,
    type: 'freehand',
    planId: 'p',
    coordinates: { points: [] },
    ...extra,
    metadata: { isUnifiedObject: true, unifiedObjectId: 'custom_box', placementX: x * U, placementY: y * U },
  }) as unknown as FloorMapShape;
const opening = (id: string, wallId: string): FloorMapShape =>
  ({ id, type: 'opening', planId: 'p', parentWallId: wallId, positionOnWall: 0.5 }) as unknown as FloorMapShape;

// A bathroom (0–4000) and a hall (4000–7000), sharing the wall at x = 4000 with a door in it.
const bath = room('bath', 0, 4000);
const hall = room('hall', 4000, 7000);
const SHAPES: FloorMapShape[] = [
  wall('bath-n', 0, 0, 4000, 0),
  wall('bath-w', 0, 0, 0, 3000),
  wall('bath-s', 0, 3000, 4000, 3000),
  wall('shared', 4000, 0, 4000, 3000),
  wall('hall-n', 4000, 0, 7000, 0),
  wall('hall-e', 7000, 0, 7000, 3000),
  wall('hall-s', 4000, 3000, 7000, 3000),
  opening('door', 'shared'),
  opening('hall-window', 'hall-e'),
  thing('tub', 1500, 1500),
  thing('radiator', 2000, 20, { wallRelative: { wallId: 'bath-n' } as FloorMapShape['wallRelative'] }),
  thing('sofa', 5500, 1500),
  thing('hook-on-hall-side', 4100, 1500, { wallRelative: { wallId: 'shared' } as FloorMapShape['wallRelative'] }),
  thing('elsewhere', 1500, 1500, { planId: 'other' }),
  bath,
  hall,
];
const focusOn = (roomId: string, known = SHAPES) => ({ roomId, known: new Set(known.map((s) => s.id)) });
const ids = (list: FloorMapShape[]) => list.map((s) => s.id).sort();

test('nothing shown alone: everything', () => {
  assert.equal(roomFocusShapes(SHAPES, null).length, SHAPES.length);
});

test('the room, all its walls (the shared one whole) with their openings, and what stands in it', () => {
  assert.deepEqual(
    ids(roomFocusShapes(SHAPES, focusOn('bath'))),
    ['bath', 'bath-n', 'bath-s', 'bath-w', 'door', 'elsewhere', 'radiator', 'shared', 'tub'],
  );
});

test('what hangs on the other side of a shared wall belongs to the other room', () => {
  const shown = ids(roomFocusShapes(SHAPES, focusOn('hall')));
  assert.ok(shown.includes('hook-on-hall-side'));
  assert.ok(shown.includes('shared') && shown.includes('door') && shown.includes('hall-window'));
  assert.ok(!shown.includes('tub') && !shown.includes('bath') && !shown.includes('bath-w'));
});

test('what is made while a room is shown stays in sight, wherever it ends up', () => {
  const made = thing('new-chair', 5500, 500);
  const shown = ids(roomFocusShapes([...SHAPES, made], focusOn('bath')));
  assert.ok(shown.includes('new-chair'));
});

test('a room that is gone shows everything (the bar then ends the focus)', () => {
  assert.equal(roomFocusShapes(SHAPES, focusOn('nowhere')).length, SHAPES.length);
});

test('the rest of the home is drawn as a hairline: the hidden walls on the plan', () => {
  assert.deepEqual(ids(hiddenWalls(SHAPES, focusOn('bath'), 'p')), ['hall-e', 'hall-n', 'hall-s']);
  assert.deepEqual(hiddenWalls(SHAPES, null, 'p'), []);
});

test('3D snaps and collides only with what the room shows; the möbel view still wins', () => {
  const shown = ids(sceneShapes(SHAPES, null, focusOn('bath')));
  assert.ok(!shown.includes('sofa'));
  const grouped = SHAPES.map((s) => (s.id === 'tub' ? ({ ...s, groupId: 'g' } as FloorMapShape) : s));
  assert.deepEqual(ids(sceneShapes(grouped, 'g', focusOn('bath'))), ['tub']);
});

test('the rooms one can pick are those on the plan in view', () => {
  assert.deepEqual(ids(focusableRooms(SHAPES, 'p')), ['bath', 'hall']);
  assert.deepEqual(focusableRooms(SHAPES, 'other'), []);
});
