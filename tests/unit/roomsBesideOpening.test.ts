/**
 * A door's rooms are the ones where it sits, not along its whole wall: the demo's kitchen door sits on a wall that
 * has the kitchen and the bathroom on one side and the hall and the bedroom on the other, and said "Hall / Badrum"
 * (provlistan 8 dec).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { roomsBesideOpening } from '@/components/floormap/editor/geometry/wallSides';
import { isInnerWindow } from '@/components/floormap/editor/geometry/openingName';
import type { FloorMapShape } from '@/components/floormap/types';

const setup = () => useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: 0.1 } } as never);
const room = (id: string, x0: number, y0: number, x1: number, y1: number) =>
  ({ id, name: id, type: 'room', planId: 'p', coordinates: { points: [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }] } }) as unknown as FloorMapShape;
// One wall along y = 210, 6 400 mm: the kitchen (0–400) and the bathroom (420–620) above, the hall (0–500) and the
// bedroom (520–820) below.
const wall = { id: 'w', type: 'wall', planId: 'p', coordinates: { x1: -10, y1: 210, x2: 630, y2: 210 }, thicknessMM: 200 } as unknown as FloorMapShape;
const rooms = [room('Kök', 0, 0, 400, 200), room('Badrum', 420, 0, 620, 200), room('Hall', 0, 220, 500, 330), room('Sovrum', 520, 220, 820, 650)];
const opening = (kind: string, at: number) => ({ id: 'o', type: 'opening', planId: 'p', parentWallId: 'w', openingKind: kind, positionOnWall: at }) as unknown as FloorMapShape;

test('the kitchen door is between the kitchen and the hall', () => {
  setup();
  const r = roomsBesideOpening(opening('door', 0.203), [wall, ...rooms]);
  assert.deepEqual([r.front?.name, r.back?.name].sort(), ['Hall', 'Kök']);
});

test('a door further along the same wall is between the bathroom and the hall', () => {
  setup();
  const r = roomsBesideOpening(opening('door', 0.72), [wall, ...rooms]);
  assert.deepEqual([r.front?.name, r.back?.name].sort(), ['Badrum', 'Hall']);
});

test('a window into no room on one side is not an Innerfönster, though the wall has rooms on both sides elsewhere', () => {
  setup();
  const outside = [wall, room('Kök', 0, 0, 400, 200), room('Sovrum', 520, 220, 820, 650)];
  assert.equal(isInnerWindow(opening('window', 0.2), outside), false);
});
