/**
 * A stair from the library is turned round from its panel: up and down are the same stair the
 * other way (blind review 19 okt: "spegla" did nothing on a straight stair, rotating twice
 * mis-clicked the kitchen).
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test('Vänd trappan vänder en rak trappa ett halvt varv', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  await page.getByTestId('tool-objects').click();
  await page.getByPlaceholder(/Sök objekt/).fill('trappa');
  await page.getByTitle('Rak trappa', { exact: true }).first().click();
  const canvas = page.getByTestId('editor-v2-canvas');
  const box = (await canvas.boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.5);
  const stair = () => page.evaluate(() => window.__rfEditorDebug!.getShapes().find((s) => s.metadata?.unifiedObjectId === 'structure_stair_straight'));
  await expect.poll(async () => !!(await stair())).toBe(true);
  const before = (await stair())!.rotation ?? 0;
  await page.keyboard.press('Escape');
  await page.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.5);
  await page.getByRole('button', { name: /Detaljer|Details/ }).first().click();
  await page.getByRole('button', { name: /steg à/ }).click();
  await page.getByTestId('object-stair-reverse').click();
  await expect.poll(async () => (((await stair())!.rotation ?? 0) - before + 360) % 360).toBe(180);
});
