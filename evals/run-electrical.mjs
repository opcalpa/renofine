#!/usr/bin/env node
/**
 * El-bladet: läser lampor, downlights, uttag och brytare ur ett RCP/el-blad med
 * appens kod (segments → symbols) och dömer antalen per sort (och kopplingar
 * brytare→lampa) mot ett handräknat facit (evals/corpus/<blad>.el.json).
 *
 * Usage: node evals/run-electrical.mjs <pdf> [--facit f.json] [--png out.png]
 * Exit 0 = alla antal inom facit, 1 = inte.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { extractPageLines } from '../src/lib/vectorPlan/segments.ts';
import { readElectrical } from '../src/lib/vectorPlan/symbols.ts';
import { removeHatching } from '../src/lib/vectorPlan/hatch.ts';
import { detectPlan } from '../src/lib/vectorPlan/rooms.ts';

const args = process.argv.slice(2);
const flag = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const pdfPath = args[0];
const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(pdfPath)), verbosity: 0 }).promise;
const page = await doc.getPage(1);
const vp = page.getViewport({ scale: 1 });
const t0 = performance.now();
const lines = extractPageLines(pdfjs.OPS, await page.getOperatorList(), vp, {});
// The plan's extent, from its walls at the sheet's scale (title block and legend lie outside).
const mmPerPt = (25.4 / 72) * Number(flag('--scale', '20'));
const walls = detectPlan(removeHatching(lines).lines.segments, lines.arcs, mmPerPt, vp).walls;
const xs = walls.flatMap((w) => [w.x1, w.x2]).map((v) => v / mmPerPt), ys = walls.flatMap((w) => [w.y1, w.y2]).map((v) => v / mmPerPt);
const bounds = walls.length ? { x0: Math.min(...xs) - 30, y0: Math.min(...ys) - 30, x1: Math.max(...xs) + 30, y1: Math.max(...ys) + 30 } : undefined;
const { symbols, links } = readElectrical(lines, bounds);
const ms = Math.round(performance.now() - t0);
const count = {};
for (const s of symbols) count[s.kind] = (count[s.kind] ?? 0) + 1;
console.log(`${path.basename(pdfPath)} — ${symbols.length} symboler på ${ms} ms:`, JSON.stringify(count), `kopplingar ${links.length} (${links.reduce((n, l) => n + l.lamps.length, 0)} lampor)`);

let pass = true;
const facitPath = flag('--facit', null);
if (facitPath) {
  const facit = JSON.parse(fs.readFileSync(facitPath, 'utf8'));
  for (const [kind, want] of Object.entries(facit.counts)) {
    const got = count[kind] ?? 0;
    const ok = got === want;
    pass &&= ok;
    console.log(`  ${ok ? '✅' : '❌'} ${kind.padEnd(14)} vill ${want}  fick ${got}`);
  }
  let found = 0;
  for (const want of facit.links ?? []) {
    const reach = want.reach ?? 12;
    const ok = links.some((l) => {
      const sw = symbols[l.switchAt];
      if (Math.hypot(sw.x - want.switch[0], sw.y - want.switch[1]) > reach) return false;
      return l.lamps.some((i) => {
        const s = symbols[i];
        if (s.kind !== 'spot_track') return Math.hypot(s.x - want.lamp[0], s.y - want.lamp[1]) <= 12;
        return Math.abs(s.y - want.lamp[1]) <= 12 && Math.abs(s.x - want.lamp[0]) <= (s.length ?? 0) / 2 + 12;
      });
    });
    if (ok) found++;
    console.log(`  ${ok ? '✅' : '❌'} koppling ${want.name}`);
  }
  if (facit.links) {
    console.log(`  kopplingar ${found} av ${facit.links.length}`);
    pass &&= found === facit.links.length;
  }
}

const pngPath = flag('--png', null);
if (pngPath) {
  const tmp = fs.mkdtempSync('/tmp/el-');
  const dpi = Number(flag('--dpi', '40')), s = dpi / 72;
  const crop = flag('--crop', null)?.split(',').map(Number);
  execFileSync('pdftoppm', ['-r', String(dpi), '-png', '-singlefile', pdfPath, path.join(tmp, 'p')]);
  const bg = fs.readFileSync(path.join(tmp, 'p.png')).toString('base64');
  const color = { ceiling_lamp: '#d4a017', downlight: '#e67e22', single_outlet: '#2e86c1', double_outlet: '#1b4f72', light_switch: '#c0392b', spot_track: '#16a085' };
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${vp.width * s}" height="${vp.height * s}"><image href="data:image/png;base64,${bg}" width="${vp.width * s}" height="${vp.height * s}" opacity="0.6"/>`;
  for (const l of links) for (const i of l.lamps) {
    const a = symbols[l.switchAt], b = symbols[i];
    svg += `<line x1="${a.x * s}" y1="${a.y * s}" x2="${b.x * s}" y2="${b.y * s}" stroke="#8e44ad" stroke-width="${Math.max(1, s)}"/>`;
  }
  for (const sym of symbols) svg += `<circle cx="${sym.x * s}" cy="${sym.y * s}" r="${7 * s}" fill="none" stroke="${color[sym.kind]}" stroke-width="${Math.max(1.5, s * 1.5)}"/><text x="${(sym.x + 9) * s}" y="${(sym.y - 6) * s}" font-size="${9 * s}" fill="${color[sym.kind]}">${sym.kind.replace('_outlet', '').replace('ceiling_', '').replace('light_', '')}</text>`;
  svg += '</svg>';
  fs.writeFileSync(path.join(tmp, 'o.svg'), svg);
  const { chromium } = await import('playwright');
  const browser = await chromium.launch();
  const p = await browser.newPage({ viewport: { width: Math.ceil(vp.width * s), height: Math.ceil(vp.height * s) } });
  await p.goto('file://' + path.join(tmp, 'o.svg'));
  await p.screenshot({ path: pngPath, ...(crop ? { clip: { x: crop[0] * s, y: crop[1] * s, width: crop[2] * s, height: crop[3] * s } } : {}) });
  await browser.close();
  console.log(`Överlägg: ${pngPath}`);
}
process.exit(pass ? 0 : 1);
