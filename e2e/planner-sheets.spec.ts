/**
 * Blad: one plan, a preset of the view switches per trade (Carl 2026-10-13).
 * Golv shows the floors with their legend and leaves out furniture and
 * electrics; Planritning leaves out the floors (and so the legend); a switch
 * flipped by hand turns the picker into "Eget urval".
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

/** Pick a sheet and wait for the menu to close, so the next open is a fresh one. */
async function pick(page: Page, id: string) {
  await page.getByTestId('sheet-picker').click();
  await page.getByTestId(`sheet-${id}`).click();
  await expect(page.getByRole('menu')).toBeHidden();
}

test('blad: Golv, Planritning och Eget urval över demots plan', async ({ page }) => {
  await openDemoPlanner(page);
  const picker = page.getByTestId('sheet-picker');
  // The sheet picker is "Visa", the Lager panel keeps its name: one word per idea (Carl 18 okt).
  await expect(picker).toContainText('Visa: Allt');
  await expect(page.getByText('Alla lager')).toHaveCount(0);

  await pick(page, 'floor');
  await expect(picker).toContainText('Golv');
  await expect(page.getByTestId('floor-legend')).toBeVisible();

  await pick(page, 'plan');
  await expect(picker).toContainText('Planritning');
  await expect(page.getByTestId('floor-legend')).toBeHidden();

  // Back to Golv, then Ytmönster off by hand: no sheet claims that view.
  await pick(page, 'floor');
  await page.getByTestId('view-settings-trigger').click();
  await page.locator('#v2-show-patterns').click();
  await page.keyboard.press('Escape');
  await expect(picker).toContainText('Eget urval');
});
