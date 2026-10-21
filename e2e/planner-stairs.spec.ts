/**
 * Stairs and plan codes in the library (library-stairs-and-recurring-objects-2026-10-19):
 * a straight stair from the palette tells its steps in the panel ("15 steg à 180 mm"),
 * turns with the selection's own Rotera 90° and comes back with undo, like every other
 * object; the code SK typed in the search shows the pantry first.
 * Counts are deltas against the demo: the plan is emptied, the view pinned.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const stairs = (page: Page) =>
  page.evaluate(() =>
    window.__rfEditorDebug!.getShapes()
      .filter((s) => (s as { metadata?: { unifiedObjectId?: string } }).metadata?.unifiedObjectId === 'structure_stair_straight')
      .map((s) => ({ id: s.id, rotation: (s as { rotation?: number }).rotation ?? 0 })),
  );

test('en rak trappa från biblioteket: 15 steg à 180 mm, roteras och ångras som allt annat', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const before = (await stairs(page)).length;

  await page.getByTestId('tool-objects').click();
  await page.getByPlaceholder(/Sök objekt/).fill('trappa');
  await page.getByTitle('Rak trappa', { exact: true }).first().click();
  const canvas = page.getByTestId('editor-v2-canvas');
  const box = (await canvas.boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.5);
  await expect.poll(async () => (await stairs(page)).length).toBe(before + 1);
  const placed = (await stairs(page))[0];

  // Select it and open its details: the stair says how it walks.
  await page.keyboard.press('Escape');
  await page.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.5);
  await page.getByRole('button', { name: /Detaljer|Details/ }).first().click();
  await expect(page.getByRole('button', { name: /15 steg à 180 mm/ })).toBeVisible();
  await page.getByRole('button', { name: /15 steg à 180 mm/ }).click();
  await expect(page.getByTestId('object-stair-hint')).toContainText('Stegdjup 270 mm');

  // The selection's own Rotera 90°, then undo puts it back.
  await page.getByTitle('Rotera 90°').first().click();
  await expect.poll(async () => (((await stairs(page))[0].rotation - placed.rotation) + 360) % 360).toBe(90);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(async () => (await stairs(page))[0].rotation).toBe(placed.rotation);
  expect((await stairs(page)).length).toBe(before + 1);
});

test('sök på koden SK: skafferiet först', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  await page.getByTestId('tool-objects').click();
  const search = page.getByPlaceholder(/Sök objekt/);
  await search.fill('SK');
  // The library panel around the search field; its object tiles are the buttons with a title.
  const panel = search.locator('xpath=ancestor::div[contains(@class, "h-full")][1]');
  const first = panel.locator('button[title]').first();
  await expect(first).toHaveAttribute('title', 'Skafferi');
});
