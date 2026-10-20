/** Looking at a drawing on a phone: a pinch zooms around the fingers, a tap finds the shape behind a label. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pinchView, shapeIdOfNode } from '@/components/floormap/editor/viewerGestures';

test('a pinch keeps the point between the fingers under the fingers', () => {
  const start = { zoom: 1, panX: 0, panY: 0 };
  const v = pinchView(start, { x: 100, y: 100 }, 50, { x: 100, y: 100 }, 100, 0.1, 8);
  assert.equal(v.zoom, 2);
  // world (100,100) still at screen (100,100)
  assert.equal(100 * v.zoom + v.panX, 100);
  assert.equal(100 * v.zoom + v.panY, 100);
});

test('a pinch that also moves pans with the fingers, and zoom stays inside its limits', () => {
  const v = pinchView({ zoom: 4, panX: 10, panY: 20 }, { x: 50, y: 50 }, 10, { x: 80, y: 60 }, 100, 0.1, 8);
  assert.equal(v.zoom, 8);
  const worldX = (50 - 10) / 4;
  assert.equal(worldX * v.zoom + v.panX, 80);
});

test('a tap on a room name is a tap on the room', () => {
  const ids = new Set(['r1', 'w1']);
  const isShape = (id: string) => ids.has(id);
  assert.equal(shapeIdOfNode('r1', isShape), 'r1');
  assert.equal(shapeIdOfNode('roomlabel:r1', isShape), 'r1');
  assert.equal(shapeIdOfNode('roomvertex:r1:2', isShape), 'r1');
  assert.equal(shapeIdOfNode('grid', isShape), null);
  assert.equal(shapeIdOfNode(undefined, isShape), null);
});
