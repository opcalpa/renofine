/**
 * Cowork F212 and the "försök ha sönder det" round: a length no home has is
 * refused with a reason, and nothing is drawn or changed.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const walls = (page: Page) => page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall').length);

async function tap(page: Page, x: number, y: number) {
  await page.mouse.move(x - 5, y - 5);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(120);
}

test('a typed wall length of 99 999 999 mm is refused, and 0 or 5 too', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = (await page.getByTestId('editor-v2-canvas').boundingBox())!;
  await page.getByTestId('tool-wall').click();
  await tap(page, c.x + 300, c.y + 200);
  await page.mouse.move(c.x + 500, c.y + 200);
  await page.keyboard.type('99999999');
  await page.keyboard.press('Enter');
  await expect(page.getByText(/längre än något i ett hem/)).toBeVisible();
  for (const v of ['0', '5']) {
    await page.keyboard.type(v);
    await page.keyboard.press('Enter');
  }
  await expect(page.getByText(/under 10 mm/).first()).toBeVisible();
  // The chain is still open and a sane length works.
  await page.keyboard.type('2400');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expect.poll(() => walls(page)).toBe(1);
  const len = await page.evaluate(() => {
    const w = window.__rfEditorDebug!.getShapes().find((s) => s.type === 'wall')!.coordinates as { x1: number; y1: number; x2: number; y2: number };
    return Math.round(Math.hypot(w.x2 - w.x1, w.y2 - w.y1) / window.__rfEditorDebug!.getScale().pixelsPerMm);
  });
  expect(len).toBe(2400);
});

test('a dimension label rewritten to 24 km is refused and the wall keeps its length', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  await page.evaluate(() => window.__rfEditorDebug!.execute('wall.draw', { points: [{ x: 200, y: 200 }, { x: 500, y: 200 }], thicknessMM: 120 }));
  const id = await page.evaluate(() => window.__rfEditorDebug!.getShapes().find((s) => s.type === 'wall')!.id);
  await page.evaluate((id) => window.__rfEditorDebug!.execute('wall.typeLength', { id, lengthMM: 24_000_000 }), id);
  await expect(page.getByText(/längre än något i ett hem/)).toBeVisible();
  const c = await page.evaluate(() => window.__rfEditorDebug!.getShapes().find((s) => s.type === 'wall')!.coordinates as { x2: number });
  expect(Math.round(c.x2)).toBe(500);
});
