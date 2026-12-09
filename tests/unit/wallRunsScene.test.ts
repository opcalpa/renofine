/**
 * 3D for a face two rooms share (Carl 27 okt): the wall is split where the room changes, each part
 * in its room's band. Coordinates in mm, as the 3D scene reads them.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildWallRenderData } from '@/components/floormap/3d/utils/sceneModel';
import type { FloorMapShape } from '@/components/floormap/types';

const room = (id: string, pts: [number, number][]) => ({ id, type: 'room', name: id, coordinates: { points: pts.map(([x, y]) => ({ x, y })) } }) as unknown as FloorMapShape;

test('the bar of a T: tiles in the bath part only', () => {
  const bar = {
    id: 'bar', type: 'wall', thicknessMM: 100, heightMM: 2400, coordinates: { x1: 0, y1: 0, x2: 4000, y2: 0 },
    sides: { front: { byRoom: { bath: { lower: { material: 'tile', heightMM: 2050 } } } } },
  } as unknown as FloorMapShape;
  const data = buildWallRenderData([bar], [room('bath', [[50, 50], [2450, 50], [2450, 2000], [50, 2000]]), room('wc', [[2550, 50], [3950, 50], [3950, 2000], [2550, 2000]])], []).get('bar')!;
  assert.ok(data.runs, 'split along the wall');
  const tiled = data.runs!.filter((r) => r.frontBand);
  assert.equal(tiled.length, 1);
  assert.ok(tiled[0].start < 100 && Math.abs(tiled[0].end - 2500) < 150, `bath part ${tiled[0].start}–${tiled[0].end}`);
});

test('the face is named by its longest room, the plan\'s reading, not by three samples (en sanning per sak, steg 2)', () => {
  // Kitchen along 4 000 of the 6 000, the hall along the rest: samples at ¼ ½ ¾ hit the hall at ¾, and the hall,
  // being the smaller room, won. The plan's faceRooms says the kitchen.
  const wall = { id: 'w', type: 'wall', thicknessMM: 100, heightMM: 2400, coordinates: { x1: 0, y1: 0, x2: 6000, y2: 0 } } as unknown as FloorMapShape;
  const kitchen = { ...room('kitchen', [[0, 50], [4000, 50], [4000, 4000], [0, 4000]]), wallSurfaceColor: '#aa0000' } as FloorMapShape;
  const hall = { ...room('hall', [[4000, 50], [6000, 50], [6000, 1500], [4000, 1500]]), wallSurfaceColor: '#00aa00' } as FloorMapShape;
  const sampled = buildWallRenderData([wall], [kitchen, hall], []).get('w')!;
  assert.equal(sampled.frontColor, '#00aa00', 'three samples pick the hall');
  const parts = [{ room: kitchen, from: 0, to: 4000 / 6000 }, { room: hall, from: 4000 / 6000, to: 1 }];
  const read = buildWallRenderData([wall], [kitchen, hall], [], new Map(), (_id, side) => (side === 'front' ? parts : [])).get('w')!;
  assert.equal(read.frontColor, '#aa0000');
});
