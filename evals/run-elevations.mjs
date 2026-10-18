#!/usr/bin/env node
/**
 * Väggvyer: läser elevationerna på ett blad (kök AA/BB, badrum AA–DD) med
 * appens kod och dömer varje vy mot ett handavläst facit
 * (evals/corpus/<blad>.elev.json): bredd, kakelhöjd och skåp per sort.
 *
 * Usage: node evals/run-elevations.mjs <pdf> [--facit f.json] [--scale 20]
 */
import fs from 'node:fs';
import path from 'node:path';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { extractPageLines } from '../src/lib/vectorPlan/segments.ts';
import { removeHatching } from '../src/lib/vectorPlan/hatch.ts';
import { detectPlan } from '../src/lib/vectorPlan/rooms.ts';
import { findElevations } from '../src/lib/vectorPlan/elevations.ts';

const args = process.argv.slice(2);
const flag = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const pdfPath = args[0];
const mmPerPt = (25.4 / 72) * Number(flag('--scale', '20'));
const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(pdfPath)), verbosity: 0 }).promise;
const page = await doc.getPage(1);
const vp = page.getViewport({ scale: 1 });
const t0 = performance.now();
const raw = extractPageLines(pdfjs.OPS, await page.getOperatorList(), vp, {});
const { lines, areas, grid } = removeHatching(raw);
const plan = detectPlan(lines.segments, lines.arcs, mmPerPt, vp);
const plans = plan.rooms.map((r) => {
  const xs = r.points.map((p) => p.x / mmPerPt), ys = r.points.map((p) => p.y / mmPerPt);
  return { x0: Math.min(...xs) - 20, y0: Math.min(...ys) - 20, x1: Math.max(...xs) + 20, y1: Math.max(...ys) + 20 };
});
const why = args.includes('--why') ? (f, r) => console.log(`  avvisad @${Math.round(f.x0)},${Math.round(f.y)} (${Math.round((f.x1 - f.x0) * mmPerPt)} mm): ${r}`) : undefined;
const views = findElevations(lines.segments, areas, grid, mmPerPt, lines.arcs, why);
console.log(`${path.basename(pdfPath)} — ${views.length} vyer på ${Math.round(performance.now() - t0)} ms (planens rum: ${plan.rooms.length})`);
const summary = (v) => {
  const k = {};
  for (const b of v.boxes) k[b.kind] = (k[b.kind] ?? 0) + 1;
  return k;
};
views.forEach((v, i) => {
  console.log(`  vy ${i + 1} @${Math.round(v.x0)},${Math.round(v.floorY)}  ${v.widthMm} × ${v.heightMm} mm  kakel ${v.tileTopMm ?? '—'}${v.tileTopMm ? ` (${Math.round(v.tileShare * 100)} %)` : ''}  ${JSON.stringify(summary(v))}${v.doors.length ? `  dörr ${v.doors.map((d) => `${d.leftMm}–${d.rightMm}`).join(', ')}` : ''}`);
  if (args.includes('--boxes')) for (const b of v.boxes) console.log(`      ${b.kind.padEnd(7)} ${b.leftMm}–${b.rightMm}  h ${b.bottomMm}–${b.topMm}  fronter ${b.fronts}`);
});

let pass = true;
const facitPath = flag('--facit', null);
if (facitPath) {
  const facit = JSON.parse(fs.readFileSync(facitPath, 'utf8'));
  let ok = 0;
  for (const want of facit.views) {
    const v = views.find((x) => Math.abs(x.x0 - want.at[0]) < 40 && Math.abs(x.floorY - want.at[1]) < 20);
    const checks = [];
    if (!v) checks.push('hittas inte');
    else {
      if (want.widthMm !== undefined && Math.abs(v.widthMm - want.widthMm) > 60) checks.push(`bredd ${v.widthMm} mot ${want.widthMm}`);
      if (want.tileTopMm !== undefined && (want.tileTopMm === null ? v.tileTopMm !== null : Math.abs((v.tileTopMm ?? -9999) - want.tileTopMm) > 120)) checks.push(`kakel ${v.tileTopMm} mot ${want.tileTopMm}`);
      for (const [kind, n] of Object.entries(want.boxes ?? {})) {
        const got = v.boxes.filter((b) => b.kind === kind).length;
        if (got !== n) checks.push(`${kind} ${got} mot ${n}`);
      }
    }
    const good = checks.length === 0;
    if (good) ok++;
    console.log(`  ${good ? '✅' : '❌'} ${want.name.padEnd(18)} ${checks.join(', ')}`);
  }
  const extra = views.length - (facit.expectedViews ?? views.length);
  console.log(`  ${extra > 0 ? '❌' : '✅'} ${'inga extra vyer'.padEnd(18)} ${views.length} hittade, ${facit.expectedViews} väntade`);
  if (extra <= 0) ok++;
  console.log(`  ${ok} av ${facit.views.length + 1} vyer`);
  pass = ok === facit.views.length + 1;
}
process.exit(pass ? 0 : 1);
