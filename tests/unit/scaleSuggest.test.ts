/**
 * PDF import, scale suggestion: fixtures drawn to cabinet-module size settle a
 * tie between neighbouring scales (Jossi's flooring sheet read 9 plausible
 * rooms at 1:25 and 6 at 1:20, but its cabinets measure 600 only at 1:20).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shortOfWrittenArea, suggestScale, type ScaleCandidate } from '@/lib/vectorPlan/scale';

const cand = (scale: number, rooms: number, hits: number, sides: number): ScaleCandidate =>
  ({ scale, mmPerUnit: 1, result: { rooms: [], walls: [], doors: [], passages: [], fixtures: [], bodies: [] } as unknown as ScaleCandidate['result'],
     plausibleRooms: rooms, plausibleDoors: 0, totalM2: 80, plausibleTotal: true, moduleHits: hits, moduleSides: sides });

test('module-sized fixtures beat more rooms at the neighbouring scale', () => {
  assert.equal(suggestScale([cand(20, 6, 38, 46), cand(25, 9, 4, 60)])?.scale, 20);
});

test('without module evidence, most plausible rooms wins as before', () => {
  assert.equal(suggestScale([cand(20, 6, 1, 4), cand(25, 9, 0, 6)])?.scale, 25);
});

test('module evidence that is not clearly ahead does not override', () => {
  assert.equal(suggestScale([cand(20, 6, 10, 20), cand(25, 9, 6, 20)])?.scale, 25);
});

test('one room at every scale is no plan: no suggestion', () => {
  assert.equal(suggestScale([cand(20, 1, 0, 0), cand(50, 1, 0, 0), cand(100, 0, 0, 0)]), null);
});

const area = (scale: number, rooms: number, totalM2: number): ScaleCandidate => ({ ...cand(scale, rooms, 0, 0), totalM2 });

// Measured on the Peab/Riksbyggen sale plans, 16 Oct 2026 (BACKLOG import-ladder-gate-written-area).
test('a scale far from the area written on the sheet is not suggested (Peab 02: 1:75 read 20 of 50 m²)', () => {
  const peab02 = [area(50, 3, 10), area(75, 2, 20), area(200, 6, 20)];
  assert.equal(suggestScale(peab02)?.scale, 200);
  assert.equal(suggestScale(peab02, [], 50), null);
});

test('within the written area, the usual ranking picks (Riksbyggen 06: 1:100 105 m² beats 1:200 41 m² for 89)', () => {
  assert.equal(suggestScale([area(75, 6, 64), area(100, 7, 105), area(200, 7, 41)], [], 89)?.scale, 100);
});

test('a scale printed on the sheet wins even when its area is off', () => {
  assert.equal(suggestScale([area(100, 4, 37), area(200, 14, 48)], [100], 89)?.scale, 100);
});

test('the line reader falls short under half the written area, or with no plan at all', () => {
  assert.equal(shortOfWrittenArea(area(100, 4, 37), 89), true);
  assert.equal(shortOfWrittenArea(area(100, 4, 28), 35), false);
  assert.equal(shortOfWrittenArea(null, 50), true);
});

test('with no area written, nothing falls short and nothing is filtered', () => {
  assert.equal(shortOfWrittenArea(null, null), false);
  assert.equal(suggestScale([area(75, 2, 20)], [], null)?.scale, 75);
});
