/**
 * The wall view's chains along the objects: Jossi's kitchen AA is the
 * reference — 13 · 800 · 13 · 600 · 600 … from corner to corner.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chainLabelPlaces, objectChains } from '@/components/floormap/elevation/objectChains';

const unit = (leftMM: number, widthMM: number, extra: Partial<{ heightMM: number; bottomMM: number }> = {}) => ({
  leftMM,
  widthMM,
  heightMM: extra.heightMM ?? 720,
  bottomMM: extra.bottomMM ?? 100,
});

test('a floor run: corner gap, units with the 13 mm gaps between, corner gap', () => {
  const [floor] = objectChains([unit(13, 800), unit(826, 600), unit(1426, 600)], 2500);
  assert.equal(floor.row, 'floor');
  assert.deepEqual(
    floor.spans.map((s) => [s.kind, s.toMM - s.fromMM]),
    [['gap', 13], ['object', 800], ['gap', 13], ['object', 600], ['object', 600], ['gap', 474]]
  );
});

test('outlets and a sink on its unit add no edges', () => {
  const outlet = { leftMM: 300, widthMM: 80, heightMM: 80, bottomMM: 1140 };
  // Base units 100 + 720 = 820 high; the sink stands on the worktop above.
  const sink = unit(1000, 500, { heightMM: 200, bottomMM: 850 });
  const chains = objectChains([unit(0, 800), unit(800, 800), outlet, sink], 1600);
  assert.deepEqual(chains.map((c) => c.row), ['floor']);
  assert.equal(chains[0].spans.length, 2);
});

test('wall-hung units form their own row; an empty row is left out', () => {
  const chains = objectChains([unit(0, 600, { bottomMM: 1400 }), unit(600, 600, { bottomMM: 1400 })], 1200);
  assert.deepEqual(chains.map((c) => c.row), ['wall']);
  assert.deepEqual(objectChains([], 3000), []);
});

test('an oven built into a tall unit gives no hung row over it (F112)', () => {
  const tall = unit(900, 600, { heightMM: 2200, bottomMM: 0 });
  const oven = unit(900, 595, { heightMM: 595, bottomMM: 450 });
  assert.deepEqual(objectChains([tall, oven], 3200).map((c) => c.row), ['floor']);
});

test('overlapping units are clipped, not counted twice', () => {
  const [floor] = objectChains([unit(0, 610), unit(600, 600)], 1200);
  assert.deepEqual(floor.spans.map((s) => s.toMM - s.fromMM), [610, 590]);
});

test('every chain adds up to the wall: random runs, no edge lost or counted twice (C-F17)', () => {
  // A carpenter adds the chain up and must land on the wall; 25 mm missing was the bug.
  let seed = 7;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let n = 0; n < 200; n++) {
    const wall = 1500 + Math.round(r() * 4500);
    const items = Array.from({ length: 1 + Math.floor(r() * 6) }, () => {
      const width = 150 + Math.round(r() * 800);
      return { leftMM: Math.round(r() * (wall - width)), widthMM: width, heightMM: 300 + Math.round(r() * 1800), bottomMM: r() < 0.6 ? 0 : 1400 };
    });
    for (const chain of objectChains(items, wall)) {
      const total = chain.spans.reduce((sum, s) => sum + (s.toMM - s.fromMM), 0);
      assert.equal(Math.round(total), wall, `row ${chain.row}: ${JSON.stringify(chain.spans)}`);
      chain.spans.forEach((s, i) => {
        assert.ok(s.toMM > s.fromMM, `empty span ${JSON.stringify(s)}`);
        if (i > 0) assert.equal(s.fromMM, chain.spans[i - 1].toMM, 'spans meet edge to edge');
      });
    }
  }
});

test('F404: the 100 mm to the corner is a span with its own number, and the chain adds up to the wall', () => {
  // Varv 4: three 600 units on a 1 900 wall, 100 left at the start.
  const [floor] = objectChains([unit(100, 600), unit(700, 600), unit(1300, 600)], 1900);
  assert.deepEqual(floor.spans.map((s) => [s.kind, s.toMM - s.fromMM]), [['gap', 100], ['object', 600], ['object', 600], ['object', 600]]);
  assert.equal(floor.spans.reduce((sum, s) => sum + s.toMM - s.fromMM, 0), 1900);
  // At the wall view's scale (~0.2 px/mm) 100 mm is 20 px: too narrow between its ticks, so it goes outside, never dropped.
  assert.deepEqual(chainLabelPlaces(floor.spans, 0.2), ['beforeStart', 'inside', 'inside', 'inside']);
});

test('every span is labelled: narrow ends outside, narrow middles above', () => {
  const [floor] = objectChains([unit(13, 800), unit(826, 600), unit(1426, 1060)], 2500);
  const places = chainLabelPlaces(floor.spans, 0.2);
  assert.equal(places.length, floor.spans.length);
  assert.equal(places[0], 'beforeStart');
  assert.equal(places[2], 'above');
  assert.equal(places[places.length - 1], 'afterEnd');
});

test('a sink wider than its unit is still on it: the row over the worktop measures the wall units', () => {
  const base = [0, 600, 1200].map((x) => unit(x, 600, { heightMM: 900, bottomMM: 0 }));
  const hung = [unit(0, 600, { bottomMM: 1400 }), unit(600, 600, { bottomMM: 1400 })];
  const sink = unit(497, 800, { heightMM: 200, bottomMM: 900 });
  const wall = objectChains([...base, ...hung, sink], 2400).find((c) => c.row === 'wall')!;
  assert.deepEqual(wall.spans.filter((s) => s.kind === 'object').map((s) => s.toMM - s.fromMM), [600, 600]);
});
