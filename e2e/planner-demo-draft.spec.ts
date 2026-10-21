import { test, expect } from '@playwright/test';
import { dismissDemoGuide, openDemoPlanner } from './lib/demoPlanner';

/**
 * A visitor's drawing in the demo survives a reload (guest-can-draw, nivå 0):
 * the browser keeps it, says so, and "Börja om" (secondary, asks first) brings the demo back.
 */
test('the demo keeps the visitor’s drawing in this browser', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const canvas = page.getByTestId('editor-v2-canvas');
  const box = (await canvas.boundingBox())!;
  await page.keyboard.press('w');
  for (const x of [300, 600]) {
    await page.mouse.move(box.x + x, box.y + 300);
    await page.mouse.down();
    await page.mouse.up();
  }
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug!.getShapes().length)).toBe(1);
  // The draft is written a moment after the change.
  await page.waitForTimeout(1200);

  await page.reload();
  await dismissDemoGuide(page);
  await page.waitForFunction(() => !!window.__rfEditorDebug);
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug!.getShapes().length), { timeout: 15000 }).toBe(1);
  const toast = page.getByText(/finns kvar/);
  await expect(toast).toBeVisible();

  // Throwing the drawing away is not the green button, and it asks first.
  const startOver = page.getByRole('button', { name: 'Börja om', exact: true });
  await expect(startOver).not.toHaveClass(/bg-primary/);
  await startOver.click();
  await expect(page.getByText(/Det du ritat försvinner/)).toBeVisible();
  expect(await page.evaluate(() => window.__rfEditorDebug!.getShapes().length)).toBe(1);
  await page.getByRole('button', { name: 'Ja, börja om' }).click();
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug!.getShapes().length)).toBeGreaterThan(1);
});
