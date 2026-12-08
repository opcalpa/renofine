/**
 * Sök i verktygsraden (BACKLOG toolbar-search-everything-2026-12-07): en ruta för allt verktygsraden kan skapa, på
 * namnet man själv använder. "radiator" hittar Element (det Carl letade efter 7 dec), "skjutdörr" tar fram verktyget,
 * ⌘K öppnar sökningen i planeraren i stället för projektets sökning, och rälsen ryms på en skärm 720 px hög.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.describe.configure({ timeout: 120_000 });

test('Sök hittar Element på "radiator" och skjutdörren som verktyg; ⌘K öppnar den', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await openDemoPlanner(page, { blank: true });

  // The rail with Sök still fits under the planner's bars.
  const rail = await page.getByTestId('editor-v2-toolbar').boundingBox();
  const canvas = await page.getByTestId('editor-v2-canvas').boundingBox();
  expect(rail && canvas && rail.y >= canvas.y && rail.y + rail.height <= canvas.y + canvas.height).toBeTruthy();

  await page.getByTestId('tool-search').click();
  const box = page.getByTestId('search-all');
  await expect(box.getByTestId('search-all-tries')).toBeVisible();
  await box.getByTestId('search-all-input').fill('radiator');
  await expect(box.getByTitle('Element', { exact: true })).toBeVisible();
  await box.getByTitle('Element', { exact: true }).click();
  await expect(box).toBeHidden();

  await page.keyboard.press('Escape');
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+k' : 'Control+k');
  await expect(box).toBeVisible();
  // The app's project search did not open on top.
  await expect(page.getByPlaceholder('Sök i allt inom dina projekt…')).toHaveCount(0);
  await box.getByTestId('search-all-input').fill('skjutdörr');
  const feature = box.getByTestId('feature-sliding');
  await expect(feature).toBeVisible();
  await feature.click();
  await expect(box).toBeHidden();
  await expect(page.getByTestId('tool-opening')).toHaveClass(/bg-primary/);
});
