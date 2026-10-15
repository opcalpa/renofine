/** The scale printed on the sheet, metric or imperial (scaleText.ts). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scalesFromText } from '@/lib/vectorPlan/scaleText';

test('metric title blocks', () => {
  assert.deepEqual(scalesFromText(['Skala 1:50']), [50]);
  assert.deepEqual(scalesFromText(['SCALE 1 : 100', 'A3']), [100]);
  assert.deepEqual(scalesFromText(['1:20']), [20]);
});

test("an architect's imperial scales", () => {
  assert.deepEqual(scalesFromText(['SCALE: 1/4"=1\'-0"']), [48]);
  assert.deepEqual(scalesFromText(['SCALE: 1/8" = 1\'-0"']), [96]);
  assert.deepEqual(scalesFromText(['3/16"=1\'']), [64]);
  assert.deepEqual(scalesFromText(['1 1/2" = 1\'-0"']), [8]);
  assert.deepEqual(scalesFromText(['1" = 10\'-0"']), [120]);
});

test('every scale on the sheet, and nothing that only looks like one', () => {
  assert.deepEqual(scalesFromText(['SCALE: 1/4"=1\'-0"', 'SCALE: 1/8"=1\'-0"']), [48, 96]);
  assert.deepEqual(scalesFromText(['2025-05-18', '3,5 m²', '1/2', 'DWG 11:30', 'Rum 1']), []);
});

test('a scale written with its paper size is read: 1:100/A3 (Lazuli, 2026-10-15)', () => {
  assert.deepEqual(scalesFromText(['1:100/A3']), [100]);
  assert.deepEqual(scalesFromText(['SKALA 1:50/A1']), [50]);
});
