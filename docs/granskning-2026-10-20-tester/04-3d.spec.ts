import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';
const log = (label: string, v: unknown) => console.log(`AUDIT ${label} ${JSON.stringify(v)}`);
test('claim 3b: 3D renders from the same shapes (software GL)', async ({ page }) => {
  await openDemoPlanner(page);
  const gl = await page.evaluate(() => { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); });
  log('webgl-available', gl);
  await page.getByTestId('view-3d').click();
  await page.waitForTimeout(6000);
  await page.screenshot({ path: 'results/04-3d-demo.png' });
  log('3d-text', (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 300));
  const scene = await page.evaluate(() => { const w = window as unknown as { __rf3dScene?: { counts?: () => unknown } }; return w.__rf3dScene?.counts ? w.__rf3dScene.counts() : null; });
  log('3d-scene-counts', scene);
  // Select a wall in 3D by clicking the middle of the canvas and read the store selection.
  const canvas = page.locator('canvas').last();
  const b = await canvas.boundingBox();
  if (b) { await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await page.waitForTimeout(500); }
  log('3d-selection', await page.evaluate(() => (window.__rfEditorDebug as unknown as { getSelection?: () => string[] })?.getSelection?.() ?? 'no-debug'));
  await page.screenshot({ path: 'results/04-3d-demo-selected.png' });
});
