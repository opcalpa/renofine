import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

type Shape = { id: string; type: string; area?: number; coordinates?: unknown };
const shapes = (page: Page) => page.evaluate(() => (window.__rfEditorDebug!.getShapes() as unknown) as Shape[]);
const log = (label: string, v: unknown) => console.log(`AUDIT ${label} ${JSON.stringify(v)}`);
async function tap(page: Page, x: number, y: number) {
  await page.mouse.move(x - 5, y - 5); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(120);
}
async function readTakeoff(page: Page) {
  const panel = page.getByTestId('room-floor-panel');
  const txt = (await panel.innerText()).replace(/\s+/g, ' ');
  return txt;
}

test('claim 5: quantities (floor, wall net, skirting) are derived from the drawing and follow a wall move', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = (await page.getByTestId('editor-v2-canvas').boundingBox())!;
  const X = c.x + 200, Y = c.y + 120, W = 400, H = 300;
  await page.keyboard.press('w');
  for (const [x, y] of [[X, Y], [X + W, Y], [X + W, Y + H], [X, Y + H], [X, Y]]) await tap(page, x, y);
  await page.waitForTimeout(500);
  await page.getByTestId('tool-select').click();
  let s = await shapes(page);
  const top = s.filter((x) => x.type === 'wall').find((w) => { const cc = w.coordinates as { y1: number; y2: number }; return Math.abs(cc.y1 - cc.y2) < 1 && cc.y1 < (Y - c.y) + 10; })!;
  await page.evaluate((id) => window.__rfEditorDebug!.execute('opening.add', { wallId: id, t: 0.25, kind: 'door', widthMM: 900 }), top.id);
  await page.waitForTimeout(200);
  // Double-click the room to open its panel.
  await page.mouse.dblclick(X + W / 2, Y + H / 2);
  await page.waitForTimeout(800);
  const panel = page.getByTestId('room-floor-panel');
  log('panel-visible', await panel.isVisible());
  if (!(await panel.isVisible())) { await page.screenshot({ path: 'results/03-no-panel.png' }); return; }
  // Expand the takeoff row if it is collapsed.
  const row = panel.getByText(/Mängder|Vägg netto|Golv/).first();
  await row.click().catch(() => {});
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'results/03-takeoff-before.png' });
  log('takeoff-before', await readTakeoff(page));
  // Expected: floor (4000-150)*(3000-150)/1e6 = 10.97; wall gross = perimeter 2*(3850+2850)=13400 mm * 2400 = 32.16 m²; door 0.9*2.1=1.89 → net 30.27; skirting 13.4 m − 0.9 = 12.5 m
  // Move the right wall 500 mm outward and re-read.
  const right = s.filter((x) => x.type === 'wall').find((w) => { const cc = w.coordinates as { x1: number; x2: number }; return Math.abs(cc.x1 - cc.x2) < 1 && Math.max(cc.x1, cc.x2) > (X - c.x) + W - 5; })!;
  await page.evaluate((id) => window.__rfEditorDebug!.execute('shape.move', { ids: [id], dx: 50, dy: 0 }), right.id);
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'results/03-takeoff-after.png' });
  log('takeoff-after', await readTakeoff(page));
  s = await shapes(page);
  log('room-area-after', s.filter((x) => x.type === 'room').map((r) => r.area));
});
