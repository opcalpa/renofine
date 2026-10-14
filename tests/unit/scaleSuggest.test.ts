/**
 * PDF import, scale suggestion: fixtures drawn to cabinet-module size settle a
 * tie between neighbouring scales (Jossi's flooring sheet read 9 plausible
 * rooms at 1:25 and 6 at 1:20, but its cabinets measure 600 only at 1:20).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { suggestScale, type ScaleCandidate } from '@/lib/vectorPlan/scale';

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
