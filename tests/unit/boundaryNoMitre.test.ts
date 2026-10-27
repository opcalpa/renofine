/**
 * A room boundary has no body (27 okt, Carl's Furusundsgatan import): a wall meeting one at a
 * sharp angle ends square, and the boundary's own outline is a hairline, never a wedge.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { getWallGraph } from '@/components/floormap/editor/geometry/wallGraph';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });
const wall = (id: string, x1: number, y1: number, x2: number, y2: number, thicknessMM: number, kind?: string) =>
  ({ id, type: 'wall', planId: 'p', thicknessMM, coordinates: { x1: x1 * K, y1: y1 * K, x2: x2 * K, y2: y2 * K }, metadata: kind ? { wallKind: kind } : {} }) as unknown as FloorMapShape;

test('a wall meeting a boundary at a sharp angle ends square, and the boundary stays a hairline', () => {
  const shapes = [wall('w', 0, 0, 2000, 0, 200), wall('b', 0, 0, -550, -1100, 1, 'boundary')];
  const g = getWallGraph(shapes, 'p');
  const w = g.outlines.find((o) => o.wallId === 'w')!;
  // Square end at x = 0: both corners at the start sit straight above and below it.
  const startXs = w.points.filter((p) => Math.abs(p.x) < 1 * K || p.x < 100 * K).map((p) => Math.round(p.x / K));
  assert.ok(startXs.every((x) => x === 0), `start corners at x ${startXs}`);
  const b = g.outlines.find((o) => o.wallId === 'b')!;
  const widest = Math.max(...b.points.map((p) => Math.abs(p.y / K - 2 * (p.x / K)) / Math.sqrt(5)));
  assert.ok(widest < 5, `boundary outline ${widest} mm off its line`);
});
