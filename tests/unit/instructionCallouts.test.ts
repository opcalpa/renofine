/**
 * The instruction layer (work-instructions-callout-layer): notes in the margins, lines that do not
 * cross, a numbered list past eight.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FloorMapShape } from '@/components/floormap/types';
import { instructionsOf, layoutCallouts, MAX_FREE, type Instruction } from '@/components/floormap/editor/instructions/callouts';

const rect = (id: string, x: number, y: number, notes?: string, extra: Partial<FloorMapShape> = {}): FloorMapShape =>
  ({ id, type: 'rectangle', planId: 'p', coordinates: { left: x, top: y, width: 10, height: 10 }, notes, ...extra }) as unknown as FloorMapShape;
const frame = { x0: 0, y0: 0, x1: 1000, y1: 800 };
const same = (p: { x: number; y: number }) => p;

test('only written notes on the plan in view become instructions, at the middle of their shape', () => {
  const list = instructionsOf([
    rect('a', 0, 0, 'Förbered el i skåpet för fläkten'),
    rect('b', 0, 0, '   '),
    rect('c', 0, 0),
    rect('d', 0, 0, 'Annan plan', { planId: 'q' }),
    rect('e', 0, 0, 'Dold', { hidden: true }),
  ], 'p');
  assert.deepEqual(list.map((i) => i.shapeId), ['a']);
  assert.deepEqual(list[0].anchor, { x: 5, y: 5 });
});

test('a note goes to the margin on its own side and the notes keep their dots order, so no line crosses', () => {
  const items: Instruction[] = [
    { shapeId: 'low-left', text: 'x', anchor: { x: 100, y: 600 } },
    { shapeId: 'high-left', text: 'x', anchor: { x: 200, y: 100 } },
    { shapeId: 'right', text: 'x', anchor: { x: 900, y: 300 } },
  ];
  const { mode, placed } = layoutCallouts(items, same, frame);
  assert.equal(mode, 'free');
  const by = Object.fromEntries(placed.map((p) => [p.shapeId, p]));
  assert.equal(by['low-left'].side, 'left');
  assert.equal(by.right.side, 'right');
  assert.ok(by['high-left'].y < by['low-left'].y);
});

test('notes crowded at one height are stacked without overlapping and stay inside the frame', () => {
  const items: Instruction[] = Array.from({ length: 6 }, (_, i) => ({ shapeId: `n${i}`, text: 'Kakel till 2 050 mm, fog grå', anchor: { x: 50, y: 790 } }));
  const { placed } = layoutCallouts(items, same, frame);
  const sorted = [...placed].sort((a, b) => a.y - b.y);
  for (let i = 1; i < sorted.length; i++) assert.ok(sorted[i].y >= sorted[i - 1].y + sorted[i - 1].h);
  assert.ok(sorted[0].y >= frame.y0);
  assert.ok(sorted.at(-1)!.y + sorted.at(-1)!.h <= frame.y1);
});

test('past eight notes the dots are numbered in reading order', () => {
  const items: Instruction[] = Array.from({ length: MAX_FREE + 1 }, (_, i) => ({ shapeId: `n${i}`, text: 't', anchor: { x: 10 * i, y: 500 - 10 * i } }));
  const { mode, placed } = layoutCallouts(items, same, frame);
  assert.equal(mode, 'numbered');
  assert.deepEqual(placed.map((p) => p.n), Array.from({ length: MAX_FREE + 1 }, (_, i) => i + 1));
  assert.equal(placed[0].shapeId, `n${MAX_FREE}`);
});

test('a sheet that hides a category hides its notes too: the electrician sees the electrical notes', () => {
  const lamp = { ...rect('lamp', 0, 0, 'Dimbar'), metadata: { isUnifiedObject: true, unifiedObjectId: 'ceiling_light' } } as unknown as FloorMapShape;
  const sink = { ...rect('sink', 0, 0, 'Avlopp flyttas'), metadata: { isUnifiedObject: true, unifiedObjectId: 'kitchen_sink' } } as unknown as FloorMapShape;
  const all = instructionsOf([lamp, sink], 'p').map((i) => i.shapeId);
  assert.deepEqual(all, ['lamp', 'sink']);
  const elSheet = instructionsOf([lamp, sink], 'p', undefined, ['kitchen', 'plumbing']).map((i) => i.shapeId);
  assert.ok(elSheet.includes('lamp') && !elSheet.includes('sink'), JSON.stringify(elSheet));
});
