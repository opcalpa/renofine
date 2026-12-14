#!/usr/bin/env node
/**
 * Pixel against colour in 3D (dom 14 dec § 3, card 3d-light-whites-read-beige): walks into each room of a plan,
 * looks four ways, and compares each surface's pixel with the colour in its material. The unit test
 * (tests/unit/lighting3d.test.ts) holds the light's numbers; this checks what the renderer actually shows.
 *
 *   node evals/measure-3d-colour.mjs <project-url> [--rooms "Kök,Vardagsrum"] [--out evals/out/3d-colour]
 *
 * Needs the dev server (:5002) and the logged-in debug Chrome on :9002; opens its own tab and closes it.
 * Changes no data. Prints one row per colour × facing and the worst ΔE (CIE76).
 */
import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright';
import { decode } from 'fast-png';

const args = process.argv.slice(2);
const url = args.find((a) => a.startsWith('http'));
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const outDir = opt('--out') ?? 'evals/out/3d-colour';
const onlyRooms = opt('--rooms')?.split(',').map((s) => s.trim());
if (!url) { console.error('usage: node evals/measure-3d-colour.mjs <project-url> [--rooms a,b] [--out dir]'); process.exit(1); }
fs.mkdirSync(outDir, { recursive: true });

const lin = (c) => { const s = c / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
const lab = (hex) => {
  const n = parseInt(hex.slice(1), 16); const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(lin);
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const X = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), Y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), Z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
};
const dE = (a, b) => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
const hex = (rgb) => '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

const browser = await chromium.connectOverCDP('http://localhost:9002');
const page = await browser.contexts()[0].newPage();
await page.setViewportSize({ width: 1440, height: 900 });
// Vite loads hundreds of modules; the default buffer (250) drops the three.js ones the probe imports.
await page.addInitScript(() => performance.setResourceTimingBufferSize(10000));
try {
  await page.goto(url.includes('tab=') ? url : `${url}${url.includes('?') ? '&' : '?'}tab=spaceplanner&subtab=floorplan`);
  await page.waitForTimeout(6000);
  await page.getByRole('button', { name: /^3D$/ }).first().click();
  await page.waitForTimeout(6000);

  await page.evaluate(() => {
    window.__rfRoot = async () => {
      const u = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /deps\/@react-three_fiber\.js/.test(n));
      const f = await import(u);
      const [cv, r] = [...f._roots][0];
      return { cv, s: r.store.getState() };
    };
    window.__rfProbe = async (pts) => {
      const { cv, s } = await window.__rfRoot();
      const T = await import(performance.getEntriesByType('resource').map((e) => e.name).find((n) => /deps\/three\.js/.test(n)));
      const rect = cv.getBoundingClientRect();
      const ray = new T.Raycaster();
      const shown = (o) => { for (let x = o; x; x = x.parent) if (!x.visible) return false; return true; };
      const meshes = []; s.scene.traverse((o) => { if (o.isMesh && shown(o) && o.name !== 'rf-grid') meshes.push(o); });
      return pts.map(([px, py]) => {
        ray.setFromCamera(new T.Vector2(((px - rect.left) / rect.width) * 2 - 1, -((py - rect.top) / rect.height) * 2 + 1), s.camera);
        const hits = ray.intersectObjects(meshes, false).filter((x) => x.object.material);
        const h = hits[0];
        // Seen through glass or a ghost the pixel is the glass's, not the surface's.
        if (!h || !h.face || (h.object.material.transparent && h.object.material.opacity < 1)) return null;
        const m = Array.isArray(h.object.material) ? h.object.material[h.face.materialIndex ?? 0] : h.object.material;
        if (!m?.color || m.map || m.vertexColors || !/MeshStandard|MeshLambert|MeshPhysical/.test(m.type) || m.metalness > 0.1) return null;
        const n = h.face.normal.clone().transformDirection(h.object.matrixWorld);
        if (n.dot(ray.ray.direction) > 0) n.negate();
        const face = Math.abs(n.y) > 0.9 ? (n.y > 0 ? 'upp' : 'ned') : Math.abs(n.z) > Math.abs(n.x) ? (n.z > 0 ? 'söder' : 'norr') : n.x > 0 ? 'öster' : 'väster';
        return { px, py, colour: '#' + m.color.getHexString(), face };
      });
    };
  });
  const gl = await page.evaluate(async () => { const { s } = await window.__rfRoot(); return { toneMapping: s.gl.toneMapping, env: s.scene.environmentIntensity }; });

  const rooms = await page.evaluate(async () => {
    const st = await import('/src/components/floormap/store.ts');
    return st.useFloorMapStore.getState().shapes.filter((s) => s.type === 'room').map((s) => ({ id: s.id, name: s.name ?? '' }));
  });
  const pts = []; for (let j = 0; j < 7; j++) for (let i = 0; i < 14; i++) pts.push([Math.round(80 + 1340 * (i + 0.5) / 14), Math.round(140 + 660 * (j + 0.5) / 7)]);
  const groups = new Map();
  for (const room of rooms.filter((r) => !onlyRooms || onlyRooms.includes(r.name))) {
    await page.evaluate(async (id) => { (await import('/src/components/floormap/editor/state/uiStore.ts')).useEditorUiStore.getState().setWalkRoomId(id); }, room.id);
    await page.waitForTimeout(3000);
    for (let turn = 0; turn < 4; turn++) {
      await page.mouse.move(2, 400);
      await page.waitForTimeout(600);
      const file = path.join(outDir, `${room.name.replace(/[^\p{L}0-9]+/gu, '-')}-${turn * 90}.png`);
      const img = decode(await page.screenshot({ path: file }));
      const probes = await page.evaluate((p) => window.__rfProbe(p), pts);
      for (const pr of probes) {
        if (!pr) continue;
        const acc = [0, 0, 0]; let k = 0; const vals = [[], [], []];
        for (let y = pr.py - 5; y <= pr.py + 5; y++) for (let x = pr.px - 5; x <= pr.px + 5; x++) {
          const i = (y * img.width + x) * img.channels; for (let c = 0; c < 3; c++) { acc[c] += img.data[i + c]; vals[c].push(img.data[i + c]); } k++;
        }
        const mean = acc.map((v) => v / k);
        const sd = Math.max(...vals.map((a, c) => Math.sqrt(a.reduce((s, v) => s + (v - mean[c]) ** 2, 0) / a.length)));
        if (sd > 3) continue; // an edge, a line or a shadow border under the window
        const key = `${pr.colour} ${pr.face}`;
        const g = groups.get(key) ?? { colour: pr.colour, face: pr.face, px: [], rooms: new Set() };
        g.px.push(mean); g.rooms.add(room.name); groups.set(key, g);
      }
      await page.evaluate(() => {
        const el = document.querySelector('canvas');
        const ev = (t, x) => el.dispatchEvent(new PointerEvent(t, { clientX: x, clientY: -4000, pointerId: 77, bubbles: true }));
        ev('pointerdown', -6000); for (let i = 1; i <= 10; i++) ev('pointermove', -6000 + 393 * i / 10); ev('pointerup', -6000 + 393);
      });
      await page.waitForTimeout(800);
    }
  }
  const rows = [...groups.values()].filter((g) => g.px.length >= 3).map((g) => {
    const m = [0, 1, 2].map((c) => g.px.reduce((s, p) => s + p[c], 0) / g.px.length);
    const pixel = hex(m);
    return { colour: g.colour, face: g.face, n: g.px.length, pixel, dE: +dE(g.colour, pixel).toFixed(1), db: +(lab(pixel)[2] - lab(g.colour)[2]).toFixed(1), rooms: [...g.rooms].join(', ') };
  }).sort((a, b) => a.colour.localeCompare(b.colour) || a.face.localeCompare(b.face));
  console.log(`toneMapping ${gl.toneMapping} · environmentIntensity ${gl.env} · bilder i ${outDir}`);
  console.log('| Kulör | Vänd mot | Pixel | ΔE | Δb* | Prover | Rum |\n|---|---|---|---|---|---|---|');
  for (const r of rows) console.log(`| ${r.colour} | ${r.face} | ${r.pixel} | ${r.dE} | ${r.db} | ${r.n} | ${r.rooms} |`);
  const walls = rows.filter((r) => !['upp', 'ned'].includes(r.face));
  console.log(`\nVärst vägg ΔE ${Math.max(0, ...walls.map((r) => r.dE))} · värst golv/tak ΔE ${Math.max(0, ...rows.filter((r) => ['upp', 'ned'].includes(r.face)).map((r) => r.dE))}`);
  fs.writeFileSync(path.join(outDir, 'rows.json'), JSON.stringify(rows, null, 1));
} finally {
  await page.close();
  await browser.close();
}
