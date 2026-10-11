import { describe, expect, it } from 'vitest';
import { insetPolygon } from './insetPolygon';

const square = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }];
const close = (p: { x: number; y: number }, x: number, y: number) => {
  expect(p.x).toBeCloseTo(x);
  expect(p.y).toBeCloseTo(y);
};

describe('insetPolygon', () => {
  it('moves every edge of a square inward, whichever way it winds', () => {
    const a = insetPolygon(square, 10);
    close(a[0], 10, 10);
    close(a[2], 90, 90);
    const b = insetPolygon([...square].reverse(), 10);
    close(b[0], 10, 90);
    close(b[2], 90, 10);
  });

  it('keeps an L-shaped room inside its outline at the inner corner', () => {
    const l = [{ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 100 }, { x: 100, y: 100 }, { x: 100, y: 200 }, { x: 0, y: 200 }];
    const out = insetPolygon(l, 10);
    close(out[3], 90, 90);
  });

  it('returns the polygon unchanged when the inset would swallow it', () => {
    expect(insetPolygon(square, 80)).toBe(square);
  });
});
