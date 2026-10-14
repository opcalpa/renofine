/**
 * PDF import, electrical symbols: a ceiling lamp is found whether its round is
 * drawn as Bézier curves or as a closed polyline of short strokes.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readElectrical } from '@/lib/vectorPlan/symbols';
import type { PageLines, Segment } from '@/lib/vectorPlan/segments';

const seg = (x1: number, y1: number, x2: number, y2: number): Segment => ({ x1, y1, x2, y2, layer: '' });

/** A lamp: a 24-sided closed ring r = 14 with a cross reaching past it. */
function polylineLamp(cx: number, cy: number): Segment[] {
  const r = 14, n = 24, out: Segment[] = [];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * 2 * Math.PI, b = ((k + 1) / n) * 2 * Math.PI;
    out.push(seg(cx + r * Math.cos(a), cy + r * Math.sin(a), cx + r * Math.cos(b), cy + r * Math.sin(b)));
  }
  out.push(seg(cx - 20, cy, cx + 20, cy), seg(cx, cy - 20, cx, cy + 20));
  return out;
}

test('a lamp drawn as a closed polyline is read as a ceiling lamp', () => {
  const lines: PageLines = { segments: polylineLamp(300, 300), arcs: [], curves: [], width: 1000, height: 1000 };
  const { symbols } = readElectrical(lines);
  assert.deepEqual(symbols.map((s) => s.kind), ['ceiling_lamp']);
  assert.ok(Math.hypot(symbols[0].x - 300, symbols[0].y - 300) < 1.5);
});
