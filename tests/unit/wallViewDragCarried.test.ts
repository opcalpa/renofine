/**
 * Nattvandraren 18 dec, wall-view-drag-jumps-onto-neighbour: a 50 mm drag of the tall oven unit in the wall view threw
 * it 600 mm onto the fridge. The oven it carries counted as its neighbour. What a unit carries is never in its way.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { snapAlongWall } from '@/components/floormap/editor/objects/objectSnap';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });
const wall = { id: 'w', type: 'wall', thicknessMM: 100, heightMM: 2400, coordinates: { x1: 0, y1: 0, x2: 4000 * K, y2: 0 } } as unknown as FloorMapShape;
const rel = (from: number, extra: Record<string, number> = {}) => ({ wallId: 'w', distanceFromWallStart: from, perpendicularOffset: 50, width: 600, depth: 600, height: 2100, elevationBottom: 0, ...extra });
const unit = (id: string, from: number, meta: Record<string, unknown> = {}, extra: Record<string, number> = {}) =>
  ({ id, type: 'freehand', coordinates: { points: [] }, wallRelative: rel(from, extra), metadata: { isUnifiedObject: true, unifiedObjectId: 'base_cabinet', ...meta } }) as unknown as FloorMapShape;

test('a tall unit dragged 50 mm toward the fridge stops at it; its own oven is not in its way', () => {
  const fridge = unit('fridge', 0);
  const tall = unit('tall', 600);
  const oven = unit('oven', 600, { host: { id: 'tall', kind: 'object', alongMM: 0, acrossMM: 0, aboveMM: 800, turn: 0 } }, { height: 600, elevationBottom: 800 });
  const shapes = [wall, fridge, tall, oven];
  const start = snapAlongWall('tall', rel(550), shapes, 60);
  assert.equal(Math.round(start), 600);
});
