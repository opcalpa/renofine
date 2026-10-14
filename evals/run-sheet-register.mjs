#!/usr/bin/env node
/**
 * Lager: passar ett blad på planen som redan finns? Varje blad läses i 1:20
 * med appens kod och passas in på basbladets väggar (register.ts). Facit:
 * samma hems planblad passar (≥ REGISTER_MIN_FIT), andra vyer gör det inte.
 *
 * Usage: node evals/run-sheet-register.mjs <bas.pdf> <blad.pdf>=ja|nej ...
 */
import fs from 'node:fs';
import path from 'node:path';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { extractPageLines } from '../src/lib/vectorPlan/segments.ts';
import { removeHatching } from '../src/lib/vectorPlan/hatch.ts';
import { detectPlan } from '../src/lib/vectorPlan/rooms.ts';
import { REGISTER_MIN_FIT, registerSheet } from '../src/lib/vectorPlan/register.ts';

const mmPerPt = (25.4 / 72) * Number(process.env.SCALE ?? 20);
const walls = async (f) => {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(f)), verbosity: 0 }).promise;
  const page = await doc.getPage(1);
  const vp = page.getViewport({ scale: 1 });
  const { lines } = removeHatching(extractPageLines(pdfjs.OPS, await page.getOperatorList(), vp, {}));
  return detectPlan(lines.segments, lines.arcs, mmPerPt, vp).walls;
};
const [base, ...pairs] = process.argv.slice(2);
const baseWalls = await walls(base);
let ok = 0;
for (const pair of pairs) {
  const [file, want] = pair.split('=');
  const r = registerSheet(await walls(file), baseWalls);
  const fits = !!r && r.fit >= REGISTER_MIN_FIT;
  const good = fits === (want === 'ja');
  if (good) ok++;
  console.log(`  ${good ? '✅' : '❌'} ${path.basename(file).padEnd(34)} passar ${fits ? 'ja ' : 'nej'} (${r ? Math.round(r.fit * 100) : 0} %), facit ${want}`);
}
console.log(`  ${ok} av ${pairs.length} lager`);
process.exit(ok === pairs.length ? 0 : 1);
