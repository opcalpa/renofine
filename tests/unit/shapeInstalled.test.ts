/** One truth for "installed" (granskning beslut 4): the room post wins over the drawing. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isShapeInstalled } from '@/components/floormap/utils/installStatus';
import type { FloorMapShape } from '@/components/floormap/types';

const shape = (installStatus?: string) =>
  ({ id: 's1', type: 'symbol', metadata: installStatus ? { installStatus } : {} }) as unknown as FloorMapShape;

test('reads the room post when the object has one, whatever the drawing says', () => {
  assert.equal(isShapeInstalled(shape('planned'), { install_status: 'installed' }), true);
  assert.equal(isShapeInstalled(shape('installed'), { install_status: 'planned' }), false);
});

test('falls back to the drawing for an object without a post', () => {
  assert.equal(isShapeInstalled(shape('installed'), null), true);
  assert.equal(isShapeInstalled(shape(), undefined), false);
});
