#!/usr/bin/env node
/**
 * A fingerprint of every sale plan through the LINE reader, at the scale the
 * app suggests: rooms, m², walls, openings by kind, furnishings by kind. Run it
 * before and after a change to vectorPlan/ and diff the output — a change that
 * moves a number nobody meant to move shows up here.
 *
 *   npx tsx evals/run-sale-plans.mjs            (SALE_PLANS_DIR overrides the folder)
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
const { extractPageLines } = await import('../src/lib/vectorPlan/segments.ts');
const { removeHatching } = await import('../src/lib/vectorPlan/hatch.ts');
const { evaluateScale, scalesToTry, suggestScale } = await import('../src/lib/vectorPlan/scale.ts');
const { scalesFromText } = await import('../src/lib/vectorPlan/scaleText.ts');
const { toPlanWalls } = await import('../src/lib/vectorPlan/planWalls.ts');
const { classifyFixtures } = await import('../src/lib/vectorPlan/fixtures.ts');
const DIR = process.env.SALE_PLANS_DIR ?? path.join(os.homedir(), 'PA/Documents/Projekt/Renofine/Renomate Random/Floor plans');
for (const f of fs.readdirSync(DIR).filter((x) => x.endsWith('.pdf')).sort()) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(path.join(DIR, f))), verbosity: 0 }).promise;
  const page = await doc.getPage(1);
  const vp = page.getViewport({ scale: 1 });
  const lines = removeHatching(extractPageLines(pdfjs.OPS, await page.getOperatorList(), vp, {})).lines;
  const text = (await page.getTextContent()).items.map((i) => i.str ?? '').join(' ');
  const written = scalesFromText(text);
  const cands = scalesToTry(written).map((s) => evaluateScale(lines, s));
  const best = suggestScale(cands, written);
  if (!best) { console.log(f.slice(0, 2), 'ingen skala'); continue; }
  const r = best.result;
  const plan = toPlanWalls(r.walls, r.doors, r.passages, r.rooms.map((q) => q.points), r.fixtures, r.bodies, undefined, r.rooms.filter((q) => q.kind === 'balcony').map((q) => q.points));
  const kinds = plan.openings.reduce((m, o) => ((m[o.kind] = (m[o.kind] ?? 0) + 1), m), {});
  const fx = classifyFixtures(r.fixtures, r.rooms.map(() => undefined)).reduce((m, c) => ((m[c.kind] = (m[c.kind] ?? 0) + 1), m), {});
  console.log(f.slice(0, 2), `1:${best.scale}`, `rum ${r.rooms.length}`, `${best.totalM2.toFixed(1)} m²`, `väggar ${plan.walls.length}`, JSON.stringify(kinds), JSON.stringify(fx));
}
