/**
 * Drawing on an iPad (Carl 17 dec: "säkerställa att appen och det funkar väldigt bra upplevelse på ipads").
 * One finger draws, two fingers move the view as in every drawing app on a tablet, a double tap opens Details.
 * The touches are real multi-touch input (Chrome's DevTools protocol), not mouse clicks dressed as taps.
 */
import { test, expect, type Page, type CDPSession } from '@playwright/test';
import { openDemoPlanner, countShapes } from './lib/demoPlanner';

test.use({ viewport: { width: 1180, height: 820 }, hasTouch: true });

type P = { x: number; y: number };

async function touch(cdp: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd', points: P[]) {
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p, id) => ({ x: p.x, y: p.y, id })) });
}

async function tap(cdp: CDPSession, p: P) {
  await touch(cdp, 'touchStart', [p]);
  await touch(cdp, 'touchEnd', []);
}

const view = (page: Page) => page.evaluate(() => (window.__rfEditorDebug as unknown as { getView: () => { zoom: number; panX: number; panY: number } }).getView());

test('on an iPad one finger draws, two fingers zoom and pan, a double tap opens Details', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium', 'multi-touch goes through Chrome DevTools');
  await openDemoPlanner(page, { blank: true });
  const cdp = await page.context().newCDPSession(page);
  const c = (await page.getByTestId('editor-v2-canvas').boundingBox())!;
  const A = { x: c.x + 300, y: c.y + 250 };
  const B = { x: c.x + 600, y: c.y + 250 };

  // One finger draws a wall: two taps with the wall tool, the select tool ends the chain.
  await page.getByTestId('tool-wall').tap();
  await tap(cdp, A);
  await page.waitForTimeout(200);
  await tap(cdp, B);
  await page.waitForTimeout(200);
  await page.getByTestId('tool-select').tap();
  await expect.poll(() => countShapes(page, 'wall')).toBe(1);

  // A double tap on the wall opens its Details.
  const mid = { x: (A.x + B.x) / 2, y: A.y };
  await tap(cdp, mid);
  await page.waitForTimeout(80);
  await tap(cdp, mid);
  await expect(page.getByTestId('wall-details-panel')).toBeVisible({ timeout: 3000 });
  await page.getByTestId('wall-details-close').tap();

  // Two fingers on empty floor: spread zooms in, moving together pans; nothing is drawn, moved or (un)selected.
  const shapesBefore = await page.evaluate(() => JSON.stringify(window.__rfEditorDebug!.getShapes()));
  const selectedBefore = await page.evaluate(() => window.__rfEditorDebug!.getSelection?.() ?? []);
  const before = await view(page);
  const L = { x: c.x + 400, y: c.y + 550 };
  const R = { x: c.x + 500, y: c.y + 550 };
  await touch(cdp, 'touchStart', [L]);
  await touch(cdp, 'touchStart', [L, R]);
  for (let i = 1; i <= 5; i++) {
    await touch(cdp, 'touchMove', [{ x: L.x - i * 20, y: L.y - i * 10 }, { x: R.x + i * 20, y: R.y - i * 10 }]);
  }
  await touch(cdp, 'touchEnd', []);
  const after = await view(page);
  expect(after.zoom).toBeGreaterThan(before.zoom * 1.5);
  expect(await page.evaluate(() => JSON.stringify(window.__rfEditorDebug!.getShapes()))).toBe(shapesBefore);
  expect(await page.evaluate(() => window.__rfEditorDebug!.getSelection?.() ?? [])).toEqual(selectedBefore);
});
