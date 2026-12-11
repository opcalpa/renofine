/**
 * Carl 11 dec: the bathroom mirror from the elevation import (1950 × 30 × 1020)
 * could be moved in 3D but not resized, and its figures did not change when
 * typed. The import also stores its first reading as dimensions3D, and 3D read
 * that before the object's own size, so every resize was saved but never shown.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FloorMapShape } from '@/components/floormap/types';
import { resolveSceneObject } from '@/components/floormap/3d/utils/sceneObjects';
import { withOneSize } from '@/components/floormap/editor/objects/oneSize';

const U = 0.1;
const mirror = (meta: Record<string, unknown>, rel?: Record<string, unknown>): FloorMapShape =>
  ({
    id: 'm',
    type: 'freehand',
    coordinates: { points: [{ x: 100, y: 100 }, { x: 101, y: 101 }] },
    dimensions3D: { width: 1950, depth: 30, height: 1020 },
    ...(rel ? { wallRelative: { wallId: 'w', distanceFromWallStart: 0, perpendicularOffset: 50, elevationBottom: 1290, ...rel } } : {}),
    metadata: { isUnifiedObject: true, unifiedObjectId: 'plumbing_mirror', placementX: 100, placementY: 100, ...meta },
  }) as unknown as FloorMapShape;

test('a resized imported mirror shows its own size in 3D, not the import reading', () => {
  const o = resolveSceneObject(mirror({ customWidthMM: 650, customDepthMM: 50, elevationHeight: 750 }, { width: 650, depth: 50, height: 750 }), U)!;
  assert.deepEqual([o.width, o.depth, o.height].map(Math.round), [650, 50, 750]);
});

test('an axis the object was never given keeps the import reading, as the store or the loader hands it on', () => {
  const o = resolveSceneObject(withOneSize(mirror({})), U)!;
  assert.deepEqual([o.width, o.depth, o.height].map(Math.round), [1950, 30, 1020]);
});
