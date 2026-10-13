/**
 * The wall view's chains along the objects: Jossi's kitchen AA is the
 * reference — 13 · 800 · 13 · 600 · 600 … from corner to corner.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { objectChains } from '@/components/floormap/elevation/objectChains';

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

test('overlapping units are clipped, not counted twice', () => {
  const [floor] = objectChains([unit(0, 610), unit(600, 600)], 1200);
  assert.deepEqual(floor.spans.map((s) => s.toMM - s.fromMM), [610, 590]);
});
