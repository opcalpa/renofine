#!/usr/bin/env node
/**
 * Hand-drawn plan → rooms by SEEDED GROWTH over the ink (prototype, 2026-10-12).
 *
 * Measured first: the line detector (run-floorplan-raster-lines.mjs) gets 0 of 4
 * hand sketches right (17 rooms for 9, one 80 % blob, …) and a plain flood of
 * the white areas leaks through every door. This works: one seed per room —
 * where its written label sits — and every seed grows through the white at the
 * same pace, slowed near ink, so two rooms meet INSIDE the door gap. Furniture
 * is just ink the growth flows around. The vision model is asked only what it
 * can answer (which labels, roughly where); the geometry is never the model's.
 * Hand-placed seeds and model seeds (claude-sonnet-5-5): H1 9/9 labelled rooms
 * right, H4 15/15. Overlays in
 * ~/PA/Documents/Projekt/Renofine/Floorplan-vektor-2026-10-08/testfall/hand/.
 *
 *   node --env-file=.env.local evals/run-floorplan-raster-seeds.mjs <png> --ask [--model m]
 *   node evals/run-floorplan-raster-seeds.mjs <png> --seeds '[["Kök",880,890],…]'
 *   options: --k 3 (slowdown near ink) --thr N --out overlay.png
 */
import fs from 'node:fs';
import path from 'node:path';
import { decode, encode } from 'fast-png';
import { toGray, otsu } from '../src/lib/rasterPlan/lines.ts';

const args = process.argv.slice(2);
const file = args[0];
const flag = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const seeds = JSON.parse(flag('--seeds', '[]'));
const K = Number(flag('--k', 3));
const png = decode(fs.readFileSync(file));
const W = png.width, H = png.height;
let rgba = png.data;
if (png.channels !== 4) { const c = png.channels; rgba = new Uint8ClampedArray(W * H * 4); for (let i = 0; i < W * H; i++) { const g = png.data[i * c]; rgba[i*4] = c >= 3 ? png.data[i*c] : g; rgba[i*4+1] = c >= 3 ? png.data[i*c+1] : g; rgba[i*4+2] = c >= 3 ? png.data[i*c+2] : g; rgba[i*4+3] = 255; } }
const gray = toGray({ width: W, height: H, data: rgba });
const thr = Number(flag('--thr', otsu(gray)));

// --ask: the model lists the labelled rooms and where each label sits (percent).
if (args.includes('--ask')) {
  const model = flag('--model', 'claude-sonnet-5-5');
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error('ANTHROPIC_API_KEY saknas (kör med --env-file=.env.local)');
  const b64 = fs.readFileSync(file).toString('base64');
  const prompt = `This is a hand-drawn floor plan. List every ROOM or outdoor area that has a written label (bedroom, kitchen, bath, WC, entry, porch, deck, closet, office …). Skip furniture and appliance labels (bed, sofa, washing machine, fireplace). For each, give the label text and where the CENTRE of that written label sits, as percent of the image width (x) and height (y), 0–100. Be careful: x and y must point at the handwritten word itself. Answer with JSON only: {"rooms":[{"name":"…","x":12.5,"y":40.0}, …]}`;
  const t0 = Date.now();
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model, max_tokens: 1500, messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: b64 } }, { type: 'text', text: prompt }] }] }),
  });
  if (!res.ok) throw new Error(`Anthropic ${res.status}: ${await res.text()}`);
  const data = await res.json();
  const text = data.content.map((c) => c.text || '').join('').trim().replace(/^```json?\s*/i, '').replace(/```$/, '');
  const rooms = JSON.parse(text).rooms;
  console.log(`${model}: ${rooms.length} rum på ${Date.now() - t0} ms, ${data.usage.input_tokens}+${data.usage.output_tokens} tokens`);
  for (const r of rooms) seeds.push([r.name, (r.x / 100) * W, (r.y / 100) * H]);
}
const ink = new Uint8Array(W * H);
for (let i = 0; i < W * H; i++) ink[i] = gray[i] < thr ? 1 : 0;
// Pen wobble: a 1-px bridge closes hairline gaps in a stroke.
const r0 = Math.max(1, Math.round(0.2 / 100 * Math.max(W, H)));
const wall = new Uint8Array(W * H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = 0; for (let dy = -r0; dy <= r0 && !v; dy++) for (let dx = -r0; dx <= r0; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < W && yy < H && ink[yy * W + xx]) { v = 1; break; } } wall[y * W + x] = v; }

// Distance to ink (chamfer 3-4), capped.
const CAP = Math.round(4 / 100 * Math.max(W, H));
const dist = new Float32Array(W * H).fill(CAP);
for (let i = 0; i < W * H; i++) if (wall[i]) dist[i] = 0;
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; let d = dist[i]; if (x > 0) d = Math.min(d, dist[i - 1] + 1); if (y > 0) { d = Math.min(d, dist[i - W] + 1); if (x > 0) d = Math.min(d, dist[i - W - 1] + 1.4); if (x < W - 1) d = Math.min(d, dist[i - W + 1] + 1.4); } dist[i] = d; }
for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; let d = dist[i]; if (x < W - 1) d = Math.min(d, dist[i + 1] + 1); if (y < H - 1) { d = Math.min(d, dist[i + W] + 1); if (x < W - 1) d = Math.min(d, dist[i + W + 1] + 1.4); if (x > 0) d = Math.min(d, dist[i + W - 1] + 1.4); } dist[i] = d; }

// Dijkstra from all seeds; cost of a step = 1 + K * CAP / dist (slow near ink).
const label = new Int32Array(W * H);
const cost = new Float32Array(W * H).fill(Infinity);
// bucket queue on integer cost
const buckets = new Map();
const push = (c, i) => { const b = Math.floor(c); let a = buckets.get(b); if (!a) buckets.set(b, (a = [])); a.push(i); };
// The margin belongs to "Ute": a seed in each corner, so a room that opens to
// the edge (a porch, a deck) does not claim the whole page.
for (const [x, y] of [[1, 1], [W - 2, 1], [1, H - 2], [W - 2, H - 2]]) seeds.push(['Ute', x, y]);
// A seed on ink (it sits on the room's label) moves to the nearest white.
const snap = (x, y) => { const R = Math.round(3 / 100 * Math.max(W, H)); let best = null, bd = Infinity; for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const i = yy * W + xx; if (wall[i]) continue; // Prefer open floor over the hole in a letter: clearance first, nearness second.
    const d = -dist[i] + 0.15 * Math.hypot(dx, dy); if (d < bd) { bd = d; best = i; } } return best; };
seeds.forEach(([name, x, y], k) => { let i = Math.round(y) * W + Math.round(x); if (name !== 'Ute') { const j = snap(Math.round(x), Math.round(y)); if (j == null) { console.log(`  OBS: ${name} hittar inget vitt`); return; } i = j; } cost[i] = 0; label[i] = k + 1; push(0, i); });
let b = 0; let maxB = 0;
while (buckets.size) {
  const a = buckets.get(b); if (!a) { b++; if (b > 1e7) break; continue; }
  buckets.delete(b);
  for (const i of a) {
    const c0 = cost[i]; if (Math.floor(c0) !== b) continue; // stale
    const x = i % W, y = (i / W) | 0;
    const nb = [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1];
    for (const j of nb) { if (j < 0 || wall[j]) continue; const c = c0 + 1 + (K * CAP) / Math.max(dist[j], 1); if (c < cost[j]) { cost[j] = c; label[j] = label[i]; push(c, j); if (c > maxB) maxB = c; } }
  }
}
// Report
const sizes = new Array(seeds.length + 1).fill(0); const bb = seeds.map(() => [W, H, 0, 0]);
for (let i = 0; i < W * H; i++) { const l = label[i]; if (!l) continue; sizes[l]++; const x = i % W, y = (i / W) | 0; const o = bb[l - 1]; if (x < o[0]) o[0] = x; if (y < o[1]) o[1] = y; if (x > o[2]) o[2] = x; if (y > o[3]) o[3] = y; }
const total = sizes.reduce((s, v) => s + v, 0);
console.log(`${path.basename(file)} ${W}×${H} thr ${thr} K ${K}: ${seeds.length} frön`);
seeds.forEach(([name], k) => { const o = bb[k]; console.log(`  ${name.padEnd(16)} ${(100 * sizes[k + 1] / total).toFixed(1).padStart(5)} %  bbox ${o[0]},${o[1]}–${o[2]},${o[3]} (${o[2] - o[0]}×${o[3] - o[1]})`); });
// Overlay
const out = new Uint8ClampedArray(W * H * 4);
const hue = (i) => { const h = (i * 137.5) % 360, s = 0.6, v = 0.95; const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c; const [r1, g1, b1] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]; return [(r1 + m) * 255, (g1 + m) * 255, (b1 + m) * 255]; };
for (let i = 0; i < W * H; i++) { const g = gray[i]; let col = [g, g, g]; const l = label[i]; if (l) { const [rr, gg, bb2] = hue(l); col = [g * 0.5 + rr * 0.5, g * 0.5 + gg * 0.5, g * 0.5 + bb2 * 0.5]; } out[i*4] = col[0]; out[i*4+1] = col[1]; out[i*4+2] = col[2]; out[i*4+3] = 255; }
fs.writeFileSync(flag('--out', file.replace(/\.png$/, '.seeds.png')), encode({ width: W, height: H, data: out, channels: 4 }));
