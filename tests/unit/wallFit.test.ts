/**
 * A built-in bookcase takes its wall (Carl 17 dec: "justera sig i storlek efter den vägg man placerar den mot? bättre
 * lite för liten så får man dra ut den än tvärt om").
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { wallFit, FIT_SLACK_MM } from '@/components/floormap/editor/objects/wallFit';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });
const wall = { id: 'w', type: 'wall', thicknessMM: 120, heightMM: 2500, coordinates: { x1: 0, y1: 0, x2: 4000 * K, y2: 0 } } as unknown as FloorMapShape;
const bookcase = (start: number) =>
  ({
    id: 'b',
    type: 'freehand',
    coordinates: { points: [] },
    wallRelative: { wallId: 'w', distanceFromWallStart: start, perpendicularOffset: 60, width: 2400, depth: 350, height: 2400, elevationBottom: 0 },
    metadata: { isUnifiedObject: true, unifiedObjectId: 'builtin_bookcase', placementX: (start + 1200) * K, placementY: 235 * K, rotation: 0 },
  }) as unknown as FloorMapShape;
const door = { id: 'd', type: 'opening', parentWallId: 'w', positionOnWall: 0.75, metadata: { widthMM: 900, openingKind: 'door' }, coordinates: {} } as unknown as FloorMapShape;

test('on a bare wall it takes the whole wall and its height, a little short of both', () => {
  const fit = wallFit(bookcase(500), [wall, bookcase(500)])!;
  assert.ok(fit.width <= 4000 - FIT_SLACK_MM && fit.width >= 4000 - FIT_SLACK_MM - 10, `width ${fit.width}`);
  assert.ok(fit.start > 0 && fit.start + fit.width < 4000);
  assert.ok(fit.height! <= 2500 - FIT_SLACK_MM && fit.height! > 2400, `height ${fit.height}`);
});

test('a door stops it: it fills up to the door, never over it', () => {
  const fit = wallFit(bookcase(200), [wall, door, bookcase(200)])!;
  assert.ok(fit.start + fit.width <= 3000 - 450, `ends at ${fit.start + fit.width}`);
  assert.ok(fit.width > 2400, `width ${fit.width}`);
});

test('over the door: it takes the whole wall and says where the door is, for a passage', () => {
  const fit = wallFit(bookcase(200), [wall, door, bookcase(200)], true)!;
  assert.ok(fit.width >= 3970, `width ${fit.width}`);
  assert.equal(fit.doors.length, 1);
  assert.ok(Math.abs((fit.doors[0].from + fit.doors[0].to) / 2 - 3000) < 1);
});

test('standing in the door, Nej fills the wider free stretch beside it', () => {
  const fit = wallFit(bookcase(1500), [wall, door, bookcase(1500)])!;
  assert.ok(fit.start + fit.width <= 2550 && fit.width > 2400, `${fit.start} + ${fit.width}`);
});
