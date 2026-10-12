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
// Facit (evals/floorplan-raster-facit.json): --facit-seeds puts a seed on each
// facit room's label, so the METHOD is measured apart from the model.
const facitAll = JSON.parse(fs.readFileSync(new URL('./floorplan-raster-facit.json', import.meta.url), 'utf8'));
const facit = facitAll[path.basename(file)] ?? null;
if (args.includes('--facit-seeds') && facit) for (const r of facit.rooms) seeds.push([r.name, r.at[0], r.at[1]]);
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
// Open floor is anything wider than CAP; a door (half ≈ 2.5–3 % of the image)
// is narrower and pays (CAP / clearance)^P per step, so fronts meet in doors.
const watershed = args.includes('--watershed');
const CAP = watershed ? Math.max(W, H) : Math.round(Number(flag('--cap', 4)) / 100 * Math.max(W, H));
const P = Number(flag('--p', 1));
const dist = new Float32Array(W * H).fill(CAP);
for (let i = 0; i < W * H; i++) if (wall[i]) dist[i] = 0;
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; let d = dist[i]; if (x > 0) d = Math.min(d, dist[i - 1] + 1); if (y > 0) { d = Math.min(d, dist[i - W] + 1); if (x > 0) d = Math.min(d, dist[i - W - 1] + 1.4); if (x < W - 1) d = Math.min(d, dist[i - W + 1] + 1.4); } dist[i] = d; }
for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; let d = dist[i]; if (x < W - 1) d = Math.min(d, dist[i + 1] + 1); if (y < H - 1) { d = Math.min(d, dist[i + W] + 1); if (x < W - 1) d = Math.min(d, dist[i + W + 1] + 1.4); if (x > 0) d = Math.min(d, dist[i + W - 1] + 1.4); } dist[i] = d; }

// Dijkstra from all seeds; cost of a step = 1 + K * CAP / dist (slow near ink).
const label = new Int32Array(W * H);
const cost = new Float64Array(W * H).fill(Infinity);
// Binary heap on cost (a bucket queue gives up on large costs).
const heapI = [], heapC = [];
const push = (c, i) => { heapI.push(i); heapC.push(c); let k = heapI.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heapC[p] <= heapC[k]) break; [heapI[p], heapI[k]] = [heapI[k], heapI[p]]; [heapC[p], heapC[k]] = [heapC[k], heapC[p]]; k = p; } };
const pop = () => { const i = heapI[0], c = heapC[0]; const li = heapI.pop(), lc = heapC.pop(); if (heapI.length) { heapI[0] = li; heapC[0] = lc; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heapI.length && heapC[l] < heapC[m]) m = l; if (r < heapI.length && heapC[r] < heapC[m]) m = r; if (m === k) break; [heapI[m], heapI[k]] = [heapI[k], heapI[m]]; [heapC[m], heapC[k]] = [heapC[k], heapC[m]]; k = m; } } return [i, c]; };
// The margin belongs to "Ute": a seed in each corner, so a room that opens to
// the edge (a porch, a deck) does not claim the whole page.
for (const [x, y] of [[1, 1], [W - 2, 1], [1, H - 2], [W - 2, H - 2]]) seeds.push(['Ute', x, y]);
// A seed on ink (it sits on the room's label) moves to the nearest white.
const snap = (x, y) => { const R = Math.round(3 / 100 * Math.max(W, H)); let best = null, bd = Infinity; for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const i = yy * W + xx; if (wall[i]) continue; // Prefer open floor over the hole in a letter: clearance first, nearness second.
    const d = -dist[i] + 0.15 * Math.hypot(dx, dy); if (d < bd) { bd = d; best = i; } } return best; };
// Hill-climb to the room's widest point: a flood must start ABOVE every door
// of its room, or it pours through the first door it meets. Going only uphill,
// the climb never leaves the room — a door is a saddle, lower on both sides.
const climb = (i) => { for (let n = 0; n < W + H; n++) { const x = i % W, y = (i / W) | 0; let best = i; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const j = yy * W + xx; if (dist[j] > dist[best]) best = j; } if (best === i) return i; i = best; } return i; };
seeds.forEach(([name, x, y], k) => { let i = Math.round(y) * W + Math.round(x); if (name !== 'Ute') { const j = snap(Math.round(x), Math.round(y)); if (j == null) { console.log(`  OBS: ${name} hittar inget vitt`); return; } i = j; } if (name !== 'Ute') i = climb(i); cost[i] = 0; label[i] = k + 1; push(0, i); });
if (!watershed) {
while (heapI.length) {
  const [i, c0] = pop();
  if (c0 > cost[i]) continue; // stale
  const x = i % W, y = (i / W) | 0;
  const nb = [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1];
  for (const j of nb) { if (j < 0 || wall[j]) continue; const c = c0 + 1 + K * Math.pow(CAP / Math.max(dist[j], 1), P); if (c < cost[j]) { cost[j] = c; label[j] = label[i]; push(c, j); } }
}
} else {
  // Marker watershed on the distance to ink: pixels are taken widest-first, so
  // every room fills its open floor before it reaches a neck, and two rooms
  // meet IN the narrowest place between them — the door. A seed's own
  // clearance is where its flood starts.
  const levels = new Map();
  const queue = (i) => { const k = Math.round(dist[i] * 2); let a = levels.get(k); if (!a) levels.set(k, (a = [])); a.push(i); };
  const inQ = new Uint8Array(W * H);
  const nbOf = (i) => { const x = i % W, y = (i / W) | 0; return [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]; };
  for (let i = 0; i < W * H; i++) if (label[i]) for (const j of nbOf(i)) if (j >= 0 && !wall[j] && !label[j] && !inQ[j]) { inQ[j] = 1; queue(j); }
  let top = 0; for (const k of levels.keys()) if (k > top) top = k;
  if (args.includes('--debug')) { for (let i = 0; i < W * H; i++) if (label[i]) console.log('seed', seeds[label[i]-1][0], i % W, (i / W) | 0, 'dist', dist[i].toFixed(0)); console.log('top', top, 'levels', levels.size); }
  while (top >= 0) {
    const a = levels.get(top);
    if (!a || !a.length) { levels.delete(top); top--; continue; }
    const i = a.pop();
    if (label[i]) continue;
    // Join the neighbour region that reached it (first labelled neighbour).
    let l = 0; for (const j of nbOf(i)) if (j >= 0 && label[j]) { l = label[j]; break; }
    if (!l) continue;
    label[i] = l;
    for (const j of nbOf(i)) if (j >= 0 && !wall[j] && !label[j] && !inQ[j]) {
      inQ[j] = 1;
      // Meyer's order: every pixel waits at its own width; the widest waiting
      // pixel anywhere goes next, so a flood only crosses a neck once all
      // wider floor it can reach is taken.
      const k = Math.round(dist[j] * 2); let q = levels.get(k); if (!q) levels.set(k, (q = [])); q.push(j); if (k > top) top = k;
    }
  }
}
// A closed white area no seed reached is a room nobody labelled (a hall
// behind a drawn door, the main room of a sketch with only the garage named).
// It becomes "Rum utan namn" — the user names it — instead of vanishing.
{
  const minPx = Number(flag('--min-room', 0.5)) / 100 * W * H;
  const seen = new Uint8Array(W * H);
  const stack = new Int32Array(W * H);
  for (let s0 = 0; s0 < W * H; s0++) {
    if (seen[s0] || wall[s0] || label[s0]) continue;
    let sp = 0, n = 0, border = false; stack[sp++] = s0; seen[s0] = 1; const px = [];
    while (sp) { const i = stack[--sp]; n++; px.push(i); const x = i % W, y = (i / W) | 0; if (x === 0 || y === 0 || x === W - 1 || y === H - 1) border = true;
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) if (j >= 0 && !seen[j] && !wall[j] && !label[j]) { seen[j] = 1; stack[sp++] = j; } }
    if (border || n < minPx) continue;
    // The paper inside a drawn frame: spans most of the sheet. Outside.
    let x0 = W, y0 = H, x1 = 0, y1 = 0; for (const i of px) { const x = i % W, y = (i / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 - x0 > 0.75 * W && y1 - y0 > 0.75 * H) continue;
    // Narrow everywhere = the hollow between a wall's two drawn lines, not a
    // room: a room has open floor at least ~3 % of the sheet across.
    let open = 0; for (const i of px) if (dist[i] > open) open = dist[i];
    if (open < 0.015 * Math.max(W, H)) continue;
    // What lies across the ink around it: one room only = furniture or a
    // closet drawn inside that room; a room meets two or more, or the outside.
    const reach = Math.max(4, Math.round(0.025 * Math.max(W, H)));
    const touch = new Set();
    for (const i of px) { const x = i % W, y = (i / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { if (!wall[(y + dy) * W + x + dx]) continue; for (let k = 2; k <= reach; k++) { const xx = x + dx * k, yy = y + dy * k; if (xx < 0 || yy < 0 || xx >= W || yy >= H) { touch.add('ute'); break; } const j = yy * W + xx; if (wall[j]) continue; if (label[j]) touch.add(seeds[label[j] - 1][0] === 'Ute' ? 'ute' : label[j]); else if (!seen[j] || !px.includes) {} break; } } }
    if (touch.size <= 1 && !touch.has('ute')) continue;
    seeds.push([`Rum utan namn ${seeds.filter((x) => x[0].startsWith('Rum utan namn')).length + 1}`, px[0] % W, (px[0] / W) | 0]);
    for (const i of px) label[i] = seeds.length;
  }
}
// Report
const sizes = new Array(seeds.length + 1).fill(0); const bb = seeds.map(() => [W, H, 0, 0]);
for (let i = 0; i < W * H; i++) { const l = label[i]; if (!l) continue; sizes[l]++; const x = i % W, y = (i / W) | 0; const o = bb[l - 1]; if (x < o[0]) o[0] = x; if (y < o[1]) o[1] = y; if (x > o[2]) o[2] = x; if (y > o[3]) o[3] = y; }
const total = sizes.reduce((s, v) => s + v, 0);
// Against facit: each facit room is the region under its label. One room with a
// printed area (--ref-room, default the largest) sets the scale; the rest are
// compared in m² at ±10 %.
if (facit) {
  // The label's own pixel is ink: take the commonest room around it.
  const around = (x, y) => { const R = Math.round(0.02 * Math.max(W, H)); const c = new Map(); for (let dy = -R; dy <= R; dy += 2) for (let dx = -R; dx <= R; dx += 2) { const xx = Math.round(x + dx), yy = Math.round(y + dy); if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const l = label[yy * W + xx]; if (l && seeds[l - 1][0] !== 'Ute') c.set(l, (c.get(l) ?? 0) + 1); } let best = 0, bn = 0; for (const [l, n] of c) if (n > bn) { bn = n; best = l; } return best; };
  const hits = facit.rooms.map((r) => { const l = around(r.at[0], r.at[1]); return { r, l, px: l ? sizes[l] : 0 }; });
  const withArea = hits.filter((h) => h.r.m2 && h.px);
  const refName = flag('--ref-room', null);
  const ref = (refName && withArea.find((h) => h.r.name === refName)) || withArea.sort((a, b) => b.r.m2 - a.r.m2)[0];
  const m2PerPx = ref ? ref.r.m2 / ref.px : null;
  const owner = new Map(); for (const h of hits) if (h.l) owner.set(h.l, [...(owner.get(h.l) ?? []), h.r.name]);
  let ok = 0, n = 0;
  console.log(`Facit${ref ? ` (skala ur ${ref.r.name})` : ''}:`);
  for (const h of hits) {
    const shared = h.l && owner.get(h.l).length > 1 ? `  DELAR rum med ${owner.get(h.l).filter((x) => x !== h.r.name).join(', ')}` : '';
    const name = h.l ? seeds[h.l - 1][0] : 'inget rum';
    if (!h.r.m2 || !m2PerPx || h === ref) { console.log(`  ${h.r.name.padEnd(26)} → ${name}${shared}`); continue; }
    const got = h.px * m2PerPx, dev = got / h.r.m2 - 1; n++; if (Math.abs(dev) <= 0.1 && !shared) ok++;
    console.log(`  ${h.r.name.padEnd(26)} → ${name.padEnd(14)} ${got.toFixed(1).padStart(5)} m² mot ${h.r.m2}  ${(dev * 100).toFixed(0).padStart(4)} %${shared}`);
  }
  if (n) console.log(`  ${ok} av ${n} inom ±10 %`);
}
console.log(`${path.basename(file)} ${W}×${H} thr ${thr} K ${K}: ${seeds.length} frön`);
seeds.forEach(([name], k) => { const o = bb[k]; console.log(`  ${name.padEnd(16)} ${(100 * sizes[k + 1] / total).toFixed(1).padStart(5)} %  bbox ${o[0]},${o[1]}–${o[2]},${o[3]} (${o[2] - o[0]}×${o[3] - o[1]})`); });
// Overlay
const out = new Uint8ClampedArray(W * H * 4);
const hue = (i) => { const h = (i * 137.5) % 360, s = 0.6, v = 0.95; const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c; const [r1, g1, b1] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]; return [(r1 + m) * 255, (g1 + m) * 255, (b1 + m) * 255]; };
for (let i = 0; i < W * H; i++) { const g = gray[i]; let col = [g, g, g]; const l = label[i]; if (l) { const [rr, gg, bb2] = hue(l); col = [g * 0.5 + rr * 0.5, g * 0.5 + gg * 0.5, g * 0.5 + bb2 * 0.5]; } out[i*4] = col[0]; out[i*4+1] = col[1]; out[i*4+2] = col[2]; out[i*4+3] = 255; }
fs.writeFileSync(flag('--out', file.replace(/\.png$/, '.seeds.png')), encode({ width: W, height: H, data: out, channels: 4 }));
