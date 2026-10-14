/**
 * Zoomed in on a plan, a floor draws only what is on screen. A carpet's dots
 * (14 mm apart) over a whole room were ~1 M arcs a frame and froze the page
 * on Jossi's flooring sheet (14 Oct 2026).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawFloorPattern, type FloorPattern } from '@/components/floormap/canvas/utils/floorPattern';

/** A canvas 1000 × 600 px showing the field at `scale` px per mm, centred on the origin. */
function fakeCtx(scale: number) {
  const calls = { arc: 0, rect: 0 };
  const noop = () => {};
  const ctx = {
    canvas: { width: 1000, height: 600 },
    getTransform: () => ({
      inverse: () => ({
        a: 1 / scale,
        transformPoint: ({ x, y }: { x: number; y: number }) => ({ x: (x - 500) / scale, y: (y - 300) / scale }),
      }),
    }),
    arc: () => void calls.arc++,
    rect: () => void calls.rect++,
    save: noop, restore: noop, translate: noop, rotate: noop, beginPath: noop, moveTo: noop, lineTo: noop,
    fill: noop, stroke: noop, fillRect: noop,
    globalAlpha: 1, lineWidth: 1, strokeStyle: '', fillStyle: '',
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}

const opts = (pxPerMm: number) => ({ origin: { x: 0, y: 0 }, angle: 0, radius: 8000, pxPerMm, stroke: '#000' });

test('a carpet zoomed in draws the dots on screen, not the whole room', () => {
  const carpet: FloorPattern = { laying: 'dots', w: 14, l: 14, wood: false };
  const { ctx, calls } = fakeCtx(1);
  drawFloorPattern(ctx, carpet, opts(1));
  // 1000 × 600 mm on screen at 14 mm spacing ≈ 3 300 dots; the whole room would be ~1.3 M.
  assert.ok(calls.arc > 1000 && calls.arc < 5000, `${calls.arc} dots`);
});

test('herringbone zoomed in draws only the staves on screen', () => {
  const parquet: FloorPattern = { laying: 'herringbone', w: 70, l: 490, wood: true };
  const near = fakeCtx(4), far = fakeCtx(0.05);
  drawFloorPattern(near.ctx, parquet, opts(4));
  drawFloorPattern(far.ctx, parquet, opts(0.05 * 20));
  assert.ok(near.calls.rect < far.calls.rect / 10, `${near.calls.rect} near vs ${far.calls.rect} far`);
});
