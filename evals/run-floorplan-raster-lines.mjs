#!/usr/bin/env node
/**
 * Raster plan → rooms WITHOUT a vision model: src/lib/rasterPlan/lines.ts pulls
 * straight line segments out of the PNG, and the vector engine
 * (src/lib/vectorPlan/rooms.ts detectPlan) turns them into rooms, unchanged.
 *
 * The scale of a raster is unknown, so shapes are compared scale-free first:
 * room count and each room's area divided by the largest facit room's area.
 * With ONE known measurement (--width-mm = outer width of the plan, or
 * --ref-width "Room=mm" = a printed room width) areas are compared in m², with
 * the same Nivå-1 checks as evals/run-floorplan-vector.mjs.
 *
 * The engine's thresholds are in mm (walls 60–400 mm, door ≤ 1300 mm, 20 mm
 * cells, rooms ≥ 0.8 m²), so it never runs at 1 mm per pixel: before a scale is
 * known it runs at a working scale that assumes the image is 15 m wide.
 * --scale1 also runs it at mmPerUnit = 1 to show that.
 *
 * Usage:
 *   node evals/run-floorplan-raster-lines.mjs <png> [--facit geom-v3.json|facit.json]
 *     [--width-mm N | --mm-per-px N | --ref-width "Vardagsrum=3600"]
 *     [--svg out.svg] [--swing] [--thr N] [--minlen N] [--scale1]
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decode } from 'fast-png';
import { extractRasterLines, padForEngine } from '../src/lib/rasterPlan/lines.ts';
import { detectPlan, polygonArea } from '../src/lib/vectorPlan/rooms.ts';
import { closeWallGaps, GAP_LAYER } from '../src/lib/rasterPlan/gaps.ts';
import { fillLevel, tagFilledWalls, WALL_LAYER } from '../src/lib/rasterPlan/fill.ts';
import { toGray } from '../src/lib/rasterPlan/lines.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FALL_A = path.join(os.homedir(), 'PA/Documents/Projekt/Renofine/Floorplan-vektor-2026-10-08');
const args = process.argv.slice(2);
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : dflt;
};
const pngPath = args[0];
if (!pngPath || pngPath.startsWith('--')) {
  console.error('usage: run-floorplan-raster-lines.mjs <png> [--facit f] [--width-mm N] [--svg out.svg]');
  process.exit(2);
}
const base = path.basename(pngPath);
const svgPath = flag('--svg', null);
const widthMm = flag('--width-mm', null) && Number(flag('--width-mm'));
const mmPerPxArg = flag('--mm-per-px', null) && Number(flag('--mm-per-px'));
const refWidth = flag('--ref-width', null);
const lineOpts = {};
if (flag('--thr', null)) lineOpts.threshold = Number(flag('--thr'));
if (flag('--minlen', null)) lineOpts.minLen = Number(flag('--minlen'));
if (args.includes('--swing')) lineOpts.swingInk = true;
if (args.includes('--no-dashes')) lineOpts.dashes = false;

// ── decode ────────────────────────────────────────────────────────────────
const png = decode(fs.readFileSync(pngPath));
const W = png.width, H = png.height;
let rgba = png.data;
if (png.depth !== 8) throw new Error(`PNG depth ${png.depth} not handled`);
if (png.channels !== 4) {
  const c = png.channels;
  rgba = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    const g = png.data[i * c];
    rgba[i * 4] = c >= 3 ? png.data[i * c] : g;
    rgba[i * 4 + 1] = c >= 3 ? png.data[i * c + 1] : g;
    rgba[i * 4 + 2] = c >= 3 ? png.data[i * c + 2] : g;
    rgba[i * 4 + 3] = c === 2 ? png.data[i * c + 1] : 255;
  }
}

const t0 = performance.now();
const lines = extractRasterLines({ width: W, height: H, data: rgba }, lineOpts);
const tLines = Math.round(performance.now() - t0);
const padded = padForEngine(lines);
const { page, offset } = padded;

// ── facit ─────────────────────────────────────────────────────────────────
// Each facit room: name, area (mm², or null), and sample points in IMAGE px
// used only to decide which detected room is that room.
let facit = [];
let facitWidthMm = null;
let knownMmPerPx = null;
const facitArg = flag('--facit', null);
const inside = (pt, poly) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (a.y > pt.y !== b.y > pt.y && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
};
if (facitArg && facitArg.endsWith('geom-v3.json') || (!facitArg && base === 'plan_grid.png')) {
  // geom-v3 is mm from the origin build.py used on plan_grid.png: display px
  // (78,190) → page points pt = disp·1.02/0.9 + (60, 40); 1:20 on A1. Inverted
  // here so the facit lands on the PNG. Only plan_grid.png has this mapping.
  const PT_MM = (25.4 / 72) * 20;
  const ox = (78 * 1.02) / 0.9 + 60, oy = (190 * 1.02) / 0.9 + 40;
  const toPx = ([x, y]) => ({ x: (x / PT_MM + ox - 60) * 0.9, y: (y / PT_MM + oy - 40) * 0.9 });
  knownMmPerPx = PT_MM / 0.9;
  const g = JSON.parse(fs.readFileSync(facitArg ?? path.join(FALL_A, 'geom-v3.json'), 'utf8'));
  facit = Object.entries(g.rooms).map(([name, pts]) => {
    const poly = pts.map(toPx);
    const xs = poly.map((p) => p.x), ys = poly.map((p) => p.y);
    const samples = [];
    for (let x = Math.min(...xs) + 3; x < Math.max(...xs); x += 6)
      for (let y = Math.min(...ys) + 3; y < Math.max(...ys); y += 6) if (inside({ x, y }, poly)) samples.push({ x, y });
    return { name, area: polygonArea(pts.map(([x, y]) => ({ x, y }))), samples, poly };
  });
} else {
  const f = JSON.parse(fs.readFileSync(facitArg ?? path.join(HERE, 'floorplan-raster-facit.json'), 'utf8'));
  const entry = f[base];
  if (entry) {
    facitWidthMm = entry.widthMm ?? null;
    facit = entry.rooms.map((r) => ({ name: r.name, area: r.m2 == null ? null : r.m2 * 1e6, samples: [{ x: r.at[0], y: r.at[1] }] }));
  }
}

// ── detect ────────────────────────────────────────────────────────────────
const WORKING_MM_PER_PX = 15000 / W;
// Raster round-off lands just outside the PDF-tuned door thresholds; loosen
// them (--strict keeps the engine's defaults). --no-gaps skips Carl's rule.
const looseOpts = args.includes('--strict') ? {} : { maxSwingRatio: 1.25, minOpeningMm: 350, touchMm: 40, doorwayLayer: GAP_LAYER };
const useGaps = !args.includes('--no-gaps');
const useFill = !args.includes('--no-fill');
const gray = toGray({ width: W, height: H, data: rgba });
const inkThr = Number(flag('--ink', fillLevel(lines.info.threshold)));
const ink = (x, y) => {
  const px = Math.round(x - offset.x), py = Math.round(y - offset.y);
  return px >= 0 && py >= 0 && px < W && py < H && gray[py * W + px] < inkThr;
};
const run = (mmPerPx) => {
  const t = performance.now();
  const tagged = useFill ? tagFilledWalls(padded.segments, ink, mmPerPx, looseOpts) : { segments: padded.segments, applied: false, filledShare: 0, hollowStrips: 0 };
  const opts = tagged.applied ? { ...looseOpts, wallLayers: [WALL_LAYER] } : looseOpts;
  const closed = useGaps ? closeWallGaps(tagged.segments, mmPerPx, { endGaps: !args.includes('--no-end-gaps') }, opts) : { segments: tagged.segments, dashes: 0 };
  const segs = closed.segments;
  const r = detectPlan(segs, padded.arcs, mmPerPx, page, { ...opts, debug: Boolean(svgPath) });
  r.gapDashes = closed.dashes;
  r.fill = tagged;
  r.segs = segs;
  r.ms = Math.round(performance.now() - t);
  r.mmPerPx = mmPerPx;
  // Rooms back in image px for matching and drawing.
  r.px = r.rooms.map((room, id) => {
    const points = room.points.map((p) => ({ x: p.x / mmPerPx - offset.x, y: p.y / mmPerPx - offset.y }));
    return { id, points, areaPx: room.areaMm2 / mmPerPx ** 2, areaMm2: room.areaMm2 };
  });
  return r;
};
const match = (r) =>
  facit.map((f) => {
    const votes = new Map();
    for (const s of f.samples) {
      const d = r.px.find((room) => inside(s, room.points));
      if (d) votes.set(d, (votes.get(d) ?? 0) + 1);
    }
    return { f, hit: [...votes.entries()].sort((p, q) => q[1] - p[1])[0]?.[0] };
  });

console.log(`\n${base} ${W}×${H} — tröskel ${lines.info.threshold}, minLen ${lines.info.minLen} px, ${lines.segments.length} segment (${lines.info.hBands} horisontella band, ${lines.info.vBands} vertikala, ${lines.info.dashes} streck${lines.info.gridDropped ? `, ${lines.info.gridDropped} rutnätslinjer bortfiltrerade` : ''}${lines.arcs.length ? `, ${lines.arcs.length} svängbläck-punkter` : ''}) på ${tLines} ms`);

if (args.includes('--scale1')) {
  const r1 = run(1);
  console.log(`mmPerUnit = 1 (pixlar som mm): ${r1.walls.length} väggremsor, ${r1.rooms.length} rum — motorns trösklar är i mm, så en vägg på 10 px blir 10 mm och paras aldrig.`);
}

const working = run(mmPerPxArg || knownMmPerPx || WORKING_MM_PER_PX);
const scaleNote = mmPerPxArg ? 'angiven' : knownMmPerPx ? 'känd ur renderingen' : 'arbetsskala, antar 15 m bred bild';
console.log(`Fyllnad: ${(working.fill.filledShare * 100).toFixed(0)} % av väggparen fyllda (bläck < ${inkThr}) → ${working.fill.applied ? `${working.fill.hollowStrips} ihåliga par räknas inte som vägg` : 'planen fyller inte sina väggar, inget filtrerat'}`);
console.log(`Skala ${working.mmPerPx.toFixed(2)} mm/px (${scaleNote}): ${working.gapDashes} tröskelstreck över väggluckor, ${working.walls.length} väggremsor, ${working.doors.length} dörrar, ${working.passages.length} passager, ${working.rooms.length} rum (${working.ms} ms)`);

// Outer extent of the plan from its wall strips (centerline ± half thickness).
const extent = (r) => {
  if (!r.walls.length) return null;
  const xs = r.walls.flatMap((w) => [Math.min(w.x1, w.x2) - (w.y1 === w.y2 ? 0 : w.thicknessMm / 2), Math.max(w.x1, w.x2) + (w.y1 === w.y2 ? 0 : w.thicknessMm / 2)]);
  const ys = r.walls.flatMap((w) => [Math.min(w.y1, w.y2) - (w.x1 === w.x2 ? 0 : w.thicknessMm / 2), Math.max(w.y1, w.y2) + (w.x1 === w.x2 ? 0 : w.thicknessMm / 2)]);
  return { w: (Math.max(...xs) - Math.min(...xs)) / r.mmPerPx, h: (Math.max(...ys) - Math.min(...ys)) / r.mmPerPx };
};
const ext = extent(working);
if (ext) console.log(`Planens yttermått ur väggremsorna: ${Math.round(ext.w)} × ${Math.round(ext.h)} px`);

// ── scale-free table ──────────────────────────────────────────────────────
const printRatios = (r) => {
  const rows = match(r);
  const withArea = rows.filter((x) => x.f.area);
  if (!rows.length) return rows;
  const big = withArea.length ? withArea.reduce((a, b) => (b.f.area > a.f.area ? b : a)) : null;
  const shared = new Map();
  rows.forEach((x) => x.hit && shared.set(x.hit.id, [...(shared.get(x.hit.id) ?? []), x.f.name]));
  console.log(`\nKvoter (rummets yta / ${big ? big.f.name : '—'}s yta), skalfritt`);
  console.log('Rum                  facit   hittat   avvikelse   px²');
  for (const x of rows) {
    const fr = big && x.f.area ? x.f.area / big.f.area : null;
    const dr = big?.hit && x.hit ? x.hit.areaPx / big.hit.areaPx : null;
    const dev = fr && dr ? `${((dr / fr - 1) * 100).toFixed(0).padStart(4)} %` : '    —';
    const note = x.hit && shared.get(x.hit.id).length > 1 ? `  (delar yta med ${shared.get(x.hit.id).filter((n) => n !== x.f.name).join(', ')})` : '';
    console.log(`${x.f.name.padEnd(18)} ${fr ? fr.toFixed(2).padStart(6) : '     —'}   ${dr ? dr.toFixed(2).padStart(6) : x.hit ? '   (ja)' : '  saknas'}   ${dev}     ${x.hit ? Math.round(x.hit.areaPx) : '—'}${note}`);
  }
  const extra = r.px.filter((d) => !shared.has(d.id));
  for (const e of extra) console.log(`(extra rum)             —   ${big?.hit ? (e.areaPx / big.hit.areaPx).toFixed(2).padStart(6) : '     ?'}               ${Math.round(e.areaPx)}`);
  return rows;
};
printRatios(working);

// ── with one known measurement ────────────────────────────────────────────
let real = null;
let how = null;
if (widthMm && ext) {
  real = run(widthMm / ext.w);
  how = `--width-mm ${widthMm} över ${Math.round(ext.w)} px`;
} else if (refWidth) {
  const [name, mm] = refWidth.split('=');
  const hit = match(working).find((x) => x.f.name === name)?.hit;
  if (hit) {
    const xs = hit.points.map((p) => p.x);
    const wPx = Math.max(...xs) - Math.min(...xs);
    real = run(Number(mm) / wPx);
    how = `${name} bredd ${mm} mm över ${Math.round(wPx)} px`;
  } else console.log(`\n--ref-width: ${name} hittades inte bland rummen`);
} else if (knownMmPerPx || mmPerPxArg) {
  real = working;
  how = 'känd skala';
}

if (real) {
  console.log(`\nMed ett mått (${how}): ${real.mmPerPx.toFixed(2)} mm/px, ${real.walls.length} väggremsor, ${real.doors.length} dörrar, ${real.passages.length} passager, ${real.rooms.length} rum`);
  const rows = real === working ? match(real) : printRatios(real);
  const m2 = (v) => (v / 1e6).toFixed(1).padStart(5);
  const scored = rows.filter((x) => x.f.area);
  console.log('Rum                  facit   hittat   kvot   ok');
  for (const x of rows) {
    const ratio = x.hit && x.f.area ? x.hit.areaMm2 / x.f.area : null;
    x.ok = ratio !== null && Math.abs(ratio - 1) <= 0.1;
    console.log(`${x.f.name.padEnd(18)} ${x.f.area ? m2(x.f.area) : '    —'}   ${x.hit ? m2(x.hit.areaMm2) : '   — '}   ${ratio ? ratio.toFixed(2) : '  — '}   ${x.f.area ? (x.ok ? '✅' : '❌') : ''}`);
  }
  const shared = new Map();
  rows.forEach((x) => x.hit && shared.set(x.hit.id, [...(shared.get(x.hit.id) ?? []), x.f.name]));
  const sig = (r) => r.points.map((p) => `${Math.round(p.x - r.points[0].x)},${Math.round(p.y - r.points[0].y)}`).join(' ');
  const dupes = real.px.filter((r, i) => real.px.some((o, j) => j < i && sig(o) === sig(r)));
  const sheet = W * H * real.mmPerPx ** 2; // the image, not the padded page
  const huge = real.px.filter((r) => r.areaMm2 > sheet * 0.6);
  const totF = scored.reduce((s, x) => s + x.f.area, 0);
  const totD = scored.reduce((s, x) => s + (x.hit && shared.get(x.hit.id).length === 1 ? x.hit.areaMm2 : 0), 0);
  const checks = [
    ['antal rum', real.rooms.length === facit.length, `${real.rooms.length} av ${facit.length}`],
    ['varje rum ±10 %', scored.every((x) => x.ok) && [...shared.values()].every((v) => v.length === 1), `${scored.filter((x) => x.ok).length} av ${scored.length} med facit-area`],
    ['totalt ±5 % (rum med facit)', totF > 0 && Math.abs(totD / totF - 1) <= 0.05, `${m2(totD)} mot ${m2(totF)} m²`],
    ['ingen schablon', dupes.length === 0, `${dupes.length} identiska`],
    ['inget rum > 60 % av arket', huge.length === 0, `${huge.length}`],
  ];
  console.log('\nNivå 1');
  for (const [name, ok, detail] of checks) console.log(`  ${ok ? '✅' : '❌'} ${name.padEnd(28)} ${detail}`);
  console.log(`\n${checks.every(([, ok]) => ok) ? 'GRIND KLARAD' : 'GRIND EJ KLARAD'}\n`);
} else console.log('\n(ingen skala: ange --width-mm eller --ref-width för m² och Nivå 1)\n');

// ── overlay ───────────────────────────────────────────────────────────────
if (svgPath) {
  const r = real ?? working;
  const s = r.mmPerPx;
  const b64 = fs.readFileSync(pngPath).toString('base64');
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${Math.max(W, H)} ${Math.max(W, H)}" width="${Math.max(W, H)}" height="${Math.max(W, H)}"><rect width="100%" height="100%" fill="white"/>`;
  svg += `<image href="data:image/png;base64,${b64}" width="${W}" height="${H}" opacity="0.3"/>`;
  const dbg = r.debug;
  const step = Math.max(1, Math.round(4 * (W / 2000)));
  const cellPx = dbg ? dbg.cellMm / s : 1;
  const gx0 = dbg ? Math.floor(offset.x / cellPx) : 0, gy0 = dbg ? Math.floor(offset.y / cellPx) : 0;
  const gStep = Math.max(1, Math.round((W / 250) / cellPx));
  if (dbg) for (let y = gy0; y < gy0 + H / cellPx; y += gStep) for (let x = gx0; x < gx0 + W / cellPx; x += gStep) if (dbg.labels[y * dbg.w + x] === 1) svg += `<circle cx="${(x * dbg.cellMm) / s - offset.x}" cy="${(y * dbg.cellMm) / s - offset.y}" r="${W / 900}" fill="#69c" fill-opacity="0.5"/>`;
  const hue = (i) => `hsl(${(i * 67) % 360} 70% 55%)`;
  r.px.forEach((room, i) => {
    svg += `<polygon points="${room.points.map((p) => `${p.x},${p.y}`).join(' ')}" fill="${hue(i)}" fill-opacity="0.35" stroke="${hue(i)}" stroke-width="${W / 600}"/>`;
    const c = { x: room.points.reduce((a, p) => a + p.x, 0) / room.points.length, y: room.points.reduce((a, p) => a + p.y, 0) / room.points.length };
    svg += `<text x="${c.x}" y="${c.y}" font-size="${W / 60}" text-anchor="middle">${i}: ${real ? (room.areaMm2 / 1e6).toFixed(1) + ' m²' : Math.round(room.areaPx / 1000) + 'k px²'}</text>`;
  });
  for (const g of lines.segments) svg += `<line x1="${g.x1}" y1="${g.y1}" x2="${g.x2}" y2="${g.y2}" stroke="#e33" stroke-width="${W / 1500}"/>`;
  for (const g of r.segs.filter((x) => x.layer === GAP_LAYER)) svg += `<line x1="${g.x1 - offset.x}" y1="${g.y1 - offset.y}" x2="${g.x2 - offset.x}" y2="${g.y2 - offset.y}" stroke="#d0d" stroke-width="${W / 400}"/>`;
  for (const a of lines.arcs) svg += `<circle cx="${a.x1}" cy="${a.y1}" r="${W / 1000}" fill="#e90"/>`;
  for (const w of r.walls) svg += `<line x1="${w.x1 / s - offset.x}" y1="${w.y1 / s - offset.y}" x2="${w.x2 / s - offset.x}" y2="${w.y2 / s - offset.y}" stroke="black" stroke-width="${w.thicknessMm / s}" stroke-opacity="0.35"/>`;
  for (const d of r.doors) svg += `<line x1="${d.x1 / s - offset.x}" y1="${d.y1 / s - offset.y}" x2="${d.x2 / s - offset.x}" y2="${d.y2 / s - offset.y}" stroke="blue" stroke-width="${W / 300}"/>`;
  for (const d of r.passages) svg += `<line x1="${d.x1 / s - offset.x}" y1="${d.y1 / s - offset.y}" x2="${d.x2 / s - offset.x}" y2="${d.y2 / s - offset.y}" stroke="#0a0" stroke-width="${W / 300}"/>`;
  for (const f of facit) {
    if (f.poly) svg += `<polygon points="${f.poly.map((p) => `${p.x},${p.y}`).join(' ')}" fill="none" stroke="red" stroke-width="${W / 700}" stroke-dasharray="${W / 100} ${W / 200}"/>`;
    else svg += `<circle cx="${f.samples[0].x}" cy="${f.samples[0].y}" r="${W / 150}" fill="none" stroke="red" stroke-width="${W / 500}"/>`;
  }
  fs.writeFileSync(svgPath, svg + '</svg>');
  console.log(`SVG: ${svgPath}`);
}
