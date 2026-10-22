/**
 * Ritbordet (D1, våg 7): the sheet lies only where something is, squared to
 * whole metres; the grid fades in by on-screen spacing and draws each line
 * once at its coarsest weight; and Delete after Cmd+A asks before it leaves
 * hidden things, locked things or the drawing under the plan behind.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FloorMapShape } from '@/components/floormap/types';
import { BLANK_SHEET_SHARE, blankSheet, gridLines, gridSteps, planIsEmpty, sheetBounds, SHEET_MARGIN_MM, unionOf } from '@/components/floormap/editor/render/boardGeometry';
import { leftovers, selectAllIds, shouldAskClearAll } from '@/components/floormap/editor/clearPlan';
import { washRoomColor } from '@/components/floormap/editor/render/roomTone';
import { ROOM_WASH } from '@/components/floormap/editor/render/surfaceTokens';

const PPM = 0.1; // world units per mm
const P = 'plan-1';

const wall = (id: string, x1: number, y1: number, x2: number, y2: number, extra: Partial<FloorMapShape> = {}): FloorMapShape =>
  ({ id, type: 'wall', planId: P, coordinates: { x1, y1, x2, y2 }, ...extra }) as FloorMapShape;
const image = (id: string, extra: Partial<FloorMapShape> = {}): FloorMapShape =>
  ({ id, type: 'image', planId: P, locked: true, coordinates: { x: 0, y: 0, width: 600, height: 500 }, ...extra }) as FloorMapShape;
const rect = (id: string, extra: Partial<FloorMapShape> = {}): FloorMapShape =>
  ({ id, type: 'rectangle', planId: P, coordinates: { left: 100, top: 100, width: 50, height: 50 }, ...extra }) as FloorMapShape;

test('an empty plan has no sheet', () => {
  assert.equal(sheetBounds([], P, PPM), null);
  assert.equal(planIsEmpty([], P), true);
  // Another plan's shapes and the wall views are not this sheet.
  assert.equal(sheetBounds([wall('w', 0, 0, 100, 0, { planId: 'other' })], P, PPM), null);
  assert.equal(planIsEmpty([rect('r', { shapeViewMode: 'elevation' } as Partial<FloorMapShape>)], P), true);
});

test('the sheet is what is drawn plus a margin, squared to whole metres', () => {
  // A 4 m wall from (0.25 m, 0.3 m).
  const s = sheetBounds([wall('w', 25, 30, 425, 30)], P, PPM)!;
  const metre = 1000 * PPM;
  for (const v of [s.minX, s.minY, s.maxX, s.maxY]) assert.equal(Math.round(v / metre) * metre, v);
  const m = SHEET_MARGIN_MM * PPM;
  assert.ok(s.minX <= 25 - m && s.maxX >= 425 + m);
  assert.ok(s.minY <= 30 - m && s.maxY >= 30 + m);
  // Never more than a metre of slack beyond the margin.
  assert.ok(s.minX > 25 - m - metre && s.maxX < 425 + m + metre);
});

test('a drawing under the plan alone still lies on a sheet', () => {
  const s = sheetBounds([image('i')], P, PPM)!;
  assert.ok(s && s.minX < 0 && s.maxX > 600 && s.maxY > 500);
});

test('the grid shows a step only once its lines are far enough apart on screen', () => {
  // zoom 1, 0.1 world/mm: 10 cm = 10 px, 50 cm = 50 px.
  const near = gridSteps(1, PPM);
  assert.deepEqual(near.map((s) => s.stepMm), [100, 500, 1000, 5000, 10000]);
  // 10 cm at 10 px is just past the threshold: faint, still fading in.
  assert.ok(near[0].alpha > 0 && near[0].alpha < 0.05);
  // Zoomed far out the 10 cm and 50 cm lines are gone.
  const far = gridSteps(0.1, PPM);
  assert.equal(far[0].stepMm, 1000);
  // Fading is continuous: a little more zoom, a little more alpha.
  const a = gridSteps(0.8, PPM).find((s) => s.stepMm === 100)?.alpha ?? 0;
  const b = gridSteps(1.2, PPM).find((s) => s.stepMm === 100)?.alpha ?? 0;
  assert.ok(b > a);
});

test('each grid line is drawn once, at the weight of its coarsest step', () => {
  const steps = gridSteps(4, PPM); // all steps fully in
  const lines = gridLines(0, 1000, steps); // 0..10 m in world units
  assert.equal(lines.length, 101); // every 10 cm, 0 and 10 m included
  const at = (x: number) => lines.find((l) => Math.abs(l.at - x) < 1e-6)!.alpha;
  assert.ok(at(100) > at(50), 'a metre line is heavier than a 50 cm line');
  assert.ok(at(50) > at(10), 'a 50 cm line is heavier than a 10 cm line');
  assert.ok(at(500) >= at(100), 'a 5 m line is at least a metre line');
  assert.equal(new Set(lines.map((l) => l.at)).size, lines.length);
  assert.deepEqual(gridLines(10, 0, steps), []);
});

test('Cmd+A takes what can be seen and moved', () => {
  const shapes = [wall('w', 0, 0, 100, 0), rect('hid', { hidden: true }), rect('lock', { locked: true }), image('img')];
  assert.deepEqual(selectAllIds(shapes, P), ['w']);
  const left = leftovers(shapes, P);
  assert.deepEqual([left.hidden.map((s) => s.id), left.drawings.map((s) => s.id), left.locked.map((s) => s.id)], [['hid'], ['img'], ['lock']]);
});

test('Delete asks only when it would leave unseen things behind', () => {
  const visible = [wall('w1', 0, 0, 100, 0), wall('w2', 100, 0, 100, 100)];
  const withHidden = [...visible, rect('cab', { hidden: true })];
  // Everything selected, something hidden: ask.
  assert.equal(shouldAskClearAll(withHidden, P, ['w1', 'w2']), true);
  // Only part selected: an ordinary delete.
  assert.equal(shouldAskClearAll(withHidden, P, ['w1']), false);
  // Nothing hidden: an ordinary delete.
  assert.equal(shouldAskClearAll(visible, P, ['w1', 'w2']), false);
  // Nothing left to see, only the drawing under the plan: Delete with nothing selected asks.
  assert.equal(shouldAskClearAll([image('img')], P, []), true);
  // Nothing selected while there is something to see: Delete does nothing, as before.
  assert.equal(shouldAskClearAll(withHidden, P, []), false);
  // An empty plan never asks.
  assert.equal(shouldAskClearAll([], P, []), false);
  // Everything selected with rooms among it: this question, not "Ta bort 5 rum?" (blind review 22 okt).
  const room = { id: 'r', type: 'room', planId: P, roomId: 'room-1', coordinates: { points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }] } } as unknown as FloorMapShape;
  assert.equal(shouldAskClearAll([...visible, room], P, ['w1', 'w2', 'r']), true);
  // Only the room selected: its own question, as before.
  assert.equal(shouldAskClearAll([...visible, room], P, ['r']), false);
});

test('an empty plan has a blank sheet in the middle of the view, that grows with what is drawn', () => {
  const s = blankSheet({ zoom: 2, panX: -100, panY: 0 }, { width: 800, height: 600 });
  // Centred on the view's middle in world units: ((400 + 100) / 2, 300 / 2).
  assert.equal((s.minX + s.maxX) / 2, 250);
  assert.equal((s.minY + s.maxY) / 2, 150);
  assert.ok(Math.abs((s.maxX - s.minX) * 2 - 800 * BLANK_SHEET_SHARE) < 1e-9);
  const grown = unionOf(s, { minX: 0, minY: 0, maxX: 1000, maxY: 50 })!;
  assert.deepEqual([grown.minX, grown.maxX], [0, 1000]);
  assert.equal(grown.maxY, s.maxY);
  assert.equal(unionOf(null, s), s);
});

test('a room colour becomes a pale wash of the same hue', () => {
  const hsl = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    const d = max - min;
    const s = d === 0 ? 0 : l > 0.5 ? d / (2 - max - min) : d / (max + min);
    const h = d === 0 ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return { h: h * 60, s, l };
  };
  for (const vivid of ['#60a5fa', '#a78bfa', '#fbbf24', '#34d399']) {
    const washed = washRoomColor(vivid)!;
    const a = hsl(vivid);
    const b = hsl(washed);
    assert.ok(Math.abs(a.h - b.h) < 6, `${vivid} keeps its hue (${washed})`);
    assert.ok(b.s <= ROOM_WASH.maxSaturation + 0.02, `${vivid} is calmed (${washed})`);
    assert.ok(b.l >= ROOM_WASH.minLightness - 0.01 && b.l <= ROOM_WASH.maxLightness + 0.01, `${vivid} is light (${washed})`);
  }
  // Alpha stays, unknown formats pass through, nothing stays nothing.
  assert.match(washRoomColor('rgba(96, 165, 250, 0.10)')!, /^rgba\(\d+, \d+, \d+, 0\.1\)$/);
  assert.equal(washRoomColor('hsl(10 50% 50%)'), 'hsl(10 50% 50%)');
  assert.equal(washRoomColor(null), null);
});
