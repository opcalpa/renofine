/**
 * En sanning per sak, steg 2: an opening without its own width is its sort's standard in every view. Before, a window
 * was 1 200 in 3D but 900 in the plan, the wall view and Mängder.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { openingPlacement, openingWidthMM } from '@/components/floormap/editor/geometry/openingGeometry';
import { resolveOpenings } from '@/components/floormap/3d/utils/sceneModel';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });

test('a window with no width of its own is 1 200 in the plan and in 3D', () => {
  const wallPlan = { id: 'w', type: 'wall', planId: 'p', thicknessMM: 120, coordinates: { x1: 0, y1: 0, x2: 5000 * K, y2: 0 } } as unknown as FloorMapShape;
  const win = { id: 'o', type: 'opening', planId: 'p', openingKind: 'window', parentWallId: 'w', positionOnWall: 0.5, metadata: {} } as unknown as FloorMapShape;
  assert.equal(openingWidthMM(win), 1200);
  const plan = openingPlacement(win, wallPlan)!;
  const planWidthMM = Math.hypot(plan.edgeEnd.x - plan.edgeStart.x, plan.edgeEnd.y - plan.edgeStart.y) / K;
  assert.ok(Math.abs(planWidthMM - 1200) < 1, `plan ${planWidthMM}`);
  const wall3d = { ...wallPlan, coordinates: { x1: 0, y1: 0, x2: 5000, y2: 0 } } as FloorMapShape;
  const [r] = resolveOpenings([win], [wall3d]);
  const w3d = Math.hypot(r.end.x - r.start.x, r.end.y - r.start.y);
  assert.ok(Math.abs(w3d - 1200) < 1, `3D ${w3d}`);
});
