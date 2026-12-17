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

test('a desk dragged into a built-in bookcase goes in, back to its wall, whichever way it stood, and the bookcase opens round it (Carl 17 dec)', async () => {
  const { settleMove } = await import('@/components/floormap/editor/objects/settleMove');
  const { execute } = await import('@/components/floormap/editor/core/commands');
  const { getShapes, resetHistory } = await import('@/components/floormap/editor/core/executor');
  const { objectPlacement } = await import('@/components/floormap/editor/objects/objectModel');
  const { objectSizeUpdates } = await import('@/components/floormap/editor/objects/objectSize');
  const { useFloorMapStore } = await import('@/components/floormap/store');
  const K = 0.1;
  const reach = { capture: 150 * K, release: 250 * K, edge: 60 * K, alongMm: 60 };
  const w = { id: 'w', type: 'wall', planId: 'plan', thicknessMM: 120, heightMM: 2500, coordinates: { x1: 0, y1: 0, x2: 4000 * K, y2: 0 } } as unknown as FloorMapShape;
  for (const turn of [0, 90, 180]) {
    useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K }, currentPlanId: 'plan', shapes: [w] });
    resetHistory();
    const rel = { wallId: 'w', distanceFromWallStart: 500, perpendicularOffset: 60, width: 3000, depth: 350, height: 2380, elevationBottom: 0 };
    const b = execute('object.place', { definitionId: 'builtin_bookcase', center: { x: 200, y: 23.5 }, rotation: 0, wallRelative: rel })!.id as string;
    const u = objectSizeUpdates(getShapes().find((s) => s.id === b)!, { width: 3000, depth: 350, height: 2380, bottom: 0 }, getShapes(), { along: 'start' });
    if (u) execute('shape.update', { id: b, updates: u });
    const d = execute('object.place', { definitionId: 'furniture_desk', center: { x: 200, y: 200 }, rotation: turn })!.id as string;
    let attached = false;
    for (let y = 1900; y >= 200; y -= 50) {
      const now = getShapes().find((s) => s.id === d)!;
      const r = settleMove({ shape: now, target: { x: 200, y: y * K }, shapes: getShapes(), planId: 'plan', attached, free: false, reach });
      execute('object.moveTo', { id: d, center: r.center, rotation: r.rotation, wallRelative: r.wallRelative });
      attached = r.attached;
    }
    const desk = getShapes().find((s) => s.id === d)!;
    assert.equal(desk.wallRelative?.wallId, 'w', `turned ${turn}: on the bookcase's wall`);
    assert.equal(Math.round(objectPlacement(desk).rotation) % 360, 0, `turned ${turn}: back to the wall`);
    assert.equal(desk.metadata?.inBuiltin, true, `turned ${turn}: built in`);
    assert.ok(((getShapes().find((s) => s.id === b)!.metadata?.builtin as { holes?: unknown[] })?.holes ?? []).length === 1, 'the bookcase opens round it');
  }
});
