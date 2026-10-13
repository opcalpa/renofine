#!/usr/bin/env node
/**
 * `npm run object:sheet [filter]` — the object library's contact sheet as a
 * PNG: every object in plan and wall view, drawn by the planner's grammar.
 * Look at it before committing a new object. The filter is an id fragment or
 * a category ("plumbing", "hvac", "toilet").
 *
 * Renders in the project's debug Chrome (port 9002) when it runs, so no second
 * browser is started; falls back to Playwright's own headless Chromium.
 */
import { build } from 'esbuild';
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const outDir = path.join(root, 'node_modules/.cache/object-sheet');
const filter = process.argv[2];

fs.rmSync(outDir, { recursive: true, force: true });
await build({
  entryPoints: [path.join(root, 'scripts/object-sheet/sheet.ts')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile: path.join(outDir, 'sheet.mjs'),
  alias: { '@': path.join(root, 'src') },
  external: ['node:*'],
  logLevel: 'error',
});
const { contactSheet } = await import(path.join(outDir, 'sheet.mjs'));
const { html, count } = contactSheet(filter);
const htmlPath = path.join(outDir, 'object-sheet.html');
const pngPath = path.join(outDir, 'object-sheet.png');
fs.writeFileSync(htmlPath, html);

let browser;
let owned = false;
try {
  browser = await chromium.connectOverCDP('http://localhost:9002', { timeout: 2000 });
} catch {
  browser = await chromium.launch();
  owned = true;
}
const context = owned ? await browser.newContext({ deviceScaleFactor: 2 }) : browser.contexts()[0];
const page = await context.newPage();
try {
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.setContent(html);
  await page.screenshot({ path: pngPath, fullPage: true });
} finally {
  await page.close();
  // On the shared debug Chrome this only disconnects; the browser keeps running.
  await browser.close();
}
console.log(`${count} objects → ${pngPath}`);
