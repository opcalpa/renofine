#!/usr/bin/env node
/**
 * How much of each wall every sale plan's LINES draw (inkShare.ts), bucketed, with the walls under
 * 0.6 (the ones the app asks "Vägg här?" about) as index:share/length. Run before changing the
 * threshold or inkShare; 20 okt: 9 walls under 0.6 on 9 plans, none on 01/04/06/10.
 *
 *   npx tsx evals/run-ink-share.mjs            (SALE_PLANS_DIR overrides the folder)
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
  { const s = plan.inkShare; const b = [0,0,0,0,0]; s.forEach((v) => b[v < 0.3 ? 0 : v < 0.6 ? 1 : v < 0.8 ? 2 : v < 0.95 ? 3 : 4]++); const low = plan.walls.map((w, i) => [i, s[i], Math.round(Math.hypot(w.x2-w.x1,w.y2-w.y1))]).filter(([, v]) => v < 0.6).map(([i, v, l]) => `${i}:${v.toFixed(2)}/${l}mm`); console.log(f.slice(0, 2), `väggar ${plan.walls.length}`, `<.3 ${b[0]} | .3-.6 ${b[1]} | .6-.8 ${b[2]} | .8-.95 ${b[3]} | ≥.95 ${b[4]}`, low.join(" ")); }
}
