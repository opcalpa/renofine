/**
 * User test C-F10: in a browser without WebGL the 3D view could not start,
 * and the whole planner went with it ("Något gick fel … ladda om sidan").
 * Playwright's own Chromium has no GPU, so this IS that browser.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test('3D that cannot start says so and leaves the drawing one click away', async ({ page }) => {
  await openDemoPlanner(page);
  const before = await page.evaluate(() => window.__rfEditorDebug!.getShapes().length);
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect(page.getByTestId('three-d-unavailable')).toBeVisible({ timeout: 20000 });
  // The planner around it is still there: the Plan button, the top bar.
  await expect(page.getByTestId('view-switch')).toBeVisible();
  await page.getByRole('button', { name: 'Tillbaka till ritningen' }).click();
  await expect(page.getByTestId('editor-v2-canvas')).toBeVisible();
  await page.waitForFunction(() => !!window.__rfEditorDebug);
  expect(await page.evaluate(() => window.__rfEditorDebug!.getShapes().length)).toBe(before);
});
