/**
 * Cmd+D or Cmd+C/V on a lone door (user test F29/F123): the copy goes on the
 * same wall, next to the original, clear of the other openings; no room = null.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { openingCopySlot } from '@/components/floormap/editor/geometry/openingGeometry';
import type { FloorMapShape } from '@/components/floormap/types';

const PX_PER_MM = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: PX_PER_MM } });

const wall = (lengthMM: number) =>
  ({ id: 'w', type: 'wall', coordinates: { x1: 0, y1: 0, x2: lengthMM * PX_PER_MM, y2: 0 }, thicknessMM: 100 }) as FloorMapShape;
const door = (id: string, atMM: number, lengthMM: number, widthMM = 900) =>
  ({ id, type: 'opening', openingKind: 'door', parentWallId: 'w', positionOnWall: atMM / lengthMM, metadata: { widthMM } }) as FloorMapShape;
const mmAt = (t: number | null, lengthMM: number) => (t === null ? null : Math.round(t * lengthMM));

test('the copy goes right after the original, a gap apart', () => {
  const d = door('d', 1000, 5000);
  assert.equal(mmAt(openingCopySlot(d, [wall(5000), d]), 5000), 2000);
});

test('no room after it: the copy goes before it', () => {
  const d = door('d', 4400, 5000);
  assert.equal(mmAt(openingCopySlot(d, [wall(5000), d]), 5000), 3400);
});

test('a neighbour in the way: it skips to the next free spot', () => {
  const d = door('d', 1000, 6000);
  const window = { ...door('win', 2000, 6000, 900), openingKind: 'window' } as FloorMapShape;
  assert.equal(mmAt(openingCopySlot(d, [wall(6000), d, window]), 6000), 3000);
});

test('a wall with no room left says so', () => {
  const d = door('d', 600, 1200);
  assert.equal(openingCopySlot(d, [wall(1200), d]), null);
});
