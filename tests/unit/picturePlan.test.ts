/**
 * The picture rung's text side (picturePlan.ts): which texts become room
 * seeds, and what the sheet says about its size. Cases from the ten sale
 * plans and Lazuli's LGHT 1601 (2026-10-15).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isRoomName, seedsFromTexts, splitLabel, totalM2FromTexts } from '@/lib/rasterPlan/picturePlan';

test('a label with its area splits into name and m²', () => {
  assert.deepEqual(splitLabel('Sovrum 1 ca 11 m²'), { name: 'Sovrum 1', m2: 11 });
  assert.deepEqual(splitLabel('WC ca 1,5 m²'), { name: 'WC', m2: 1.5 });
  assert.deepEqual(splitLabel('KÖK'), { name: 'KÖK' });
});

test('room names are short words for rooms; sentences, headings and the title block are not', () => {
  for (const n of ['BADRUM', 'Sovrum/arb.rum', 'Vardagsrum/Kök', 'Rum 3', 'WC/D', 'Balkong', 'KLK']) assert.ok(isRoomName(n), n);
  for (const n of ['Lazuli', 'PLANRITNING', 'RH ca 2300', 'finnas plats för kök, wc/dusch, plats för vistelse', 'Typ 2-plans radhus med uteplats / Rum 4,5 / Boyta'])
    assert.ok(!isRoomName(splitLabel(n).name), n);
});

test('a name broken after its slash is joined with the line under it', () => {
  const seeds = seedsFromTexts(
    [
      { text: 'Bad/', x: 500, y: 300 },
      { text: 'Tvätt', x: 505, y: 312 },
      { text: 'Hall', x: 300, y: 300 },
      { text: 'Kök', x: 400, y: 380 },
    ],
    1000,
    1400,
  );
  assert.deepEqual(seeds.map((s) => s.name).sort(), ['Bad/Tvätt', 'Hall', 'Kök']);
});

test('an area written under a bare name lends its m² to it', () => {
  const [seed] = seedsFromTexts([{ text: 'Sovrum 2', x: 500, y: 500 }, { text: 'ca 13 m²', x: 502, y: 515 }], 1000, 1400);
  assert.equal(seed.writtenM2, 13);
});

test("the plan's names stay together; a room word far off in a legend is dropped", () => {
  const plan = [
    { text: 'Hall', x: 300, y: 400 },
    { text: 'Kök', x: 380, y: 420 },
    { text: 'Sovrum', x: 340, y: 520 },
    { text: 'Badrum', x: 420, y: 480 },
  ];
  const seeds = seedsFromTexts([...plan, { text: 'Kök', x: 950, y: 1350 }], 1000, 1400);
  assert.equal(seeds.length, 4);
  assert.ok(seeds.every((s) => s.y < 1000));
});

test("the flat's total comes from the heading or the file name, never from one room's area", () => {
  assert.equal(totalM2FromTexts(['4 (3) RoK, ca 89 m²', 'Sovrum 1 ca 11 m²']), 89);
  assert.equal(totalM2FromTexts(['06 Lägenhet 4 rok 89 kvm (Riksbyggen).pdf']), 89);
  assert.equal(totalM2FromTexts(['Sovrum ca 11 m²', 'WC ca 1,5 m²']), null);
});

test('cupboard and appliance codes the vision model lists are never rooms (held-out ho06, ho10)', () => {
  const texts = ['Sovrum', 'G', 'L', 'K/F', 'TM/TT', 'Hyllor', 'VVB', 'Klk', 'WC', 'Mat', 'Kök'].map((text, i) => ({ text, x: 100 + (i % 4) * 120, y: 100 + Math.floor(i / 4) * 120 }));
  const names = seedsFromTexts(texts, 600, 500, { listed: true }).map((s) => s.name);
  assert.deepEqual(names.sort(), ['Klk', 'Kök', 'Mat', 'Sovrum', 'WC']);
});
