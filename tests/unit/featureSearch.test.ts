/** Pass 7: the palette's search finds what is not an object, and leads to the right place. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findFeatures } from '@/components/floormap/editor/featureSearch';

const ids = (q: string) => findFeatures(q).map((f) => f.id);

test('the words the user test typed find their feature', () => {
  assert.equal(ids('bänkskiva')[0], 'worktop');
  assert.equal(ids('glasvägg')[0], 'glassWall');
  assert.equal(ids('måttkedja')[0], 'dimensionChain');
  assert.equal(ids('sockel')[0], 'plinth');
  assert.equal(ids('nisch')[0], 'niche');
  assert.equal(ids('dörr')[0], 'door');
  // Dom 3 dec § 4 (opening-size-in-3d): an interior window and a glass partition are windows.
  assert.ok(ids('glasparti').includes('window'));
  assert.equal(ids('innerfönster')[0], 'window');
});

test('a partial word finds it as it is typed', () => {
  assert.ok(ids('bänk').includes('worktop'));
  assert.ok(ids('glas').includes('glassWall'));
});

test('F217: the chain over the cabinets is found beside the plan chain', () => {
  assert.equal(ids('skåpmått')[0], 'cabinetChain');
  assert.ok(ids('måttkedja').includes('cabinetChain'));
  assert.ok(ids('mått över skåpen').includes('cabinetChain'));
});

test('an object word finds no feature, and nothing is found for nothing', () => {
  assert.deepEqual(ids('kylskåp'), []);
  assert.deepEqual(ids(''), []);
});
