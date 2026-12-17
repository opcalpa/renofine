/**
 * Code review 17 dec of the built-in bookcase: it goes over a door but never over a window, it stops under a sloped
 * wall top, and placed from the wall view it takes the wall as in the plan and 3D.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { clearOfOpenings } from '@/components/floormap/editor/objects/settleMove';
import { fittedToWall, wallFit } from '@/components/floormap/editor/objects/wallFit';
import { objectSize } from '@/components/floormap/editor/objects/objectSize';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });
const wall = { id: 'w', type: 'wall', thicknessMM: 120, heightMM: 2400, coordinates: { x1: 0, y1: 0, x2: 4000 * K, y2: 0 } } as unknown as FloorMapShape;
const rel = (start: number, width: number, height: number) => ({ wallId: 'w', distanceFromWallStart: start, perpendicularOffset: 60, width, depth: 350, height, elevationBottom: 0 });
const bookcase = (start: number, width: number) =>
  ({
    id: 'b',
    type: 'freehand',
    coordinates: { points: [] },
    wallRelative: rel(start, width, 2380),
    metadata: { isUnifiedObject: true, unifiedObjectId: 'builtin_bookcase', customWidthMM: width, customDepthMM: 350, customHeightMM: 2380, placementX: 0, placementY: 0, rotation: 0 },
  }) as unknown as FloorMapShape;
const opening = (kind: string, sill: number) =>
  ({ id: 'o', type: 'opening', openingKind: kind, parentWallId: 'w', positionOnWall: 0.5, metadata: { widthMM: 900, sillHeightMM: sill, heightMM: kind === 'door' ? 2100 : 1200 }, coordinates: {} }) as unknown as FloorMapShape;

test('a built-in bookcase goes over a door, never over a window', () => {
  const over = rel(1500, 1000, 2380);
  assert.equal(clearOfOpenings(over, [wall, opening('door', 0)], () => false, true), null, 'over the door');
  const window = opening('window', 900);
  assert.ok(clearOfOpenings(over, [wall, window], () => false, true), 'moved off the window');
});

test('under a sloped top it stops under the low end', () => {
  const attic = { ...wall, wallTop: { startMM: 1200, endMM: 2400 } } as unknown as FloorMapShape;
  const fit = wallFit(bookcase(500, 1000), [attic, bookcase(500, 1000)]);
  assert.ok(fit?.height, 'a height');
  assert.ok(fit!.height! < 2400 - (1200 * 2400) / 4000 + 200, `under the slope: ${fit!.height}`);
});

test('placed from the wall view it takes the wall, as in the plan and 3D', () => {
  const fitted = fittedToWall(bookcase(1000, 2400), [wall], true);
  const s = objectSize(fitted)!;
  assert.ok(s.width > 3800, `the wall's length: ${s.width}`);
  const plain = bookcase(1000, 2400);
  assert.equal(fittedToWall(plain, [wall], false), plain, 'anything else stays as it was');
});
