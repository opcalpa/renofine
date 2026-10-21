/**
 * F213: Ctrl/⌘ + wheel zooms about the pointer, one clear step per notch —
 * also a Mac mouse, whose notch Chrome reports as 4.000244 px.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isWheelNotch, wheelZoomFactor, zoomAbout, WHEEL_STEP } from '@/components/floormap/editor/core/wheelZoom';

test('a Mac mouse notch (4.000244 px, or a multiple) is a notch, a pinch is not', () => {
  assert.equal(isWheelNotch({ deltaY: -4.000244140625, deltaMode: 0 }), true);
  assert.equal(isWheelNotch({ deltaY: 12.000732421875, deltaMode: 0 }), true);
  assert.equal(isWheelNotch({ deltaY: 100, deltaMode: 0 }), true);
  assert.equal(isWheelNotch({ deltaY: 3, deltaMode: 1 }), true);
  assert.equal(isWheelNotch({ deltaY: -1.7, deltaMode: 0 }), false);
  assert.equal(isWheelNotch({ deltaY: 5.3, deltaMode: 0 }), false);
});

test('five notches show clearly: ×1.2 each, about ×2.5 in all', () => {
  let factor = 1;
  for (let i = 0; i < 5; i++) factor *= wheelZoomFactor({ deltaY: -4.000244140625, deltaMode: 0 });
  assert.ok(Math.abs(factor - WHEEL_STEP ** 5) < 1e-9);
  assert.ok(factor > 2.4);
});

test('the point under the pointer stays under the pointer, and the limits hold', () => {
  const view = { zoom: 0.63, panX: 120, panY: 40 };
  const at = { x: 700, y: 400 };
  const next = zoomAbout(view, at, 1.2, { min: 0.1, max: 8 });
  const before = { x: (at.x - view.panX) / view.zoom, y: (at.y - view.panY) / view.zoom };
  const after = { x: (at.x - next.panX) / next.zoom, y: (at.y - next.panY) / next.zoom };
  assert.ok(Math.abs(before.x - after.x) < 1e-9 && Math.abs(before.y - after.y) < 1e-9);
  assert.equal(zoomAbout({ zoom: 7.9, panX: 0, panY: 0 }, at, 1.2, { min: 0.1, max: 8 }).zoom, 8);
});
