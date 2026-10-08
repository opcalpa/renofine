#!/usr/bin/env node
/**
 * Rimlighetsspärren för rastervägen (docs/floorplan-import-byggplan-2026-10.md, skiva 2).
 *
 * Fyra fasta fall mot src/lib/planPlausibility.ts. Inget nätverk, ingen modell:
 *   node evals/check-plausibility.mjs
 * Avslutar med kod 1 om något fall dömer fel.
 */
import { checkPlanPlausibility } from '../src/lib/planPlausibility.ts';

const rect = (x, y, w, h) => ({
  points: [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ],
});

const cases = [
  {
    name: '2026-10-08 schablonen: fyra identiska 10 m²-kvadrater + arkramen 171 m²',
    expectOk: false,
    input: {
      // A1-arket rastrerat 1600×1130 px, ~10 mm/px.
      sheet: { widthMM: 16000, heightMM: 11300 },
      wallCount: 12,
      rooms: [
        rect(1000, 1000, 3162, 3162),
        rect(4500, 1000, 3162, 3162),
        rect(1000, 4500, 3162, 3162),
        rect(4500, 4500, 3162, 3162),
        rect(300, 200, 15400, 11100),
      ],
    },
  },
  {
    name: 'rimlig trea: tre olika rum, 52 m²',
    expectOk: true,
    input: {
      sheet: { widthMM: 12000, heightMM: 9000 },
      wallCount: 10,
      rooms: [rect(0, 0, 5000, 4000), rect(5000, 0, 3500, 4000), rect(0, 4000, 4000, 3000)],
    },
  },
  {
    name: 'ett jätterum som täcker arket',
    expectOk: false,
    input: {
      sheet: { widthMM: 10000, heightMM: 8000 },
      wallCount: 4,
      rooms: [rect(200, 200, 9600, 7600)],
    },
  },
  {
    name: 'två rum på en 20 m²-etta',
    expectOk: true,
    input: {
      sheet: { widthMM: 8000, heightMM: 6000 },
      wallCount: 6,
      rooms: [rect(0, 0, 4000, 3500), rect(4000, 0, 2000, 3000)],
    },
  },
];

let passed = 0;
for (const c of cases) {
  const verdict = checkPlanPlausibility(c.input);
  const good = verdict.ok === c.expectOk;
  if (good) passed++;
  const label = verdict.ok ? 'godkänd' : `avvisad (${verdict.reasons.join(', ')})`;
  console.log(`${good ? 'PASS' : 'FAIL'}  ${c.name} → ${label}`);
}
console.log(`\n${passed}/${cases.length}`);
process.exit(passed === cases.length ? 0 : 1);
