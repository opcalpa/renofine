/**
 * Blind reviews 19 okt (four of them): the arrow next to Yta changed page on the first click instead
 * of opening its menu. Beslut 27 okt: the tab is Ritning on the computer as on the phone, and the word
 * itself opens the drawing (a beginner did not find the drawing tool behind "Yta"). The room list is
 * the menu's second line.
 */
import { test, expect, type Page } from '@playwright/test';
import { dismissDemoGuide } from './lib/demoPlanner';

async function openDemo(page: Page) {
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'sv'));
  await page.goto('/');
  await page.getByTestId('landing-open-demo').locator('visible=true').first().click();
  await page.waitForURL(/\/projects\//);
  await dismissDemoGuide(page);
}

test('fliken Ritning öppnar ritverktyget med ett klick', async ({ page }) => {
  await openDemo(page);
  await page.getByText('Ritning', { exact: true }).locator('visible=true').first().click();
  await expect(page.getByTestId('editor-v2-canvas')).toBeVisible({ timeout: 15000 });
  expect(new URL(page.url()).searchParams.get('subtab')).toBe('floorplan');
});

test('pilen bredvid Ritning öppnar menyn redan första gången, och Rum visar rumslistan', async ({ page }) => {
  await openDemo(page);
  const before = new URL(page.url()).search;
  const arrows = page.getByTestId('tab-menu-arrow');
  await expect(arrows.first()).toBeVisible();
  const roomsItem = page.getByRole('button', { name: /^Rum/ });
  let opened = false;
  for (let i = 0; i < (await arrows.count()) && !opened; i++) {
    await arrows.nth(i).click();
    opened = await roomsItem.first().isVisible();
    if (!opened) await page.mouse.move(5, 700);
  }
  expect(opened, 'one arrow opens a menu with Rum').toBe(true);
  expect(new URL(page.url()).search, 'the arrow did not change page').toBe(before);
  await roomsItem.first().click();
  await expect.poll(() => new URL(page.url()).searchParams.get('subtab')).toBe('rooms');
});
