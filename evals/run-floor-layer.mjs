#!/usr/bin/env node
/**
 * Golvlagret: läser ett golvblad med appens kod (segments → hatch → rum →
 * floorLayer) och dömer varje rums golv och zoner mot ett handavläst facit
 * (evals/corpus/<blad>.floor.json, punkter i sidans pt, läst ur PDF:en).
 *
 * Usage:
 *   node evals/run-floor-layer.mjs <pdf> [--scale 20] [--facit f.json] [--png out.png]
 * Exit 0 = alla facit-rum rätt, 1 = inte.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { extractPageLines } from '../src/lib/vectorPlan/segments.ts';
import { removeHatching } from '../src/lib/vectorPlan/hatch.ts';
import { detectPlan } from '../src/lib/vectorPlan/rooms.ts';
import { landFloorLayer } from '../src/lib/vectorPlan/floorLayer.ts';
import { joinRuns } from '../src/lib/vectorPlan/labels.ts';

const args = process.argv.slice(2);
const flag = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const pdfPath = args[0];
const scale = Number(flag('--scale', '20'));
const facitPath = flag('--facit', null);
const pngPath = flag('--png', null);
const mmPerPt = (25.4 / 72) * scale;

const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(pdfPath)), verbosity: 0 }).promise;
const layerNames = {};
for (const [id, g] of await doc.getOptionalContentConfig()) layerNames[id] = g.name;
const page = await doc.getPage(1);
const vp = page.getViewport({ scale: 1 });
const t0 = performance.now();
const drawn = extractPageLines(pdfjs.OPS, await page.getOperatorList(), vp, layerNames);
const { lines, areas, grid } = removeHatching(drawn);
const plan = detectPlan(lines.segments, lines.arcs, mmPerPt, vp);
const content = await page.getTextContent();
const labels = joinRuns(content.items.filter((it) => 'str' in it).map((it) => {
  const m = pdfjs.Util.transform(vp.transform, it.transform);
  return { str: it.str, x: m[4], y: m[5], width: it.width, height: it.height };
}));
const floors = landFloorLayer(areas, grid, plan.rooms, mmPerPt, labels);
const ms = Math.round(performance.now() - t0);

if (args.includes('--areas')) for (const a of areas) {
  const xs = a.ring ? a.ring.map((p) => p.x) : a.cells.map((c) => (c % grid.cols) * grid.cell);
  const ys = a.ring ? a.ring.map((p) => p.y) : a.cells.map((c) => Math.floor(c / grid.cols) * grid.cell);
  console.log(`  yta ${a.kind.padEnd(11)} ${Math.round(Math.min(...xs))},${Math.round(Math.min(...ys))}–${Math.round(Math.max(...xs))},${Math.round(Math.max(...ys))}  ${(a.area * mmPerPt * mmPerPt / 1e6).toFixed(2)} m²${a.holes ? ` hål ${a.holes.length}` : ''}`);
}
const pt = (p) => ({ x: p.x / mmPerPt, y: p.y / mmPerPt });
const centroid = (pts) => ({ x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length });
const inside = (p, poly) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
};
const fmt = (f) => (f ? `${f.kind}/${f.material ?? '–'}/${f.state ?? '–'}` : '—');

console.log(`${path.basename(pdfPath)} 1:${scale} — ${areas.length} mönsterytor (${[...new Set(areas.map((a) => a.kind))].join(', ')}), ${plan.rooms.length} rum, ${ms} ms`);
plan.rooms.forEach((r, i) => {
  const c = pt(centroid(r.points));
  const f = floors[i];
  console.log(`  rum ${i} @${Math.round(c.x)},${Math.round(c.y)} ${(r.areaMm2 / 1e6).toFixed(1)} m²  golv ${fmt(f.floor)}${f.zones.map((z) => `  + zon ${fmt(z.facts)} ${(z.areaMm2 / 1e6).toFixed(1)} m² b${Math.round(z.widthMm)} ${z.why.reason}${z.why.place ? ` "${z.why.place}"` : ""}`).join('')}`);
});

let pass = true;
if (facitPath) {
  const facit = JSON.parse(fs.readFileSync(facitPath, 'utf8'));
  let ok = 0, total = 0;
  console.log('\nFacit');
  for (const want of facit.rooms) {
    const at = { x: want.at[0] * mmPerPt, y: want.at[1] * mmPerPt };
    const i = plan.rooms.findIndex((r) => inside(at, r.points));
    const got = i >= 0 ? floors[i] : null;
    // The point names the floor where it stands: the room's own floor or a zone there.
    const zoneHere = got?.zones.find((z) => inside(at, z.points));
    const here = zoneHere?.facts ?? got?.floor ?? null;
    const good = !!here && here.kind === want.kind && (!want.state || here.state === want.state);
    total++;
    if (good) ok++;
    console.log(`  ${good ? '✅' : '❌'} ${want.name.padEnd(22)} vill ${want.kind}/${want.state ?? '*'}  fick ${i < 0 ? 'inget rum' : fmt(here)}`);
  }
  pass = ok === total;
  console.log(`  ${ok} av ${total}`);
}

if (pngPath) {
  const tmp = fs.mkdtempSync('/tmp/floorlayer-');
  const dpi = 40, s = dpi / 72;
  execFileSync('pdftoppm', ['-r', String(dpi), '-png', '-singlefile', pdfPath, path.join(tmp, 'p')]);
  const bg = fs.readFileSync(path.join(tmp, 'p.png')).toString('base64');
  const color = { dots: '#c0392b', herringbone: '#d4a017', tiles: '#2e86c1', stone: '#7d3c98', solid: '#27ae60' };
  const poly = (pts, fill, op, extra = '') => `<polygon points="${pts.map((p) => { const q = pt(p); return `${q.x * s},${q.y * s}`; }).join(' ')}" fill="${fill}" fill-opacity="${op}" ${extra}/>`;
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${vp.width * s}" height="${vp.height * s}"><image href="data:image/png;base64,${bg}" width="${vp.width * s}" height="${vp.height * s}" opacity="0.5"/>`;
  plan.rooms.forEach((r, i) => {
    const f = floors[i];
    svg += poly(r.points, f.floor ? color[f.floor.kind] : '#999', 0.35, 'stroke="#000" stroke-width="1"');
    for (const z of f.zones) svg += poly(z.points, color[z.facts.kind], 0.6, `stroke="${color[z.facts.kind]}" stroke-width="2" stroke-dasharray="4 2"`);
    const c = pt(centroid(r.points));
    svg += `<text x="${c.x * s}" y="${c.y * s}" font-size="11" text-anchor="middle">${i}</text>`;
  });
  svg += '</svg>';
  fs.writeFileSync(path.join(tmp, 'o.svg'), svg);
  const { chromium } = await import('playwright');
  const browser = await chromium.launch();
  const p = await browser.newPage({ viewport: { width: Math.ceil(vp.width * s), height: Math.ceil(vp.height * s) } });
  await p.goto('file://' + path.join(tmp, 'o.svg'));
  await p.screenshot({ path: pngPath });
  await browser.close();
  console.log(`\nÖverlägg: ${pngPath}`);
}
process.exit(pass ? 0 : 1);
