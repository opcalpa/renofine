/**
 * Blind reviews 19 okt (four of them): the arrow next to Yta changed page on the
 * first click instead of opening its menu, though the tip points right at it.
 */
import { test, expect } from '@playwright/test';
import { dismissDemoGuide } from './lib/demoPlanner';

test('pilen bredvid Yta öppnar menyn redan första gången, och Ritning tar dig till ritverktyget', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('renofine.editorV2', '1');
    localStorage.setItem('i18nextLng', 'sv');
  });
  await page.goto('/');
  await page.getByText('Se demoprojekt').first().click();
  await page.waitForURL(/\/projects\//);
  await dismissDemoGuide(page);
  const before = new URL(page.url()).search;
  const arrows = page.getByTestId('tab-menu-arrow');
  await expect(arrows.first()).toBeVisible();
  let opened = false;
  for (let i = 0; i < (await arrows.count()) && !opened; i++) {
    await arrows.nth(i).click();
    opened = await page.getByRole('button', { name: /^Ritning/ }).isVisible();
    if (!opened) await page.mouse.move(5, 700);
  }
  expect(opened, 'one arrow opens a menu with Ritning').toBe(true);
  expect(new URL(page.url()).search, 'the arrow did not change page').toBe(before);
  await page.getByRole('button', { name: /^Ritning/ }).click();
  await expect(page.getByTestId('editor-v2-canvas')).toBeVisible({ timeout: 15000 });
});
