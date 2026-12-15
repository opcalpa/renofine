/**
 * Blind reviews 19 okt (four of them): the arrow next to Yta changed page on the first click instead
 * of opening its menu. Beslut 27 okt: the tab is Ritning on the computer as on the phone, and the word
 * itself opens the drawing (a beginner did not find the drawing tool behind "Yta"). Since 15 dec there is no arrow:
 * the room list is under Mer, the same on computer and phone.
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

test('Rum ligger under Mer, och Mer byter inte sida av sig självt', async ({ page }) => {
  await openDemo(page);
  const before = new URL(page.url()).search;
  await page.getByTestId('project-menu-more').click();
  const rooms = page.getByRole('menuitem', { name: /^Rum/ });
  await expect(rooms).toBeVisible();
  expect(new URL(page.url()).search, 'Mer did not change page').toBe(before);
  await rooms.click();
  await expect.poll(() => new URL(page.url()).searchParams.get('subtab')).toBe('rooms');
});
