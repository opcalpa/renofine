/**
 * The sheet classifier against what the detectors found on real sheets
 * (evals/lab/classify.mjs, 15 okt): Jossi's set and the sale-plan corpus.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifySheet } from '@/lib/vectorPlan/sheetKind';

const sheets: [string, number, number, boolean, string][] = [
  // name, plausible rooms, views, lies on the drawn plan, kind
  ['Layout rev E', 11, 1, false, 'plan'],
  ['Layout (2)', 9, 1, false, 'plan'],
  ['Ceiling (el)', 9, 1, true, 'plan'],
  ['Flooring onto the plan', 6, 1, true, 'plan'],
  ['Kitchen', 6, 2, false, 'elevation'],
  ['Bathroom', 6, 5, false, 'elevation'],
  ['WC', 5, 4, false, 'elevation'],
  ['Köks soffa (sketch)', 0, 0, false, 'none'],
  // A sale plan's filled walls read as 2 rooms at 1:75: a plan, and the import says how little it found.
  ['Riksbyggen sale plan (filled walls)', 2, 0, false, 'plan'],
  ['Villa bygglov', 5, 0, false, 'plan'],
];

for (const [name, rooms, views, fitsPlan, kind] of sheets) {
  test(`${name} is ${kind}`, () => assert.equal(classifySheet({ rooms, views, fitsPlan }), kind));
}

test('a flooring sheet with no plan drawn yet is asked about, not guessed', () => {
  assert.equal(classifySheet({ rooms: 6, views: 1, fitsPlan: false }), 'ask');
});

test('an elevation sheet of one wall only, with no rooms read, is an elevation', () => {
  assert.equal(classifySheet({ rooms: 0, views: 1, fitsPlan: false }), 'elevation');
});

test('a sale plan with its area written and one stray view is a plan, not a question (Peab 01)', () => {
  assert.equal(classifySheet({ rooms: 4, views: 1, fitsPlan: false }), 'ask');
  assert.equal(classifySheet({ rooms: 4, views: 1, fitsPlan: false, writtenArea: true }), 'plan');
  // Three views or more is still an elevation sheet's sign, written area or not.
  assert.equal(classifySheet({ rooms: 4, views: 3, fitsPlan: false, writtenArea: true }), 'elevation');
});

test('a sale plan with its area written and two stray views is a plan (Peab Borås 08 opened as "Väggvyer")', () => {
  assert.equal(classifySheet({ rooms: 6, views: 2, fitsPlan: false, writtenArea: true }), 'plan');
  // Jossi's kitchen sheet: two views, no area written: still an elevation.
  assert.equal(classifySheet({ rooms: 6, views: 2, fitsPlan: false }), 'elevation');
});
