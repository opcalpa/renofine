/**
 * "2,2" in a room's measure is 2,2 m, not 22 m (card nattprov-decimalkomma-i-rummatt). The room table under
 * Planering, signed in as the test homeowner on her own project; the cell is put back afterwards.
 */
import { test, expect } from '@playwright/test';

const EMAIL = process.env.E2E_HOME_EMAIL ?? '';
const PASSWORD = process.env.E2E_HOME_PASSWORD ?? '';
const PROJECT = '807c30c4-d06d-4c9d-bf4d-8b7b9f96cea7';

test('the room table takes a decimal comma and shows one', async ({ page }) => {
  test.skip(!EMAIL || !PASSWORD, 'E2E_HOME_EMAIL / E2E_HOME_PASSWORD not set');
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'sv'));
  await page.goto('/auth');
  await page.locator('#signin-email').fill(EMAIL);
  await page.locator('#signin-password').fill(PASSWORD);
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/(start|projects)/, { timeout: 15000 });

  await page.goto(`/projects/${PROJECT}?tab=planning`);
  const row = page.getByTestId('planning-room-table').locator('tr', { hasText: 'Hall' }).first();
  await row.scrollIntoViewIfNeeded();
  await expect(row).toBeVisible({ timeout: 20000 });
  const width = row.getByRole('button', { name: '2,0' }).first();
  await width.click();
  const input = row.locator('input[inputmode="decimal"]');
  await input.fill('2,2');
  await input.press('Enter');
  await expect(row.getByRole('button', { name: '2,2' }).first()).toBeVisible();

  await row.getByRole('button', { name: '2,2' }).first().click();
  await row.locator('input[inputmode="decimal"]').fill('2');
  await row.locator('input[inputmode="decimal"]').press('Enter');
  await expect(row.getByRole('button', { name: '2,0' }).first()).toBeVisible();
});
