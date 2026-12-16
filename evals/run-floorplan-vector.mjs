#!/usr/bin/env node
/**
 * Nivå 1-evalet för vektor-PDF-importen (docs/floorplan-import-byggplan-2026-10.md).
 *
 * Läser en arkitekt-PDF med samma kod som appen (src/lib/vectorPlan), och
 * dömer resultatet mot facit (geom-v4.json, handavläst 2026-10-08/09, Carls beslut i testfall/facit.md):
 *   - rätt antal rum
 *   - varje rum ±10 % area, totalt ±5 %
 *   - inga två rum med identisk geometri (schablon)
 *   - inget rum större än 60 % av arket
 * och skriver ut tabellen "Inredning": de fasta inredningarna (garderober,
 * badkar, kök) som importen lägger som objekt, per facit-rum, med mål för
 * Fall A. Inredningen påverkar inte exit-koden — den är nivå 1:s grind.
 *
 * Usage:
 *   node evals/run-floorplan-vector.mjs [pdf] [--scale 20] [--facit geom.json] [--svg out.svg]
 * Exit 0 = grinden klarad, 1 = inte.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { extractPageLines } from '../src/lib/vectorPlan/segments.ts';
import { removeHatching } from '../src/lib/vectorPlan/hatch.ts';
import { detectPlan, polygonArea } from '../src/lib/vectorPlan/rooms.ts';
import { joinRuns, nameRooms } from '../src/lib/vectorPlan/labels.ts';
import { classifyFixtures } from '../src/lib/vectorPlan/fixtures.ts';
import { toPlanWalls, unjoinedEnds } from '../src/lib/vectorPlan/planWalls.ts';
import { hostWall } from '../src/lib/vectorPlan/fixtureWall.ts';
import { hostFixtures } from '../src/lib/vectorPlan/fixtureRules.ts';
import { wallPages } from '../src/components/floormap/elevation/edgeRuns.ts';
import { doorsAsDrawn } from './lib/doorCheck.mjs';

const FALL_A = path.join(os.homedir(), 'PA/Documents/Projekt/Renofine/Floorplan-vektor-2026-10-08');
const args = process.argv.slice(2);
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : dflt;
};
const pdfPath = args[0] && !args[0].startsWith('--') ? args[0] : path.join(FALL_A, 'testfall/A-layout-revA.pdf');
const scale = Number(flag('--scale', '20'));
const facitPath = flag('--facit', path.join(FALL_A, 'geom-v4.json'));
const svgPath = flag('--svg', null);
// --raw: color the pockets as found, before furniture merging, labeled "id→root area".
const raw = args.includes('--raw');

const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(pdfPath)), verbosity: 0 }).promise;
const layerNames = {};
const oc = await doc.getOptionalContentConfig();
for (const [id, group] of oc) layerNames[id] = group.name;
const page = await doc.getPage(1);
const vp = page.getViewport({ scale: 1 });
const lines = removeHatching(extractPageLines(pdfjs.OPS, await page.getOperatorList(), vp, layerNames)).lines;
const mmPerPt = (25.4 / 72) * scale;
const t0 = performance.now();
const result = detectPlan(lines.segments, lines.arcs, mmPerPt, vp, { debug: Boolean(svgPath) });
const ms = Math.round(performance.now() - t0);

const facitRooms = Object.entries(JSON.parse(fs.readFileSync(facitPath, 'utf8')).rooms).map(([name, pts]) => ({
  name,
  points: pts.map(([x, y]) => ({ x, y })),
}));
facitRooms.forEach((r) => (r.area = polygonArea(r.points)));

// Facit and detection use different origins: align the two plans' bounding boxes.
const bbox = (rooms) => {
  const xs = rooms.flatMap((r) => r.points.map((p) => p.x));
  const ys = rooms.flatMap((r) => r.points.map((p) => p.y));
  return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
};
const centroid = (pts) => ({ x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length });
const inside = (pt, poly) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (a.y > pt.y !== b.y > pt.y && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
};

const detected = result.rooms.map((r, i) => ({ id: i, points: r.points, area: r.areaMm2, kind: r.kind }));
// geom.json is in mm from the origin build.py snapped to: display px (78,190)
// on plan_grid.png → page points, snapped to the nearest axis line. Redo that
// snap here so facit lands on the page exactly where it was read.
const snapOrigin = () => {
  const [px, py] = [(78 * 1.02) / 0.9 + 60, (190 * 1.02) / 0.9 + 40];
  const tol = 14;
  const segs = lines.segments;
  const V = segs.filter((s) => Math.abs(s.x1 - s.x2) < 0.3 && Math.abs(s.y1 - s.y2) > 8);
  const H = segs.filter((s) => Math.abs(s.y1 - s.y2) < 0.3 && Math.abs(s.x1 - s.x2) > 8);
  const cx = V.filter((v) => Math.abs(v.x1 - px) < tol && Math.min(v.y1, v.y2) - tol <= py && py <= Math.max(v.y1, v.y2) + tol);
  const cy = H.filter((h) => Math.abs(h.y1 - py) < tol && Math.min(h.x1, h.x2) - tol <= px && px <= Math.max(h.x1, h.x2) + tol);
  const sx = cx.length ? cx.reduce((a, b) => (Math.abs(b.x1 - px) < Math.abs(a.x1 - px) ? b : a)).x1 : px;
  const sy = cy.length ? cy.reduce((a, b) => (Math.abs(b.y1 - py) < Math.abs(a.y1 - py) ? b : a)).y1 : py;
  return { x: sx * mmPerPt, y: sy * mmPerPt };
};
const origin = snapOrigin();
const dx = -origin.x, dy = -origin.y;
detected.forEach((r) => (r.aligned = r.points.map((p) => ({ x: p.x + dx, y: p.y + dy }))));

// A facit room matches the detected room containing its interior point.
// The detected room covering most of the facit room's floor is its match.
const rows = facitRooms.map((f) => {
  const b = bbox([f]);
  const votes = new Map();
  for (let x = b.x + 100; x < b.x + b.w; x += 200) {
    for (let y = b.y + 100; y < b.y + b.h; y += 200) {
      if (!inside({ x, y }, f.points)) continue;
      const d = detected.find((r) => inside({ x, y }, r.aligned));
      if (d) votes.set(d, (votes.get(d) ?? 0) + 1);
    }
  }
  const hit = [...votes.entries()].sort((p, q) => q[1] - p[1])[0]?.[0];
  const ratio = hit ? hit.area / f.area : 0;
  return { name: f.name, facit: f.area, hit, ratio, ok: hit && Math.abs(ratio - 1) <= 0.1 };
});

const shared = new Map();
rows.forEach((r) => r.hit && shared.set(r.hit.id, [...(shared.get(r.hit.id) ?? []), r.name]));
const sig = (r) => r.points.map((p) => `${Math.round(p.x - r.points[0].x)},${Math.round(p.y - r.points[0].y)}`).join(' ');
const dupes = detected.filter((r, i) => detected.some((o, j) => j < i && sig(o) === sig(r)));
const sheet = vp.width * vp.height * mmPerPt * mmPerPt;
const huge = detected.filter((r) => r.area > sheet * 0.6);
// Every polygon edge ≥ 300 mm is a wall in the elevation view. A room with 174
// corners or 20 mm edges is a staircase traced off the grid, not a room; real
// returns (window reveals, pillars) are 80 mm and up.
const edgeLens = (pts) => pts.map((p, i) => Math.hypot(pts[(i + 1) % pts.length].x - p.x, pts[(i + 1) % pts.length].y - p.y));
const maxCorners = Math.max(...detected.map((r) => r.points.length));
const shortestEdge = Math.min(...detected.flatMap((r) => edgeLens(r.points)));
const totalFacit = facitRooms.reduce((s, r) => s + r.area, 0);
const indoor = detected.filter((r) => r.kind !== 'balcony');
const totalDetected = indoor.reduce((s, r) => s + r.area, 0);

if (flag('--dump', null)) fs.writeFileSync(flag('--dump', null), JSON.stringify({ mmPerPt, origin, facit: facitRooms.map((f) => ({ name: f.name, points: f.points })), detected: detected.map((d) => ({ area: d.area, points: d.aligned })) }));
const m2 = (v) => (v / 1e6).toFixed(1).padStart(5);
console.log(`\n${path.basename(pdfPath)} @ 1:${scale} — ${lines.segments.length} linjer, ${result.walls.length} väggremsor, ${result.doors.length} dörrkanter, ${detected.length} rum (${ms} ms)\n`);
console.log('Rum          facit   hittat   kvot   ok');
for (const r of rows) {
  const note = r.hit && shared.get(r.hit.id).length > 1 ? `  (delar yta med ${shared.get(r.hit.id).filter((n) => n !== r.name).join(', ')})` : '';
  console.log(`${r.name.padEnd(11)} ${m2(r.facit)}   ${r.hit ? m2(r.hit.area) : '   — '}   ${r.hit ? r.ratio.toFixed(2) : '  — '}   ${r.ok ? '✅' : '❌'}${note}`);
}
const extra = detected.filter((d) => !shared.has(d.id));
for (const e of extra) console.log(`${e.kind === 'balcony' ? '(balkong)  ' : '(extra)    '} ${'     '}   ${m2(e.area)}`);

if (process.argv.includes("--corners")) for (const r of detected) { const e = edgeLens(r.points); console.log(`rum ${r.id} ${(r.area/1e6).toFixed(1)} m²: ${r.points.length} hörn, väggar ≥300: ${e.filter((l)=>l>=300).length}, korta: ${e.map((l,i)=>[l,i]).filter(([l])=>l<150).map(([l,i])=>`${Math.round(l)}@(${Math.round(r.points[i].x)},${Math.round(r.points[i].y)})`).join(" ")}`); }
const checks = [
  ['antal rum', indoor.length === facitRooms.length, `${indoor.length} av ${facitRooms.length}${indoor.length < detected.length ? ` (+${detected.length - indoor.length} balkong)` : ''}`],
  ['varje rum ±10 %', rows.every((r) => r.ok) && [...shared.values()].every((v) => v.length === 1), `${rows.filter((r) => r.ok).length} av ${rows.length}`],
  ['totalt ±5 %', Math.abs(totalDetected / totalFacit - 1) <= 0.05, `${m2(totalDetected)} mot ${m2(totalFacit)} m²`],
  ['ingen schablon', dupes.length === 0, `${dupes.length} identiska`],
  ['inget rum > 60 % av arket', huge.length === 0, `${huge.length}`],
  ['väggvy: ingen trappa (≤ 60 hörn)', maxCorners <= 60, `max ${maxCorners}`],
  ['väggvy: ingen kant < 50 mm', shortestEdge >= 50, `kortast ${Math.round(shortestEdge)} mm`],
];
console.log('\nNivå 1');
for (const [name, ok, detail] of checks) console.log(`  ${ok ? '✅' : '❌'} ${name.padEnd(26)} ${detail}`);
const pass = checks.every(([, ok]) => ok);
console.log(`\n${pass ? 'GRIND KLARAD' : 'GRIND EJ KLARAD'}\n`);

// ── Väggar som planeraren får ──────────────────────────────────────────────
// Ends that meet no other wall render as open square corners in the editor.
const plan = toPlanWalls(result.walls, result.doors, result.passages, result.rooms.map((r) => r.points), result.fixtures, result.bodies, undefined, result.rooms.filter((r) => r.kind === 'balcony').map((r) => r.points));
const loose = unjoinedEnds(plan.walls);
const kinds = plan.openings.reduce((m, o) => ((m[o.kind] = (m[o.kind] ?? 0) + 1), m), {});
console.log(`Väggar för planeraren: ${plan.walls.length} väggar, ${plan.walls.length * 2} ändar, ${loose.length} osvetsade · öppningar ${JSON.stringify(kinds)}`);
const asDrawn = doorsAsDrawn(plan, result.doors);
console.log(`Dörrar som slår åt ritningens håll: ${asDrawn.ok} av ${asDrawn.of}`);
// Hosted fixtures show in the wall view; a free-standing one does not.
const hosted = result.fixtures.filter((f) => hostWall(f, plan.walls)).length;
console.log(`Inredning mot vägg (syns i väggvyn): ${hosted} av ${result.fixtures.length}`);
// The wall view's pages, built by the same function the view uses (mm, 1 unit = 1 mm).
// A page is a wall run: a notch around an appliance or a pillar must not split it.
const planWallLines = plan.walls.map((w, i) => ({ id: String(i), ...w }));
console.log('Väggvyns sidor per rum (längd i m, * = ingen vägg bakom)');
for (const r of detected) {
  const pages = wallPages(r.points, planWallLines, 1);
  const label = rows.find((x) => x.hit?.id === r.id)?.name ?? `rum ${r.id}`;
  console.log(`  ${label.padEnd(16)} ${String(pages.length).padStart(2)} sidor: ${pages.map((p) => (Math.hypot(p.end.x - p.start.x, p.end.y - p.start.y) / 1000).toFixed(1) + (p.wallIds.length ? '' : '*')).join(' ')}`);
}
if (args.includes('--ends')) for (const p of loose) console.log(`  osvetsad ${Math.round(p.x + dx)},${Math.round(p.y + dy)}`);
console.log('');

if (svgPath) {
  const W = vp.width * mmPerPt, H = vp.height * mmPerPt;
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="2400" height="${Math.round((2400 * H) / W)}"><rect width="100%" height="100%" fill="white"/>`;
  for (const s of lines.segments) svg += `<line x1="${s.x1 * mmPerPt}" y1="${s.y1 * mmPerPt}" x2="${s.x2 * mmPerPt}" y2="${s.y2 * mmPerPt}" stroke="#ccc" stroke-width="15"/>`;
  // Outside (label 1) as faint dots: a room that leaks shows up as dotted.
  const dbg = result.debug;
  for (let y = 0; y < dbg.h; y += 4) for (let x = 0; x < dbg.w; x += 4) if (dbg.labels[y * dbg.w + x] === 1) svg += `<circle cx="${x * dbg.cellMm}" cy="${y * dbg.cellMm}" r="25" fill="#69c"/>`;
  const hue = (i) => `hsl(${(i * 67) % 360} 70% 55%)`;
  if (raw) {
    const acc = new Map();
    for (let y = 0; y < dbg.h; y += 2) for (let x = 0; x < dbg.w; x += 2) {
      const l = dbg.rawLabels[y * dbg.w + x];
      if (l < 2) continue;
      svg += `<rect x="${x * dbg.cellMm}" y="${y * dbg.cellMm}" width="${dbg.cellMm * 2}" height="${dbg.cellMm * 2}" fill="${hue(l)}" fill-opacity="0.5"/>`;
      const a = acc.get(l) ?? { x: 0, y: 0, n: 0 };
      a.x += x; a.y += y; a.n++;
      acc.set(l, a);
    }
    for (const [l, a] of acc) {
      const m2 = (a.n * 4 * dbg.cellMm * dbg.cellMm) / 1e6;
      if (m2 < 0.05) continue;
      const tag = `${l}→${dbg.root[l]}${dbg.reachable.includes(dbg.root[l]) ? '' : '×'} ${m2.toFixed(2)}`;
      svg += `<text x="${(a.x / a.n) * dbg.cellMm}" y="${(a.y / a.n) * dbg.cellMm}" font-size="110" text-anchor="middle">${tag}</text>`;
    }
  }
  if (!raw) detected.forEach((r, i) => {
    svg += `<polygon points="${r.points.map((p) => `${p.x},${p.y}`).join(' ')}" fill="${hue(i)}" fill-opacity="0.35" stroke="${hue(i)}" stroke-width="30"/>`;
    const c = centroid(r.points);
    svg += `<text x="${c.x}" y="${c.y}" font-size="260" text-anchor="middle">${i}: ${(r.area / 1e6).toFixed(1)}</text>`;
  });
  for (const f of facitRooms) svg += `<polygon points="${f.points.map((p) => `${p.x - dx},${p.y - dy}`).join(' ')}" fill="none" stroke="red" stroke-width="25" stroke-dasharray="120 60"/>`;
  for (const d of result.doors) svg += `<line x1="${d.x1}" y1="${d.y1}" x2="${d.x2}" y2="${d.y2}" stroke="blue" stroke-width="60"/>`;
  for (const w of result.walls) svg += `<line x1="${w.x1}" y1="${w.y1}" x2="${w.x2}" y2="${w.y2}" stroke="black" stroke-width="${w.thicknessMm}" stroke-opacity="0.5"/>`;
  fs.writeFileSync(svgPath, svg + '</svg>');
}
// ── Inredning ──────────────────────────────────────────────────────────────
// Rooms are named the way the app names them: from the drawing's own text.
// An unnamed room stays unnamed (undefined), exactly like the importer.
const content = await page.getTextContent();
const runs = content.items.filter((it) => 'str' in it).map((it) => {
  const m = pdfjs.Util.transform(vp.transform, it.transform);
  return { str: it.str, x: m[4], y: m[5], width: it.width, height: it.height };
});
const labels = joinRuns(runs);
const UNNAMED = '\u0000';
const appNames = nameRooms(result.rooms, labels, mmPerPt, (n) => `${UNNAMED}${n}`).map((n) => (n.startsWith(UNNAMED) ? undefined : n));
const texts = labels.map((l) => ({ text: l.text, x: l.x * mmPerPt, y: l.y * mmPerPt }));
const classes = classifyFixtures(result.fixtures, appNames, texts);
// --backs: where the placement rules (fixtureRules.ts) give another wall than the box alone does, for the eye.
if (args.includes('--backs')) {
  const now = hostFixtures(result.fixtures, classes.map((c) => c.kind), plan.walls, plan.openings);
  const side = (h) => {
    if (!h) return 'fri';
    const w = plan.walls[h.wallIndex], L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1), s = Math.sign(h.perpendicularOffset + h.depth / 2);
    const nx = (-(w.y2 - w.y1) / L) * s, ny = ((w.x2 - w.x1) / L) * s;
    return Math.abs(nx) > Math.abs(ny) ? (nx > 0 ? 'W' : 'E') : ny > 0 ? 'N' : 'S';
  };
  result.fixtures.forEach((f, i) => console.log(`BACK|${classes[i].kind}|${appNames[f.room] ?? '?'}|${Math.round(f.x / mmPerPt)},${Math.round(f.y / mmPerPt)} pt|${Math.round(f.w)}×${Math.round(f.h)}|${side(hostWall(f, plan.walls, plan.openings))}|${side(now[i])}`));
}
const furn = result.fixtures.map((f, i) => {
  const c = { x: f.x + dx, y: f.y + dy };
  const facitRoom = facitRooms.find((r) => inside(c, r.points));
  return { ...f, kind: classes[i].kind, label: classes[i].label, facit: facitRoom?.name };
});
console.log('Inredning (per facit-rum, mitten avgör)');
for (const f of [...facitRooms.map((r) => r.name), undefined]) {
  const here = furn.filter((x) => x.facit === f);
  if (!here.length && f === undefined) continue;
  const list = here.map((x) => `${x.label} ${Math.round(Math.max(x.w, x.h))}×${Math.round(Math.min(x.w, x.h))}`).join(', ');
  console.log(`  ${(f ?? '(utanför facit)').padEnd(15)} ${String(here.length).padStart(2)}  ${list || '—'}`);
}
const count = (room, kinds) => furn.filter((x) => x.facit === room && kinds.includes(x.kind)).length;
const targets = [
  ['Korridor: ≥ 4 garderober', count('Korridor', ['wardrobe']) >= 4, `${count('Korridor', ['wardrobe'])}`],
  ['Badrum: badkar', count('Badrum', ['bathtub']) >= 1, `${count('Badrum', ['bathtub'])}`],
  ['Badrum: tvättställ', count('Badrum', ['basin']) >= 1, `${count('Badrum', ['basin'])}`],
  ['WC: WC-stol', count('WC', ['toilet']) >= 1, `${count('WC', ['toilet'])}`],
  ['WC: tvättställ', count('WC', ['basin']) >= 1, `${count('WC', ['basin'])}`],
  ['Kök: ≥ 3 vitvaror/köksinredning', count('Kök/vardagsrum', ['appliance', 'kitchen_unit', 'kitchen_sink']) >= 3, `${count('Kök/vardagsrum', ['appliance', 'kitchen_unit', 'kitchen_sink'])}`],
  ...['Rum 1', 'Rum 2', 'Rum 3'].map((r) => [`${r}: inga objekt`, furn.filter((x) => x.facit === r).length === 0, `${furn.filter((x) => x.facit === r).length}`]),
];
if (facitRooms.some((r) => r.name === 'Korridor')) {
  console.log('\nInredning, mål Fall A');
  for (const [name, ok, detail] of targets) console.log(`  ${ok ? '✅' : '❌'} ${name.padEnd(34)} ${detail}`);
  console.log(`  ${targets.filter(([, ok]) => ok).length} av ${targets.length} träffar\n`);
}

process.exit(pass ? 0 : 1);
