#!/usr/bin/env node
/**
 * A hand-drawn plan through the whole chain the app would run:
 * seeds (the vision model reads the room names, or --seeds) → seedRooms
 * (src/lib/rasterPlan/seeds.ts) → toPlanWalls (the PDF import's own wall
 * builder) → walls, doors, passages, rooms in mm. Writes an overlay so the
 * result can be judged by eye against the sketch.
 *
 * Scale: a sketch has none. --width-mm sets the plan's outer width; without it
 * the sheet is assumed 15 m wide (the same working scale as the line eval).
 *
 *   node --env-file=.env.local evals/run-floorplan-raster-sketch.mjs <png> --ask [--width-mm N] [--out o.png]
 *   node evals/run-floorplan-raster-sketch.mjs <png> --seeds '[["Kök",880,890],…]'
 */
import fs from 'node:fs';
import path from 'node:path';
import { decode } from 'fast-png';
import { seedRooms } from '../src/lib/rasterPlan/seeds.ts';
import { toPlanWalls } from '../src/lib/vectorPlan/planWalls.ts';
import { polygonArea } from '../src/lib/vectorPlan/rooms.ts';

const args = process.argv.slice(2);
const file = args[0];
const flag = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const png = decode(fs.readFileSync(file));
const W = png.width, H = png.height;
let rgba = png.data;
if (png.channels !== 4) {
  const c = png.channels; rgba = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) { const g = png.data[i * c]; rgba[i*4] = c >= 3 ? png.data[i*c] : g; rgba[i*4+1] = c >= 3 ? png.data[i*c+1] : g; rgba[i*4+2] = c >= 3 ? png.data[i*c+2] : g; rgba[i*4+3] = 255; }
}

let seeds = JSON.parse(flag('--seeds', '[]')).map(([name, x, y]) => ({ name, x, y }));
if (args.includes('--ask')) {
  const model = flag('--model', 'claude-sonnet-5-5');
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error('ANTHROPIC_API_KEY saknas (kör med --env-file=.env.local)');
  const b64 = fs.readFileSync(file).toString('base64');
  const prompt = `This is a hand-drawn floor plan. List every ROOM or outdoor area that has a written label (bedroom, kitchen, bath, WC, entry, porch, deck, closet, office …). Skip furniture and appliance labels (bed, sofa, washing machine, fireplace). For each, give the label text and where the CENTRE of that written label sits, as percent of the image width (x) and height (y), 0–100. Be careful: x and y must point at the handwritten word itself. Answer with JSON only: {"rooms":[{"name":"…","x":12.5,"y":40.0}, …]}`;
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model, max_tokens: 1500, messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: b64 } }, { type: 'text', text: prompt }] }] }),
  });
  if (!res.ok) throw new Error(`Anthropic ${res.status}: ${await res.text()}`);
  const data = await res.json();
  const text = data.content.map((c) => c.text || '').join('').trim().replace(/^```json?\s*/i, '').replace(/```$/, '');
  seeds = JSON.parse(text).rooms.map((r) => ({ name: r.name, x: (r.x / 100) * W, y: (r.y / 100) * H }));
  console.log(`${model}: ${seeds.length} rumsnamn (${data.usage.input_tokens}+${data.usage.output_tokens} tokens)`);
}

const t0 = performance.now();
const plan = seedRooms({ width: W, height: H, data: rgba }, seeds);
const tRooms = Math.round(performance.now() - t0);

// Scale: the rooms' extent is the plan's inside; --width-mm is the outer width.
const xs = plan.rooms.flatMap((r) => r.points.map((p) => p.x));
const extentPx = xs.length ? Math.max(...xs) - Math.min(...xs) : W;
const mmPerPx = flag('--width-mm', null) ? Number(flag('--width-mm')) / extentPx : 15000 / W;
const mm = (p) => ({ x: p.x * mmPerPx, y: p.y * mmPerPx });
const line = (l) => ({ x1: l.x1 * mmPerPx, y1: l.y1 * mmPerPx, x2: l.x2 * mmPerPx, y2: l.y2 * mmPerPx });
const roomsMm = plan.rooms.map((r) => r.points.map(mm));
const t1 = performance.now();
const { walls, openings } = toPlanWalls([], plan.doors.map(line), plan.passages.map(line), roomsMm, [], [], 300);
const tWalls = Math.round(performance.now() - t1);

console.log(`${path.basename(file)} ${W}×${H}: ${plan.rooms.length} rum, ${plan.doors.length} dörrlinjer, ${plan.passages.length} passager → ${walls.length} väggar, ${openings.filter((o) => o.kind === 'door').length} dörrar, ${openings.filter((o) => o.kind === 'passage').length} öppningar, ${openings.filter((o) => o.kind === 'window').length} fönster (${tRooms} + ${tWalls} ms, ${mmPerPx.toFixed(1)} mm/px)`);
let unnamed = 0;
for (const r of plan.rooms) {
  const name = r.unnamed ? `Rum utan namn ${++unnamed}` : r.name;
  console.log(`  ${name.padEnd(22)} ${(polygonArea(r.points) * mmPerPx * mmPerPx / 1e6).toFixed(1).padStart(5)} m²  ${r.points.length} hörn`);
}

// Overlay
const b64 = fs.readFileSync(file).toString('base64');
const hue = (i) => `hsl(${(i * 137.5) % 360} 65% 55%)`;
const s = 1 / mmPerPx;
let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="100%" height="100%" fill="white"/>`;
svg += `<image href="data:image/png;base64,${b64}" width="${W}" height="${H}" opacity="0.35"/>`;
plan.rooms.forEach((r, i) => {
  svg += `<polygon points="${r.points.map((p) => `${p.x},${p.y}`).join(' ')}" fill="${hue(i)}" fill-opacity="0.3" stroke="${hue(i)}" stroke-width="${W / 700}"/>`;
  const c = r.points.reduce((a, p) => ({ x: a.x + p.x / r.points.length, y: a.y + p.y / r.points.length }), { x: 0, y: 0 });
  svg += `<text x="${c.x}" y="${c.y}" font-size="${W / 55}" font-family="sans-serif" text-anchor="middle">${r.unnamed ? '?' : r.name}</text>`;
});
for (const w of walls) svg += `<line x1="${w.x1 * s}" y1="${w.y1 * s}" x2="${w.x2 * s}" y2="${w.y2 * s}" stroke="#111" stroke-opacity="0.75" stroke-width="${Math.max(2, w.thicknessMm * s)}" stroke-linecap="square"/>`;
for (const o of openings) {
  const w = walls[o.wallIndex]; if (!w) continue;
  const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1) || 1, ux = (w.x2 - w.x1) / L, uy = (w.y2 - w.y1) / L;
  const cx = w.x1 + (w.x2 - w.x1) * o.t, cy = w.y1 + (w.y2 - w.y1) * o.t, h = o.widthMm / 2;
  const col = o.kind === 'door' ? '#1d4ed8' : o.kind === 'window' ? '#0891b2' : '#16a34a';
  svg += `<line x1="${(cx - ux * h) * s}" y1="${(cy - uy * h) * s}" x2="${(cx + ux * h) * s}" y2="${(cy + uy * h) * s}" stroke="${col}" stroke-width="${W / 160}"/>`;
}
const out = flag('--out', file.replace(/\.png$/, '.sketch.svg'));
fs.writeFileSync(out.replace(/\.png$/, '.svg'), svg + '</svg>');
console.log(`SVG: ${out.replace(/\.png$/, '.svg')}`);
