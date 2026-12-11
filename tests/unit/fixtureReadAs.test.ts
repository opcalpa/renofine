/**
 * A reading laid in again at another size keeps what each thing was read as (pictureImport.ts, atArea): the
 * home's area given afterwards changes the measures, never the sorts (Gotlandsgatan 11 dec: read again 7 %
 * smaller, a basin was gone and one ST became two, because every rule in mm moved with the scale).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyFixtures } from '../../src/lib/vectorPlan/fixtures';
import type { Fixture } from '../../src/lib/vectorPlan/fixtureShapes';

const box = (w: number, h: number, more: Partial<Fixture> = {}): Fixture => ({ x: 1000, y: 1000, w, h, rotationDeg: 0, layer: '', room: 0, againstWall: true, inner: false, drains: 0, rounded: false, picture: true, ...more });

test('a thing keeps what it was read as at every size', () => {
  const [read] = classifyFixtures([box(600, 600)], ['Sovrum']);
  for (const f of [0.5, 0.8, 0.93, 1.07, 1.3, 2]) {
    const [again] = classifyFixtures([box(600 * f, 600 * f, { readAs: read })], ['Sovrum']);
    assert.deepEqual(again, read, `at ${f}×`);
  }
});

test('without a first reading the size decides, as before', () => {
  const kinds = [0.3, 1, 3].map((f) => classifyFixtures([box(600 * f, 600 * f)], ['Sovrum'])[0].kind);
  assert.ok(new Set(kinds).size > 1, `the rule in mm is still there: ${kinds.join(', ')}`);
});
