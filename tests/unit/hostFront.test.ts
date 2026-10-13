/**
 * The host's front leaves room for what is built into it
 * (BACKLOG object-host-relation, step 2): the oven takes its slot in the tall
 * unit and the doors fill the bands above and under it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { elevationPrims } from '@/components/floormap/objectLibrary/grammar/rules';
import type { Prim } from '@/components/floormap/objectLibrary/grammar/types';

const tall = { kind: 'cabinet' } as const;
const dims = { w: 600, d: 2200 }; // a 2 200 tall unit on a 150 plinth: front 0–2 050 from the top
const oven = { x: 0, y: 2200 - 800 - 600, w: 600, h: 600 }; // 800 up, 600 high → 800–1 400 from the top

const fronts = (prims: Prim[]) =>
  prims.filter((p): p is Extract<Prim, { t: 'rect' }> => p.t === 'rect' && p.line === 'outline' && p.fill === 'tone');

test('no door is drawn where the oven sits', () => {
  const out = fronts(elevationPrims(tall, dims, { bottomMM: 0, cutouts: [oven] }));
  assert.ok(out.length >= 2);
  for (const r of out) assert.ok(r.y + r.h <= oven.y + 0.01 || r.y >= oven.y + oven.h - 0.01, `front at ${r.y}–${r.y + r.h} overlaps the oven`);
  assert.ok(out.some((r) => r.y + r.h <= oven.y), 'a door above the oven');
  assert.ok(out.some((r) => r.y >= oven.y + oven.h), 'a door under the oven');
});

test('without anything built in, the unit keeps its full doors', () => {
  const plain = fronts(elevationPrims(tall, dims, { bottomMM: 0 }));
  assert.ok(plain.some((r) => r.y < oven.y + oven.h && r.y + r.h > oven.y), 'a door covers the oven slot');
});

test('a narrower appliance leaves filler panels beside it', () => {
  const narrow = { x: 100, y: oven.y, w: 400, h: 600 };
  const out = fronts(elevationPrims(tall, dims, { bottomMM: 0, cutouts: [narrow] }));
  const beside = out.filter((r) => r.y === narrow.y);
  assert.equal(beside.length, 2);
});
