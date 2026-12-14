import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AMBIENT, HEMI, KEY, deltaE, lab, shadeDiffuse } from '@/components/floormap/3d/utils/lighting';

/**
 * Dom 14 dec § 3 ("Vyerna visar samma bostad"): a painted wall in daylight shows its own colour.
 * Before: a white wall read ΔE 7 (south) to 18.5 (north), beige on two sides of the same room.
 */
const FACES: Record<string, [number, number, number]> = { north: [0, 0, -1], south: [0, 0, 1], east: [1, 0, 0], west: [-1, 0, 0] };
const WALLS = ['#f8f8f6', '#E3DFD5', '#ece8df', '#c9c6a9', '#CDD0C5', '#d5c6af', '#9a9a9a', '#3d372d', '#2F5D4E', '#8a6a4a'];

test('fills with grey only: no tone from the sky, the ground or the key', () => {
  for (const hex of [HEMI.sky, HEMI.ground, AMBIENT.color, KEY.color]) {
    const [, a, b] = lab(hex);
    assert.ok(Math.abs(a) < 0.5);
    assert.ok(Math.abs(b) < 0.5);
  }
});

for (const hex of WALLS) test(`${hex}: within ΔE 6 facing the light, 10 away from it, and the same tone on all four`, () => {
  const shown = Object.values(FACES).map((n) => shadeDiffuse(hex, n, false));
  assert.ok(Math.min(...shown.map((s) => deltaE(hex, s))) <= 6, `${Math.min(...shown.map((s) => deltaE(hex, s)))} > 6`);
  for (const s of shown) assert.ok(deltaE(hex, s) <= 10, `${deltaE(hex, s)} > 10`);
  const bs = shown.map((s) => lab(s)[2]);
  const as = shown.map((s) => lab(s)[1]);
  assert.ok(Math.max(...bs) - Math.min(...bs) <= 2, `${Math.max(...bs) - Math.min(...bs)} > 2`);
  assert.ok(Math.max(...as) - Math.min(...as) <= 2, `${Math.max(...as) - Math.min(...as)} > 2`);
});

test('tells the two walls of a corner, and the ceiling, apart by lightness', () => {
  const L = Object.values(FACES).map((n) => lab(shadeDiffuse('#f8f8f6', n, false))[0]);
  assert.ok(Math.max(...L) - Math.min(...L) >= 5);
  const ceiling = lab(shadeDiffuse('#f8f8f6', [0, -1, 0], false))[0];
  assert.ok(Math.max(...L) - ceiling >= 3);
});

test('never burns a white surface to white (corners and the ceiling line would vanish)', () => {
  for (const n of [...Object.values(FACES), [0, 1, 0] as [number, number, number], [0, -1, 0] as [number, number, number]]) {
    assert.notEqual(shadeDiffuse('#f8f8f6', n, false), '#ffffff');
    assert.ok(lab(shadeDiffuse('#f8f8f6', n, false))[0] < 97.5);
  }
});

for (const hex of WALLS) test(`${hex}: in the sun (orbit, outdoors) within ΔE 6`, () => {
  assert.ok(deltaE(hex, shadeDiffuse(hex, FACES.south, true)) <= 6, `${deltaE(hex, shadeDiffuse(hex, FACES.south, true))} > 6`);
});

for (const hex of ['#C9A06B', '#B89468', '#f4f2ee', '#8a6a4a']) test(`floor ${hex} within ΔE 6 as a floor, sun or not, and 10 as a ceiling`, () => {
  assert.ok(deltaE(hex, shadeDiffuse(hex, [0, 1, 0], false)) <= 6, `${deltaE(hex, shadeDiffuse(hex, [0, 1, 0], false))} > 6`);
  assert.ok(deltaE(hex, shadeDiffuse(hex, [0, 1, 0], true)) <= 6, `${deltaE(hex, shadeDiffuse(hex, [0, 1, 0], true))} > 6`);
  assert.ok(deltaE(hex, shadeDiffuse(hex, [0, -1, 0], false)) <= 10, `${deltaE(hex, shadeDiffuse(hex, [0, -1, 0], false))} > 10`);
});
