/**
 * The type gate (settleDocumentType): a specific type needs words the model read on the page, except where the
 * type is decided from the picture. A floor plan is lines and rooms, often with no printed word at all: atlasen
 * 18 dec, maklarbild-tre-rum.png came back floor_plan, confidence 1, type_evidence null, three times out of three,
 * and the gate filed it as Övrigt, so Nytt projekt said "Hittade inget att lägga in".
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { settleDocumentType } from '@/services/smartUploadService';

test('a floor plan with nothing to quote stays a floor plan', () => {
  assert.equal(settleDocumentType('floor_plan', 1, null).type, 'floor_plan');
  assert.equal(settleDocumentType('floor_plan', 0.95, '').type, 'floor_plan');
});

test('a weak floor-plan reading is still demoted', () => {
  assert.equal(settleDocumentType('floor_plan', 0.4, null).type, 'other');
});

test('a quoted word that is not in the text still demotes a floor plan', () => {
  assert.equal(settleDocumentType('floor_plan', 1, 'Planritning', 'Offert från Bygg AB').type, 'other');
});

test('a paper type with nothing to quote is still Övrigt', () => {
  assert.equal(settleDocumentType('invoice', 1, null).type, 'other');
  assert.equal(settleDocumentType('quote', 0.95, '').type, 'other');
});
