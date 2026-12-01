/**
 * "Rätta till" (domen 1 dec, Carl: "quantize-knapp som i Logic"): small gaps close, a shelf nearly between its gables is
 * cut to fit, a few degrees off becomes square, a big gap is left and counted.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tidyPlan } from '@/components/floormap/editor/objects/tidyUp';
import { useFloorMapStore } from '@/components/floormap/store';
import type { FloorMapShape } from '@/components/floormap/types';

const object = (id: string, u: string, x: number, w: number, d: number, h: number, bottom = 0, rot = 0): FloorMapShape =>
  ({
    id,
    type: 'freehand',
    planId: 'p',
    coordinates: { points: [{ x: (x - w / 2) / 10, y: -d / 20 }, { x: (x + w / 2) / 10, y: -d / 20 }, { x: (x + w / 2) / 10, y: d / 20 }, { x: (x - w / 2) / 10, y: d / 20 }] },
    metadata: { isUnifiedObject: true, unifiedObjectId: u, placementX: x / 10, placementY: 0, scale: 1, rotation: rot, customWidthMM: w, customDepthMM: d, elevationHeight: h, elevationBottom: bottom },
  }) as unknown as FloorMapShape;

const setup = () => useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: 0.1 } } as never);

test('a board 12 mm from the cupboard closes the gap; one 70 mm off is left and said', () => {
  setup();
  const cupboard = object('c', 'furniture_armchair', 300, 600, 600, 900);
  const near = object('b', 'custom_box', 600 + 12 + 9, 18, 600, 900);
  const r = tidyPlan(['b'], [cupboard, near]);
  assert.equal(r.closed, 1);
  assert.equal(Math.round(r.steps[0].center!.x * 10), 609);
  const far = object('f', 'custom_box', 600 + 70 + 9, 18, 600, 900);
  const l = tidyPlan(['f'], [cupboard, far]);
  assert.deepEqual([l.steps.length, l.leftGaps], [0, 1]);
});

test('a shelf 20 mm short between its gables is cut to fit, and a few degrees off becomes square', () => {
  setup();
  const left = object('l', 'custom_box', 9, 18, 400, 2000);
  const right = object('r', 'custom_box', 827, 18, 400, 2000);
  const shelf = object('s', 'custom_box', 410, 780, 400, 18, 600, 3);
  const r = tidyPlan(['s'], [left, right, shelf]);
  assert.equal(r.cut, 1);
  assert.equal(r.turned, 1);
  assert.equal(r.steps[0].size!.width, 800);
  assert.equal(r.steps[0].rotation, 0);
});

test('hovering 15 mm over the floor it is put down', () => {
  setup();
  const b = object('b', 'custom_box', 0, 400, 400, 18, 15);
  assert.equal(tidyPlan(['b'], [b]).steps[0].size!.bottom, 0);
});
