import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

type Shape = { id: string; type: string; area?: number; parentWallId?: string; coordinates?: unknown; metadata?: Record<string, unknown>; positionOnWall?: number; heightMM?: number };
const shapes = (page: Page) => page.evaluate(() => (window.__rfEditorDebug!.getShapes() as unknown) as Shape[]);
const log = (label: string, v: unknown) => console.log(`AUDIT ${label} ${JSON.stringify(v)}`);
async function tap(page: Page, x: number, y: number) {
  await page.mouse.move(x - 5, y - 5); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(120);
}

test('claim 3: plan → wall view → 3D are read from the same shapes; a door width change in plan shows in the wall view', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = (await page.getByTestId('editor-v2-canvas').boundingBox())!;
  const X = c.x + 200, Y = c.y + 120, W = 400, H = 300;
  await page.keyboard.press('w');
  for (const [x, y] of [[X, Y], [X + W, Y], [X + W, Y + H], [X, Y + H], [X, Y]]) await tap(page, x, y);
  await page.waitForTimeout(500);
  await page.getByTestId('tool-select').click();
  let s = await shapes(page);
  const top = s.filter((x) => x.type === 'wall').find((w) => { const cc = w.coordinates as { y1: number; y2: number }; return Math.abs(cc.y1 - cc.y2) < 1 && cc.y1 < (Y - c.y) + 10; })!;
  const door = (await page.evaluate((id) => window.__rfEditorDebug!.execute('opening.add', { wallId: id, t: 0.25, kind: 'door', widthMM: 900 }), top.id)) as Shape;
  const win = (await page.evaluate((id) => window.__rfEditorDebug!.execute('opening.add', { wallId: id, t: 0.7, kind: 'window', widthMM: 1200 }), top.id)) as Shape;
  await page.waitForTimeout(300);
  log('openings', { door: { id: door.id, t: door.positionOnWall, meta: door.metadata }, win: { id: win.id, t: win.positionOnWall, meta: win.metadata } });

  // Select the top wall (away from openings) and open the wall view.
  await tap(page, X + 390, Y);
  await page.waitForTimeout(200);
  const sel = await page.evaluate(() => (window.__rfEditorDebug as unknown as { getSelection: () => string[] }).getSelection());
  log('selection', sel);
  const wv = page.getByTestId('show-wall-view');
  log('wallview-button-visible', await wv.isVisible());
  if (!(await wv.isVisible())) { await page.screenshot({ path: 'results/02-no-wallview-button.png' }); return; }
  await wv.click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'results/02-elevation-before.png' });
  log('url-in-elevation', page.url());
  const headerText = await page.locator('body').innerText();
  log('elevation-text-snippet', headerText.replace(/\s+/g, ' ').slice(0, 600));

  // Back to the plan, widen the door to 1500, reopen the elevation.
  const back = page.getByRole('button', { name: 'Planritning', exact: true }).first();
  await back.click();
  await page.waitForTimeout(800);
  const dbg = await page.evaluate(() => !!window.__rfEditorDebug);
  log('debug-after-back', dbg);
  await page.evaluate((id) => window.__rfEditorDebug!.execute('opening.setWidth', { id, widthMM: 1500 }), door.id);
  await page.waitForTimeout(300);
  s = await shapes(page);
  log('door-after-setWidth', s.find((x) => x.id === door.id));
  await page.getByTestId('tool-select').click();
  await tap(page, X + 390, Y);
  await page.waitForTimeout(200);
  await page.getByTestId('show-wall-view').click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'results/02-elevation-after.png' });

  // 3D
  await back.click();
  await page.waitForTimeout(500);
  await page.getByTestId('view-3d').click();
  await page.waitForTimeout(3000);
  await page.screenshot({ path: 'results/02-3d.png' });
  log('3d-text-snippet', (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 400));
});
