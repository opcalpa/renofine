import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FloorMapShape } from '@/components/floormap/types';
import { facitFromShapes, handgreppTo, describe } from '@/lib/planFacit/planFacit';

const PX = 0.1;
const room = (id: string, name: string, x0: number, x1: number, lineMM = 0) => ({
  id, type: 'room', name, coordinates: { points: [{ x: x0, y: 0 }, { x: x1, y: 0 }, { x: x1, y: 400 }, { x: x0, y: 400 }] },
  metadata: lineMM ? { ceiling: { lineMM } } : {},
}) as unknown as FloorMapShape;
const thing = (id: string, libraryId: string, x: number, y = 200) => ({
  id, type: 'freehand', coordinates: { points: [{ x, y }] }, metadata: { isUnifiedObject: true, unifiedObjectId: libraryId, placementX: x, placementY: y },
}) as unknown as FloorMapShape;
/** An opening in the wall x = 400, between the two rooms. */
const opening = (id: string, openingKind: string) => ({
  id, type: 'opening', openingKind, coordinates: { x1: 400, y1: 150, x2: 400, y2: 240 },
}) as unknown as FloorMapShape;

const right = [room('a', 'KÖK', 0, 400), room('b', 'HALL', 400, 800, 120), thing('t1', 'range_hood', 100), thing('t2', 'hvac_radiator', 200), thing('t3', 'furniture_desk', 600), opening('o', 'passage')];
const facit = facitFromShapes(right, PX);

test('a plan that is the facit needs nothing done by hand', () => {
  assert.deepEqual(handgreppTo(facit, right, PX), []);
  assert.deepEqual(facit.openings, [{ rooms: ['HALL', 'KÖK'], kind: 'passage' }]);
  assert.equal(facit.rooms.HALL.ceilingLine, true);
});

test('what the photos or the import got wrong is one handgrepp each, a thing in the wrong room is a move', () => {
  const wrong = [room('a', 'KÖK', 0, 400), room('b', 'HALL', 400, 800), thing('t2', 'hvac_radiator', 200), thing('t3', 'furniture_desk', 100), thing('t4', 'furniture_bookshelf', 300), opening('o', 'door')];
  const rows = handgreppTo(facit, wrong, PX).map(describe).sort();
  assert.deepEqual(rows, [
    'HALL: taklinje ska finnas',
    'HALL–KÖK: door ska vara passage',
    'flytta furniture_desk från KÖK till HALL',
    'lägg in range_hood i KÖK',
    'ta bort furniture_bookshelf i KÖK',
  ]);
});

test('family, not library id: a wall-hung toilet where the facit has a toilet is right', () => {
  const f = facitFromShapes([room('a', 'BAD', 0, 400), thing('t', 'plumbing_toilet', 100)], PX);
  assert.deepEqual(handgreppTo(f, [room('a', 'BAD', 0, 400), thing('t', 'plumbing_toilet_wall_hung', 100)], PX), []);
});

test('a room the plan lacks is said, and its things are counted as to add', () => {
  const rows = handgreppTo(facit, [room('a', 'KÖK', 0, 400), thing('t1', 'range_hood', 100), thing('t2', 'hvac_radiator', 200)], PX).map(describe);
  assert.ok(rows.includes('rummet HALL saknas'));
  assert.ok(rows.includes('lägg in furniture_desk i HALL'));
});

test('what nobody has checked is not counted, in either direction', () => {
  const f = { ...facitFromShapes([room('a', 'HALL', 0, 400), thing('t', 'furniture_desk', 100)], PX), unknown: ['HALL:furniture_desk'] };
  assert.deepEqual(handgreppTo(f, [room('a', 'HALL', 0, 400)], PX), []);
  assert.deepEqual(handgreppTo(f, [room('a', 'HALL', 0, 400), thing('t', 'furniture_desk', 100), thing('u', 'furniture_desk', 200)], PX), []);
});
