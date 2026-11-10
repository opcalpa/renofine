/**
 * One finish text per row of objects with the same colour (blind review 5 nov, panelfynd 3).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { finishLabelSpans, type FinishLabelInput } from '@/components/floormap/editor/render/finishLabels';

const unit = (id: string, cx: number, label = 'NCS S 0502-Y · Alcro', rotation = 0, cy = 0): FinishLabelInput => ({
  id, label, cx, cy, rotation, w: 60, d: 60,
});

test('four units side by side in one colour write one text, under the middle, the row wide', () => {
  const spans = finishLabelSpans([unit('a', 30), unit('b', 90), unit('c', 150), unit('d', 210)], 3);
  const shown = [...spans.entries()].filter(([, s]) => s);
  assert.equal(shown.length, 1);
  const [id, span] = shown[0];
  assert.ok(id === 'b' || id === 'c');
  assert.equal(span!.width, 240);
  const centre = (id === 'b' ? 90 : 150) + span!.offset;
  assert.equal(centre, 120);
});

test('a different colour, a gap or another wall keeps its own text', () => {
  const spans = finishLabelSpans(
    [unit('a', 30), unit('b', 90, 'Vit'), unit('c', 400), unit('d', 30, undefined, 90, 300)],
    3,
  );
  assert.equal([...spans.values()].filter(Boolean).length, 4);
});

test('a rotated row is found along its own axis', () => {
  const spans = finishLabelSpans([unit('a', 0, undefined, 90, 30), unit('b', 0, undefined, 90, 90)], 3);
  assert.equal([...spans.values()].filter(Boolean).length, 1);
});
