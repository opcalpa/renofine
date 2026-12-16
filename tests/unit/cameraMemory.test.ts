/**
 * The camera keeps its place between views (Carl 2 dec): back where it stood with nothing new picked, else what the
 * plan had on screen; a screen that showed it all frames it all.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forgetCamera, keepCamera, keptCamera, looksAt, onScreenPart, planOnScreenMM } from '../../src/components/floormap/3d/controls/cameraMemory';

const plan = { zoom: 1, panX: 0, panY: 0 };
const view = { from: [1, 2, 3] as [number, number, number], at: [4, 5, 6] as [number, number, number] };

test('stands where it was only on the same plan, selection and plan view', () => {
  forgetCamera();
  keepCamera('p', view, ['b', 'a'], plan);
  assert.deepEqual(keptCamera('p', ['a', 'b'], plan), view);
  assert.equal(keptCamera('q', ['a', 'b'], plan), null);
  assert.equal(keptCamera('p', ['a'], plan), null);
  assert.equal(keptCamera('p', ['a', 'b'], { ...plan, panX: 40 }), null);
});

test('frames the part of the plan on screen, or nothing when it all shows', () => {
  const screen = planOnScreenMM({ zoom: 2, panX: -200, panY: 0 }, 0.1, 1000, 800);
  assert.deepEqual(screen, { minX: 1000, maxX: 6000, minZ: 0, maxZ: 4000 });
  const home = { minX: 0, maxX: 20000, minZ: 0, maxZ: 8000 };
  assert.deepEqual(onScreenPart(home, screen), { minX: 1000, maxX: 6000, minZ: 0, maxZ: 4000 });
  assert.equal(onScreenPart(home, { minX: -5000, maxX: 30000, minZ: -1000, maxZ: 9000 }), null);
  assert.equal(onScreenPart(home, { minX: 40000, maxX: 50000, minZ: 0, maxZ: 10 }), null);
});

test('another drawing keeps the camera only when it has something where the camera looks', () => {
  const home = { minX: 0, maxX: 10000, minZ: 0, maxZ: 8000 };
  assert.equal(looksAt({ x: 4000, z: 2000 }, home), true);
  assert.equal(looksAt({ x: 4000, z: 2000 }, { minX: 20000, maxX: 30000, minZ: 0, maxZ: 8000 }), false);
});
