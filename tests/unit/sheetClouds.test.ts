/**
 * Molnen på exportbladet (BACKLOG plan-versions-and-revision-clouds × sheet-export-with-title-block):
 * the planner's revision clouds drawn on the sheet sit around the change in the plan's own
 * millimetres and scale with the plan (1:20 is 2.5 times 1:50), the triangle carries the letter,
 * and a room sheet only gets the clouds that reach into its room.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { TFunction } from 'i18next';
import type { FloorMapShape } from '@/components/floormap/types';
import { planDiff } from '@/components/floormap/editor/versions/planDiff';
import { buildCloudView, type SheetClouds } from '@/components/floormap/editor/export/cloudView';
import { defaultSheetClouds } from '@/components/floormap/editor/export/sheetRevisions';
import { buildDrawingSheet } from '@/components/floormap/editor/export/sheetSpec';
import { segsBounds, type DItem, type DPath } from '@/components/floormap/editor/export/drawing';
import type { PlanVersion } from '@/components/floormap/editor/versions/planVersions';

const K = 0.1;
const wall = (id: string, x1: number, y1: number, x2: number, y2: number) =>
  ({ id, type: 'wall', planId: 'p', thicknessMM: 100, heightMM: 2400, coordinates: { x1: x1 * K, y1: y1 * K, x2: x2 * K, y2: y2 * K } }) as FloorMapShape;
const before = (): FloorMapShape[] => [wall('n', 0, 0, 4000, 0), wall('e', 4000, 0, 4000, 3000), wall('s', 4000, 3000, 0, 3000), wall('w', 0, 3000, 0, 0)];
const after = (): FloorMapShape[] => before().map((s) => (s.id === 'e' ? wall('e', 4600, 0, 4600, 3000) : s));
const clouds = (): SheetClouds => ({ rev: 'B', fromRev: 'A', before: before(), after: after(), changes: planDiff(before(), after()) });

const t = ((key: string, fallback?: unknown, opts?: Record<string, unknown>) => {
  let s = typeof fallback === 'string' ? fallback : key;
  const vars = (typeof fallback === 'object' ? fallback : opts) as Record<string, unknown> | undefined;
  for (const [k, v] of Object.entries(vars ?? {})) s = s.replace(`{{${k}}}`, String(v));
  return s;
}) as unknown as TFunction;
const title = { project: 'P', address: '', drawnBy: '', date: '2026-10-22', rev: 'B', revRows: [{ rev: 'B', date: '2026-10-22', text: '1 vägg flyttad' }] };

const isCloud = (i: DItem): i is DPath => i.k === 'path' && !i.fill && !i.dash && i.segs.some((s) => s[0] === 'C') && i.segs.length > 12;

test('the cloud surrounds the moved wall, old and new place, in the plan\'s millimetres', () => {
  const v = buildCloudView({ clouds: clouds(), pxPerMm: K, scale: 50, hidden: [] });
  const cloud = v.items.filter(isCloud);
  assert.equal(cloud.length, 1);
  const b = segsBounds(cloud[0].segs)!;
  assert.ok(b.x < 4000 - 50 && b.x + b.w > 4600 + 50, `cloud ${b.x}..${b.x + b.w} does not hold 4000 and 4600`);
  assert.ok(b.y < 0 && b.y + b.h > 3000);
  // The triangle's letter, and the old place dashed.
  assert.ok(v.items.some((i) => i.k === 'text' && i.text === 'B'));
  assert.ok(v.items.some((i) => i.k === 'path' && !!i.dash));
});

test('on the sheet the cloud scales as the plan does: 1:20 is 2.5 times 1:50', () => {
  const at = (scale: number) => {
    const page = buildDrawingSheet({ kind: 'plan', shapes: after(), planId: 'p', pxPerMm: K, paper: 'A3', scale, title, clouds: clouds(), t });
    // The plan's cloud, not the legend's little one.
    // The box the scallops run along (their ends), not the bulges, which keep their size on paper.
    const ends = (p: DPath) => p.segs.flatMap((s) => (s[0] === 'M' ? [[s[1], s[2]]] : s[0] === 'C' ? [[s[5], s[6]]] : []));
    const c = page.items.filter(isCloud).map(ends).filter((pts) => Math.max(...pts.map((q) => q[0])) - Math.min(...pts.map((q) => q[0])) > 10);
    assert.equal(c.length, 1, `one cloud at 1:${scale}`);
    const xs = c[0].map((q) => q[0]);
    return Math.max(...xs) - Math.min(...xs);
  };
  const w20 = at(20);
  const w50 = at(50);
  assert.ok(Math.abs(w20 / w50 - 2.5) < 1e-6, `1:20 ${w20} vs 1:50 ${w50}`);
  // 1:50: the move (600) + the wall (100) + 150 clear on each side = 1 000 mm = 20 mm on paper.
  assert.ok(Math.abs(w50 - 20) < 1e-6, `${w50} mm`);
});

test('the legend explains the cloud, and without clouds there is none', () => {
  const page = buildDrawingSheet({ kind: 'plan', shapes: after(), planId: 'p', pxPerMm: K, paper: 'A3', scale: 50, title, clouds: clouds(), t });
  const texts = page.items.flatMap((i) => (i.k === 'text' ? [i.text] : []));
  assert.ok(texts.includes('Ändrat i rev B (sedan rev A)'), texts.join(' | '));
  const plain = buildDrawingSheet({ kind: 'plan', shapes: after(), planId: 'p', pxPerMm: K, paper: 'A3', scale: 50, title, t });
  assert.equal(plain.items.filter(isCloud).length, 0);
});

test('a room sheet only takes the clouds that reach its room', () => {
  const far = { x: 20000, y: 20000, w: 1000, h: 1000 };
  assert.equal(buildCloudView({ clouds: clouds(), pxPerMm: K, scale: 20, hidden: [], within: far }).items.filter(isCloud).length, 0);
  const near = { x: 3500, y: 0, w: 1500, h: 3000 };
  assert.equal(buildCloudView({ clouds: clouds(), pxPerMm: K, scale: 20, hidden: [], within: near }).items.filter(isCloud).length, 1);
});

test('the sheet\'s own clouds without the planner\'s: since the newest version, or what the newest changed', () => {
  const v = (rev: string, shapes: FloorMapShape[]): PlanVersion => ({ id: rev, planId: 'p', rev, name: '', createdAt: '2026-10-01T00:00:00Z', shapes });
  assert.equal(defaultSheetClouds([], after()), null);
  assert.equal(defaultSheetClouds([v('A', before())], before()), null);
  const sinceA = defaultSheetClouds([v('A', before())], after())!;
  assert.deepEqual([sinceA.rev, sinceA.fromRev, sinceA.changes.length], ['B', 'A', 1]);
  const inB = defaultSheetClouds([v('A', before()), v('B', after())], after())!;
  assert.deepEqual([inB.rev, inB.fromRev], ['B', 'A']);
});
