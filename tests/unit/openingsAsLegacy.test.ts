/**
 * The wall view reads openings as legacy lines. An opening that was never moved has no stored coordinates (the
 * demo's doors), so the line comes from where it sits on its wall (provlistan 8 dec: the living room door was missing
 * from the wall view).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { v2OpeningsAsLegacy } from '@/components/floormap/editor/geometry/openingSync';
import type { FloorMapShape } from '@/components/floormap/types';

test('a door without stored coordinates gets its line from the wall', () => {
  useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: 0.1 } } as never);
  const wall = { id: 'w', type: 'wall', planId: 'p', coordinates: { x1: 0, y1: 0, x2: 500, y2: 0 }, thicknessMM: 100 } as unknown as FloorMapShape;
  const door = { id: 'd', type: 'opening', planId: 'p', parentWallId: 'w', openingKind: 'door', positionOnWall: 0.5, coordinates: {}, metadata: { widthMM: 900 } } as unknown as FloorMapShape;
  const [line] = v2OpeningsAsLegacy([wall, door]);
  assert.equal(line.type, 'door_line');
  const c = line.coordinates as { x1: number; y1: number; x2: number; y2: number };
  assert.deepEqual([c.x1, c.y1, c.x2, c.y2].map((v) => Math.round(v)), [205, 0, 295, 0]);
});
