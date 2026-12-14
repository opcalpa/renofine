import { test } from 'node:test';
import assert from 'node:assert/strict';
import { colourFromLabel } from '@/components/floormap/photos/labelColour';

test('a thing\'s colour is read from the reading\'s words; wood wins over a white glaze; none gives null', () => {
  assert.equal(colourFromLabel('runt matbord i teak')?.name, 'teak');
  assert.equal(colourFromLabel('beige tresitssoffa')?.name, 'beige');
  assert.equal(colourFromLabel('vitlaserad ek byrå')?.name, 'ek');
  assert.equal(colourFromLabel('vit garderob')?.name, 'vit');
  assert.equal(colourFromLabel('svart kontorsstol')?.name, 'svart');
  assert.equal(colourFromLabel('dubbelsäng'), null);
  assert.equal(colourFromLabel('bokhylla'), null, 'bok in bokhylla is no beech');
});
