#!/usr/bin/env node
/**
 * Tvillingen: blir Jossis ritningar EN plan? Planbladet läses som grund (rum,
 * väggar, inredning), sedan läggs golvbladet, el-bladet och väggvybladen
 * ovanpå med samma kod som appen (register.ts, landFloorLayer, readElectrical
 * + elHost, väggvyns val av vägg) — och varje bidrag döms på planens EGNA rum
 * och väggar, inte på bladets. Det är frågan Carl ställer: hamnar golvet i
 * rätt rum, lampan i rätt rum, uttaget på en vägg, väggvyn på rätt vägg?
 *
 *   node evals/run-twin.mjs            (facit: evals/corpus/jossi-twin.json)
 *   JOSSI_DIR=/annan/mapp node evals/run-twin.mjs
 *
 * "Mappen": hela mappen (båda nivåerna) sorteras som "Ladda upp en ritning" gör (sheetRole.ts):
 * grunden, lagerbladen, väggvyerna, och resten med skäl; i den ordningen ska den ge samma modell
 * som bladen ett och ett ovan (facit: `folder` i jossi-twin.json). --no-folder hoppar över den.
 *
 * Exit 0 = allt på plats.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { extractPageLines } from '../src/lib/vectorPlan/segments.ts';
import { removeHatching } from '../src/lib/vectorPlan/hatch.ts';
import { detectPlan } from '../src/lib/vectorPlan/rooms.ts';
import { toPlanWalls } from '../src/lib/vectorPlan/planWalls.ts';
import { registerSheet, REGISTER_MIN_FIT } from '../src/lib/vectorPlan/register.ts';
import { landFloorLayer } from '../src/lib/vectorPlan/floorLayer.ts';
import { readElectrical } from '../src/lib/vectorPlan/symbols.ts';
import { elHost } from '../src/lib/vectorPlan/fixtureWall.ts';
import { findElevations } from '../src/lib/vectorPlan/elevations.ts';
import { assignViews, wallFacing, INSTALLATION_BOX_MM } from '../src/lib/vectorPlan/viewWalls.ts';
import { classifyFixtures } from '../src/lib/vectorPlan/fixtures.ts';
import { doorsAsDrawn } from './lib/doorCheck.mjs';
import { wallPages } from '../src/components/floormap/elevation/edgeRuns.ts';
import { evaluateScale, scalesToTry, suggestScale, mmPerUnitForScale } from '../src/lib/vectorPlan/scale.ts';
import { scalesFromText } from '../src/lib/vectorPlan/scaleText.ts';
import { mainPlanOnly } from '../src/lib/vectorPlan/mainPlan.ts';
import { agreement, MIN_LINES, pickBase, sortSheets, titleBlockMarks } from '../src/lib/vectorPlan/sheetRole.ts';

/** Wall views at the elevation scale where they stand a room high (elevationImport.ts sheetViews). */
function sheetViewCount(lines, areas, grid) {
  let best = null;
  for (const s of [20, 25, 50, 10]) {
    const v = findElevations(lines.segments, areas, grid, mmPerUnitForScale(s), lines.arcs);
    if (!v.length) continue;
    const off = v.map((x) => Math.abs(x.heightMm - 2600)).sort((a, b) => a - b)[Math.floor(v.length / 2)];
    if (!best || off < best.off) best = { off, n: v.length };
  }
  return best?.n ?? 0;
}

const DIR = process.env.JOSSI_DIR ?? path.join(os.homedir(), 'PA/Documents/Boende/Furusundsgatan 14/Renovering/Ritningar/Ritningar');
const facit = JSON.parse(fs.readFileSync(new URL('./corpus/jossi-twin.json', import.meta.url), 'utf8'));
const mmPerPt = (25.4 / 72) * facit.scale;
/** The elevation import's own tolerance (elevationImport.ts FIT_SHARE). */
const FIT_SHARE = 0.08;
/** A door's centre lies in the wall, this far at most from the room's edge (sheetWalls.ts). */
const DOOR_REACH_MM = 450;

async function read(file) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(path.join(DIR, file))), verbosity: 0 }).promise;
  const page = await doc.getPage(1);
  const vp = page.getViewport({ scale: 1 });
  const raw = extractPageLines(pdfjs.OPS, await page.getOperatorList(), vp, {});
  const { lines, areas, grid } = removeHatching(raw);
  return { vp, raw, lines, areas, grid, plan: detectPlan(lines.segments, lines.arcs, mmPerPt, vp) };
}
const inside = (p, poly) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
};
const results = [];
const verdict = (group, name, ok, detail) => {
  results.push({ group, ok });
  console.log(`  ${ok ? '✅' : '❌'} ${name.padEnd(26)} ${detail}`);
};

// ── Grunden ────────────────────────────────────────────────────────────────
// --base "<fil>": another revision of the layout as the ground (its room points in facit.otherBases).
const baseArg = process.argv.indexOf('--base');
const baseFile = baseArg >= 0 ? process.argv[baseArg + 1] : facit.base;
const roomPoints = baseFile === facit.base ? facit.rooms : facit.otherBases?.[baseFile];
if (!roomPoints) throw new Error(`Inga rumspunkter för ${baseFile} i jossi-twin.json`);
const base = await read(baseFile);
const rooms = base.plan.rooms;
const planned = toPlanWalls(base.plan.walls, base.plan.doors, base.plan.passages, rooms.map((r) => r.points), base.plan.fixtures, base.plan.bodies, undefined, rooms.filter((r) => r.kind === 'balcony').map((r) => r.points));
const walls = planned.walls;
const names = rooms.map((r) => Object.entries(roomPoints).find(([, [x, y]]) => inside({ x: x * mmPerPt, y: y * mmPerPt }, r.points))?.[0] ?? null);
const roomAt = (mm) => {
  const i = rooms.findIndex((r) => inside(mm, r.points));
  return i < 0 ? null : (names[i] ?? `rum ${i}`);
};
const asDrawn = doorsAsDrawn(planned, base.plan.doors);
console.log(`\nGrund: ${baseFile} — ${rooms.length} rum, ${walls.length} väggar, dörrar som slår åt ritningens håll ${asDrawn.ok} av ${asDrawn.of}`);
for (const name of Object.keys(roomPoints)) verdict('rum', name, names.includes(name), names.includes(name) ? `${(rooms[names.indexOf(name)].areaMm2 / 1e6).toFixed(1)} m²` : 'inget rum där');

// ── Golvbladet på planens rum ─────────────────────────────────────────────
const floorSheet = await read('Furusundsgatan 14-Flooring.pdf');
const regF = registerSheet(floorSheet.plan.walls, walls);
console.log(`\nGolv: passar ${regF ? Math.round(regF.fit * 100) : 0} % (förskjutning ${regF ? `${Math.round(regF.dx)}, ${Math.round(regF.dy)}` : '—'} mm)`);
if (regF && regF.fit >= REGISTER_MIN_FIT) {
  const inSheet = rooms.map((r) => ({ points: r.points.map((p) => ({ x: p.x - regF.dx, y: p.y - regF.dy })) }));
  const floors = landFloorLayer(floorSheet.areas, floorSheet.grid, inSheet, mmPerPt, []);
  if (process.argv.includes('--floor')) floors.forEach((f, i) => console.log(`    ${names[i] ?? i}: ${f.floor ? `${f.floor.kind}/${f.floor.state}` : '—'}${f.zones.map((z) => ` + ${z.facts.kind}/${z.facts.state} ${(z.areaMm2 / 1e6).toFixed(2)} m² ${z.why.reason}`).join('')}`));
  const want = JSON.parse(fs.readFileSync(new URL('./corpus/jossi-flooring.floor.json', import.meta.url), 'utf8'));
  for (const w of want.rooms) {
    const at = { x: w.at[0] * mmPerPt, y: w.at[1] * mmPerPt };
    const i = inSheet.findIndex((r) => inside(at, r.points));
    const got = i >= 0 ? floors[i] : null;
    const here = got?.zones.find((z) => inside(at, z.points))?.facts ?? got?.floor ?? null;
    const room = i >= 0 ? (names[i] ?? `rum ${i}`) : null;
    const ok = !!here && here.kind === w.kind && (!w.state || here.state === w.state) && room === facit.floor[w.name];
    verdict('golv', w.name, ok, `i ${room ?? 'inget rum'} (vill ${facit.floor[w.name]}): ${here ? `${here.kind}/${here.state ?? '–'}` : '—'}`);
  }
} else verdict('golv', 'golvbladet', false, 'passar inte på planen');

// ── El-bladet på planens rum och väggar ───────────────────────────────────
const elSheet = await read('Furusundsgatan 14-Ceiling.pdf');
const regE = registerSheet(elSheet.plan.walls, walls);
console.log(`\nEl: passar ${regE ? Math.round(regE.fit * 100) : 0} %`);
if (regE && regE.fit >= REGISTER_MIN_FIT) {
  const xs = elSheet.plan.walls.flatMap((w) => [w.x1, w.x2]).map((v) => v / mmPerPt), ys = elSheet.plan.walls.flatMap((w) => [w.y1, w.y2]).map((v) => v / mmPerPt);
  const el = readElectrical(elSheet.raw, { x0: Math.min(...xs) - 30, y0: Math.min(...ys) - 30, x1: Math.max(...xs) + 30, y1: Math.max(...ys) + 30 });
  const toPlan = (p) => ({ x: p.x * mmPerPt + regE.dx, y: p.y * mmPerPt + regE.dy });
  const onWall = el.symbols.filter((s) => ['light_switch', 'double_outlet', 'single_outlet', 'tv_outlet'].includes(s.kind));
  const hosted = onWall.filter((s) => elHost(toPlan(s), s.facing, 80, 40, walls));
  if (process.argv.includes('--el')) for (const s of onWall.filter((x) => !hosted.includes(x))) console.log(`    utan vägg: ${s.kind} @${Math.round(s.x)},${Math.round(s.y)} pt i ${roomAt(toPlan(s)) ?? 'inget rum'}`);
  verdict('el', 'uttag och brytare på vägg', hosted.length === onWall.length, `${hosted.length} av ${onWall.length}`);
  const lamps = el.symbols.filter((s) => ['ceiling_lamp', 'downlight', 'spot_track'].includes(s.kind));
  const roomed = lamps.filter((s) => roomAt(toPlan(s)));
  verdict('el', 'lampor i ett rum', roomed.length === lamps.length, `${roomed.length} av ${lamps.length}`);
  const want = JSON.parse(fs.readFileSync(new URL('./corpus/jossi-ceiling.el.json', import.meta.url), 'utf8'));
  for (const l of want.links) {
    const room = roomAt(toPlan({ x: l.lamp[0], y: l.lamp[1] }));
    verdict('el', `lampa ${l.name}`, room === facit.lamps[l.name], `i ${room ?? 'inget rum'} (vill ${facit.lamps[l.name]})`);
  }
} else verdict('el', 'el-bladet', false, 'passar inte på planen');

// ── Väggvyerna på planens väggar ──────────────────────────────────────────
const wallLines = walls.map((w, i) => ({ id: String(i), ...w, thicknessMM: w.thicknessMm }));
// Doors and openings, where they sit (sheetWalls.ts reads the same off the planner's opening shapes).
const doorAt = planned.openings
  .filter((o) => o.kind !== 'window')
  .map((o) => {
    const w = walls[o.wallIndex];
    return { at: { x: w.x1 + (w.x2 - w.x1) * o.t, y: w.y1 + (w.y2 - w.y1) * o.t } };
  });
// Rooms with a toilet (as the importer places it): sheetWalls.ts forgives the installation box there.
const kinds = classifyFixtures(base.plan.fixtures, rooms.map(() => undefined));
const toiletRooms = new Set(base.plan.fixtures.filter((_, k) => kinds[k].kind === 'toilet').map((f) => f.room));
let withinFit = 0, viewsJudged = 0;
if (process.argv.includes("--pages")) console.log("  rum med WC:", [...toiletRooms].map((i) => names[i] ?? i).join(", "));
const pages = rooms.flatMap((r, i) => {
  if (r.kind === 'balcony') return [];
  return wallPages(r.points, wallLines, 1).filter((p) => p.wallIds.length).map((p) => {
    const L = Math.hypot(p.end.x - p.start.x, p.end.y - p.start.y);
    const ux = (p.end.x - p.start.x) / L, uy = (p.end.y - p.start.y) / L;
    const door = doorAt.some((d) => {
      const along = (d.at.x - p.start.x) * ux + (d.at.y - p.start.y) * uy;
      const across = Math.abs((d.at.x - p.start.x) * -uy + (d.at.y - p.start.y) * ux);
      return along > 0 && along < L && across <= DOOR_REACH_MM;
    });
    return { roomKey: String(i), room: names[i] ?? `rum ${i}`, lengthMm: L, direction: wallFacing(r.points[p.edgeIndex], r.points[(p.edgeIndex + 1) % r.points.length], r.points), door, slackMm: toiletRooms.has(i) ? INSTALLATION_BOX_MM : 0, start: p.start, end: p.end };
  });
});
console.log('\nVäggvyer (vyn → planens vägg)');
if (process.argv.includes('--pages')) for (const r of [...new Set(pages.map((p) => p.room))]) console.log(`  ${r.padEnd(16)} ${pages.filter((p) => p.room === r).map((p) => `${p.direction[0]}${Math.round(p.lengthMm)}${p.door ? 'D' : ''}`).join(' ')}`);
for (const sheet of [...new Set(facit.views.map((v) => v.sheet))]) {
  const s = await read(sheet);
  const views = findElevations(s.lines.segments, s.areas, s.grid, mmPerPt, s.lines.arcs);
  const wanted = facit.views.filter((v) => v.sheet === sheet);
  const found = wanted.map((w) => views.find((v) => Math.abs(v.x0 - w.at[0]) < 40 && Math.abs(v.floorY - w.at[1]) < 20));
  // The app offers every view of the sheet at once (ElevationSheetChoice → wallsForViews).
  const fits = assignViews(views.map((v) => ({ widthMm: v.widthMm, door: v.doors.length > 0 })), pages);
  wanted.forEach((w, k) => {
    const v = found[k];
    if (!v) return verdict('väggvy', w.name, false, 'vyn hittas inte på bladet');
    const fit = fits[views.indexOf(v)];
    // Right wall is the verdict; the length difference is said (the import offers the closest wall with it).
    const ok = !!fit && fit.page.room === w.room && w.wall.split('|').includes(fit.page.direction);
    viewsJudged++;
    if (ok && fit.off <= FIT_SHARE) withinFit++;
    const off = fit ? `${Math.round(fit.off * 100)} %${fit.off <= FIT_SHARE ? '' : ' > 8 %'}` : '';
    verdict('väggvy', w.name, ok, `${v.widthMm} mm → ${fit ? `${fit.page.room} ${fit.page.direction} ${Math.round(fit.spanMm)} mm (${off})` : '—'} · vill ${w.room} ${w.wall}`);
  });
}

console.log(`\nRätt vägg och inom importens 8 %: ${withinFit} av ${viewsJudged} vyer`);
console.log('\nTvillingen');
// ── Varje blad som är en plan ger grundens rum ────────────────────────────
// A sheet laid on the plan must read the same rooms, or importing it whole merges them (el-plan 19 Oct:
// a pier between two doors read as open ran Rum 1, Rum 2 and Korridor into one room).
console.log('\nBladens egna rum:');
for (const [label, sheet, reg] of [['golvbladet', floorSheet, regF], ['el-bladet', elSheet, regE]]) {
  if (!reg) {
    verdict('bladrum', label, false, 'passar inte på planen');
    continue;
  }
  const inPlan = sheet.plan.rooms.map((r) => r.points.map((p) => ({ x: p.x + reg.dx, y: p.y + reg.dy })));
  const own = Object.entries(roomPoints).map(([name, [x, y]]) => ({ name, i: inPlan.findIndex((r) => inside({ x: x * mmPerPt, y: y * mmPerPt }, r)) }));
  const merged = own.filter((a) => a.i >= 0 && own.some((b) => b !== a && b.i === a.i)).map((a) => a.name);
  const found = own.filter((a) => a.i >= 0).length;
  verdict('bladrum', label, merged.length === 0, `${found} av ${own.length} rum${merged.length ? `, ihop: ${merged.join(' + ')}` : ''}`);
}

// ── Varje revision av planen ger samma rum ────────────────────────────────
// Layout (1) carries its windows on a layer of their own; dropping that layer ran Rum 3 out onto the
// balcony (19 Oct). Every revision must give every room, balconies included, each on its own.
console.log('\nRevisionerna:');
for (const [file, points] of Object.entries(facit.revisions ?? {})) {
  const rev = await read(file);
  const own = Object.entries(points).map(([name, [x, y]]) => ({ name, i: rev.plan.rooms.findIndex((r) => inside({ x: x * mmPerPt, y: y * mmPerPt }, r.points)) }));
  const merged = own.filter((a) => a.i >= 0 && own.some((b) => b !== a && b.i === a.i)).map((a) => a.name);
  const missing = own.filter((a) => a.i < 0).map((a) => a.name);
  const label = file.replace('Furusundsgatan 14-', '');
  verdict('revision', label, !merged.length && !missing.length, `${own.length - missing.length} av ${own.length} rum${merged.length ? `, ihop: ${merged.join(' + ')}` : ''}${missing.length ? `, saknas: ${missing.join(', ')}` : ''}`);
}

// ── Mappen: hela mappen sorterad som appen gör, i den ordningen ─────────────
// The folder as "Ladda upp en ritning" reads it (editor/folderSheets.ts): every PDF of both folders, the
// views at the elevation scale, plans at every scale until the first plan, then at its scale; the base
// picked and every sheet sorted (lib/vectorPlan/sheetRole.ts). The folder in that order must give the same
// model as the sheets one by one above: the same base, floors in the same rooms, the same lamps.
console.log('\nMappen:');
if (!process.argv.includes('--no-folder')) {
  const top = path.dirname(DIR);
  const all = [...fs.readdirSync(top).filter((f) => f.endsWith('.pdf')).map((f) => path.join(top, f)), ...fs.readdirSync(DIR).filter((f) => f.endsWith('.pdf')).map((f) => path.join(DIR, f))];
  let setScale = null;
  const readings = [], reads = [];
  for (const file of all) {
    const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(file)), verbosity: 0 }).promise;
    const page = await doc.getPage(1);
    const vp = page.getViewport({ scale: 1 });
    const { lines, areas, grid } = removeHatching(extractPageLines(pdfjs.OPS, await page.getOperatorList(), vp, {}));
    const words = (await page.getTextContent()).items.map((i) => i.str ?? '').filter((s) => s.trim());
    const views = lines.segments.length >= MIN_LINES ? (sheetViewCount(lines, areas, grid)) : 0;
    let cand = null;
    if (lines.segments.length >= MIN_LINES && views < 2) {
      const written = scalesFromText(words);
      const at = (scales) => suggestScale(scales.map((s) => evaluateScale(lines, s)), written);
      cand = setScale ? at([setScale]) : null;
      if (!cand || cand.plausibleRooms < 3) cand = at(scalesToTry(written));
      if (cand && cand.plausibleRooms >= 3) setScale ??= cand.scale;
    }
    const result = cand ? mainPlanOnly(cand.result) : null;
    const box = result?.walls.length ? (() => {
      const xs = result.walls.flatMap((w) => [w.x1, w.x2]).map((v) => v / cand.mmPerUnit), ys = result.walls.flatMap((w) => [w.y1, w.y2]).map((v) => v / cand.mmPerUnit);
      return { x0: Math.min(...xs) - 30, y0: Math.min(...ys) - 30, x1: Math.max(...xs) + 30, y1: Math.max(...ys) + 30 };
    })() : null;
    reads.push({ cand: cand && result ? { ...cand, result } : null, areas, grid });
    readings.push({ name: path.basename(file).normalize('NFC'), lines: lines.segments.length, words: words.length, views, rooms: cand?.plausibleRooms ?? 0, walls: result?.walls ?? [], floorAreas: areas.length, titleMarks: titleBlockMarks(lines), elSymbols: box ? readElectrical(lines, box).symbols.length : 0 });
  }
  const b = pickBase(readings);
  const against = b === null ? [] : readings[b].walls;
  const baseRooms = b === null ? [] : reads[b].cand.result.rooms;
  const fits = readings.map((r, i) => (i === b || !r.walls.length || !against.length ? null : agreement(r.walls, against)));
  const adds = reads.map((r, i) => {
    if (i === b || !r.cand || !against.length) return null;
    const reg = registerSheet(readings[i].walls, against);
    const inSheet = reg ? baseRooms.map((room) => ({ points: room.points.map((p) => ({ x: p.x - reg.dx, y: p.y - reg.dy })) })) : [];
    const floors = reg && r.areas.length ? landFloorLayer(r.areas, r.grid, inSheet, r.cand.mmPerUnit, []) : [];
    return { floorRooms: floors.filter((f) => f.floor).length, elSymbols: readings[i].elSymbols };
  });
  const sorted = sortSheets(readings, b, fits, adds, b !== null);
  for (const s of sorted) console.log(`    ${s.goesIn ? '→' : ' '} ${s.name.replace('Furusundsgatan 14-', '').padEnd(48)} ${s.role ?? '—'} · ${s.why}${s.floorRooms ? ` · golv i ${s.floorRooms} rum` : ''}${s.elSymbols && s.goesIn ? ` · ${s.elSymbols} el` : ''}${s.views ? ` · ${s.views} vyer` : ''}`);
  const want = facit.folder;
  const roleOf = (name) => sorted.find((s) => s.name === name);
  verdict('mappen', 'grunden', roleOf(want.base)?.role === 'base', `${sorted.find((s) => s.role === 'base')?.name ?? 'ingen'} (vill ${want.base})`);
  for (const [name, why] of Object.entries(want.sheets)) {
    const got = roleOf(name);
    verdict('mappen', name.replace('Furusundsgatan 14-', '').slice(0, 26), got?.why === why, `${got?.why ?? 'saknas'} (vill ${why})`);
  }
  const goes = sorted.filter((s) => s.goesIn).map((s) => s.role);
  const inOrder = goes.every((r, i) => i === 0 ? r === 'base' : r !== 'base') && goes.indexOf('views') > goes.lastIndexOf('layer');
  verdict('mappen', 'ordningen', inOrder, goes.join(' → '));
  // The same model as the sheets one by one: the folder's base is the twin's base, and its floor and el sheets give
  // what the floor and el steps above gave (they land on that base with the same code).
  const floorSheet = sorted.find((s) => s.why === 'floor' || s.why === 'floorAndEl');
  const elSheet = sorted.find((s) => s.why === 'el' || s.why === 'floorAndEl');
  const sameBase = readings[b]?.name === facit.base;
  verdict('mappen', 'samma modell som ett och ett', sameBase && floorSheet?.name === 'Furusundsgatan 14-Flooring.pdf' && elSheet?.name === 'Furusundsgatan 14-Ceiling.pdf' && (floorSheet?.floorRooms ?? 0) >= want.floorRooms && (elSheet?.elSymbols ?? 0) >= want.elSymbols,
    `grund ${sameBase ? 'samma' : 'annan'}, golv i ${floorSheet?.floorRooms ?? 0} rum (vill ≥ ${want.floorRooms}), ${elSheet?.elSymbols ?? 0} el (vill ≥ ${want.elSymbols})`);
}

const groups = [...new Set(results.map((r) => r.group))];
for (const g of groups) {
  const rs = results.filter((r) => r.group === g);
  console.log(`  ${g.padEnd(8)} ${rs.filter((r) => r.ok).length} av ${rs.length}`);
}
const ok = results.filter((r) => r.ok).length;
console.log(`  totalt   ${ok} av ${results.length}`);
process.exit(ok === results.length ? 0 : 1);
