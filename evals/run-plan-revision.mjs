#!/usr/bin/env node
/**
 * Plan rev A → rev B (twin-drawings-accumulate): reads two vector plans with
 * the app's own reader and says what rev B would change on a plan imported
 * from rev A, with the app's own diff (src/components/floormap/editor/planRevision.ts).
 *
 * The mätpunkt: the same file as rev B ⇒ 0 changes. Rev B is shifted on the
 * "sheet" before the diff, so the alignment has to find it.
 *
 * Usage:
 *   node evals/run-plan-revision.mjs [revA.pdf] [revB.pdf] [--scale 20] [--scale-b 22.4]
 * --scale-b reads rev B in another scale: the diff must say "skalfel" once instead of a change per wall.
 * Defaults to Furusundsgatan 14 (Fall A) against itself. Exit 0 = the same file gives 0 changes.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { extractPageLines } from '../src/lib/vectorPlan/segments.ts';
import { removeHatching } from '../src/lib/vectorPlan/hatch.ts';
import { detectPlan } from '../src/lib/vectorPlan/rooms.ts';
import { toPlanWalls } from '../src/lib/vectorPlan/planWalls.ts';
import { mainPlanOnly } from '../src/lib/vectorPlan/mainPlan.ts';
import { alignRevision, changeCounts, diffPlanRevision, scaleFault } from '../src/components/floormap/editor/planRevision.ts';

const FALL_A = path.join(os.homedir(), 'PA/Documents/Projekt/Renofine/Floorplan-vektor-2026-10-08/testfall/A-layout-revA.pdf');
const args = process.argv.slice(2);
const files = args.filter((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
const scaleAt = args.indexOf('--scale');
const scale = scaleAt >= 0 ? Number(args[scaleAt + 1]) : 20;
const scaleBAt = args.indexOf('--scale-b');
const scaleB = scaleBAt >= 0 ? Number(args[scaleBAt + 1]) : scale;
const revA = files[0] ?? FALL_A;
const revB = files[1] ?? revA;
/** World units per mm, as the planner's default. */
const WPM = 0.1;

async function read(file, scale) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(file)), verbosity: 0 }).promise;
  const layerNames = {};
  const oc = await doc.getOptionalContentConfig();
  for (const [id, group] of oc) layerNames[id] = group.name;
  const page = await doc.getPage(1);
  const vp = page.getViewport({ scale: 1 });
  const lines = removeHatching(extractPageLines(pdfjs.OPS, await page.getOperatorList(), vp, layerNames)).lines;
  const mmPerPt = (25.4 / 72) * scale;
  const result = mainPlanOnly(detectPlan(lines.segments, lines.arcs, mmPerPt, vp));
  const outlines = result.rooms.map((r) => r.points);
  const balconies = outlines.filter((_, i) => result.rooms[i].kind === 'balcony');
  const plan = toPlanWalls(result.walls, result.doors, result.passages, outlines, result.fixtures, result.bodies, result.doorReachMm, balconies, result.drawn, result.windows);
  return {
    walls: plan.walls.map((w) => ({ x1: w.x1 * WPM, y1: w.y1 * WPM, x2: w.x2 * WPM, y2: w.y2 * WPM, thicknessMM: w.thicknessMm })),
    openings: plan.openings.map((o) => ({ wall: o.wallIndex, t: o.t, kind: o.kind, widthMM: o.widthMm })),
  };
}

const a = await read(revA, scale);
const b = await read(revB, scaleB);
// Rev B lies elsewhere on the sheet: 1 234 mm right, 567 mm up.
const shifted = b.walls.map((w) => ({ ...w, x1: w.x1 + 123.4, x2: w.x2 + 123.4, y1: w.y1 - 56.7, y2: w.y2 - 56.7 }));
const old = a.walls.map((as, i) => ({ id: `w${i}`, as, handEdited: false }));
const oldOpenings = a.openings.map((o, i) => {
  const w = a.walls[o.wall];
  return { id: `o${i}`, wallId: `w${o.wall}`, at: { x: w.x1 + (w.x2 - w.x1) * o.t, y: w.y1 + (w.y2 - w.y1) * o.t }, kind: o.kind, widthMM: o.widthMM, handEdited: false };
});
const t0 = performance.now();
const fit = alignRevision(a.walls, shifted, WPM);
const diff = diffPlanRevision(old, oldOpenings, shifted, b.openings, fit, WPM);
const ms = Math.round(performance.now() - t0);
const factor = scaleFault(fit, a.walls.length, b.walls.length);

const n = (o) => ({ stämmer: o.same.length, ändras: o.moved.length, nya: o.added.length, tasBort: o.removed.length });
console.log(`rev A ${path.basename(revA)}: ${a.walls.length} väggar, ${a.openings.length} öppningar`);
console.log(`rev B ${path.basename(revB)}: ${b.walls.length} väggar, ${b.openings.length} öppningar`);
console.log(`läge: ${fit.matched} väggar på plats (${fit.agree} av ${fit.long} långa lika långa), skala ${fit.k.toFixed(4)}, förskjutning ${(fit.dx / WPM).toFixed(0)} / ${(fit.dy / WPM).toFixed(0)} mm (${ms} ms)`);
if (factor) console.log(`skalfel: rev B ${Math.round((factor - 1) * 100)} % i allt`);
console.log('väggar   ', n(diff.walls));
console.log('öppningar', n(diff.openings));
const changes = diff.walls.moved.length + diff.walls.added.length + diff.walls.removed.length + diff.openings.moved.length + diff.openings.added.length + diff.openings.removed.length;
console.log(`ändringar: ${changes}`);
const said = changeCounts(diff);
console.log(`dialogen säger: ${said.moved} flyttas, ${said.added} nya, ${said.removed} tas bort; öppningar ${said.openingsMoved} flyttas, ${said.openingsAdded} nya, ${said.openingsRemoved} tas bort`);
if (revA === revB && scaleB === scale) process.exit(changes === 0 && !factor ? 0 : 1);
