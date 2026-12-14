#!/usr/bin/env node
/**
 * Facit for a whole home, and how far a plan is from it (dom 14 dec § 10.3 A, kort photo-chain-facit-and-counter).
 *
 *   node evals/plan-facit.mjs dump <projectId> <snapshot.json>     the plan as debug-Chrome (:9002) sees it
 *   node evals/plan-facit.mjs facit <snapshot.json> <facit.json> "<about>"   a plan a person has put right → facit
 *   node evals/plan-facit.mjs count <facit.json> <snapshot.json>   the handgrepp still to do, one per line
 *
 * The chain run that uses the facit is e2e/planner-listing-link.spec.ts with RF_LISTING_DIR: a saved listing,
 * its saved model answers, the green button at every step, then the count. The counting is src/lib/planFacit.
 */
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const [mode, a, b, about] = process.argv.slice(2);

async function counter() {
  const out = path.join(root, `node_modules/.cache/plan-facit-${process.pid}.mjs`);
  // The same build as the unit tests (scripts/unit-test.mjs): the review code reaches the object catalog, which sits
  // beside Konva, and Konva's Node build wants a native canvas.
  await build({
    entryPoints: [path.join(root, 'src/lib/planFacit/planFacit.ts')], bundle: true, platform: 'node', format: 'esm', outfile: out,
    alias: { '@': path.join(root, 'src'), canvas: path.join(root, 'scripts/unit-test-stubs/canvas.cjs') },
    external: ['node:*'],
    loader: { '.svg': 'text', '.png': 'empty', '.jpg': 'empty', '.webp': 'empty' },
    define: { 'import.meta.env': JSON.stringify({ DEV: false, PROD: true, MODE: 'test', VITE_SUPABASE_URL: 'http://localhost', VITE_SUPABASE_PUBLISHABLE_KEY: 'test', VITE_SUPABASE_ANON_KEY: 'test' }) },
    banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
    logLevel: 'error',
    plugins: [{ name: 'i18n-stub', setup(b) { b.onResolve({ filter: /^@\/i18n\/config$/ }, () => ({ path: path.join(root, 'scripts/unit-test-stubs/i18n.mjs') })); } }],
  });
  try { return await import(out); } finally { fs.rmSync(out, { force: true }); }
}

if (mode === 'dump') {
  const { chromium } = await import('playwright');
  const browser = await chromium.connectOverCDP('http://localhost:9002');
  const page = await browser.contexts()[0].newPage();
  await page.goto(`http://localhost:5002/projects/${a}?tab=spaceplanner&subtab=floorplan`);
  await page.waitForFunction(() => (window.__rfEditorDebug?.getShapes?.() ?? []).some((s) => s.type === 'room'), null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  const snap = await page.evaluate(() => ({ pxPerMm: window.__rfEditorDebug.getScale()?.pixelsPerMm ?? 0.1, shapes: window.__rfEditorDebug.getShapes() }));
  fs.writeFileSync(b, JSON.stringify(snap));
  console.log(`${snap.shapes.length} delar → ${b}`);
  await page.close(); await browser.close();
} else if (mode === 'facit') {
  const { facitFromShapes } = await counter();
  const snap = JSON.parse(fs.readFileSync(a, 'utf8'));
  fs.writeFileSync(b, JSON.stringify(facitFromShapes(snap.shapes, snap.pxPerMm ?? snap.scale?.pixelsPerMm ?? 0.1, about), null, 1) + '\n');
  console.log(`facit → ${b}`);
} else if (mode === 'count') {
  const { handgreppTo, describe } = await counter();
  const facit = JSON.parse(fs.readFileSync(a, 'utf8'));
  const snap = JSON.parse(fs.readFileSync(b, 'utf8'));
  const rows = handgreppTo(facit, snap.shapes, snap.pxPerMm ?? snap.scale?.pixelsPerMm ?? 0.1);
  console.log(`${rows.length} handgrepp\n  ${rows.map(describe).join('\n  ')}`);
} else {
  console.error('node evals/plan-facit.mjs dump|facit|count …');
  process.exit(1);
}
