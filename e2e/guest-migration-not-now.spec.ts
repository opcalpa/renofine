/**
 * A guest who signs in is asked to move the projects built in this browser to the account. The
 * secondary button used to read "Hoppa över" and wiped every local project without asking (card
 * guest-migration-skip-dataloss). Now it keeps them and stops asking for the session; deleting is
 * its own, confirmed choice. Signs in as the test homeowner; nothing is migrated to the database.
 */
import { test, expect, type Page } from '@playwright/test';

const EMAIL = process.env.E2E_HOME_EMAIL ?? '';
const PASSWORD = process.env.E2E_HOME_PASSWORD ?? '';
const PROJECT = 'guest_proj_not_now';

async function seedAndSignIn(page: Page) {
  await page.addInitScript((id) => {
    if (sessionStorage.getItem('e2e-seeded')) return;
    sessionStorage.setItem('e2e-seeded', '1');
    localStorage.setItem('i18nextLng', 'sv');
    localStorage.setItem('renofine_guest_projects', JSON.stringify([
      { id, name: 'Badrum, Odengatan', description: null, status: 'planning', created_at: new Date().toISOString() },
    ]));
  }, PROJECT);
  await page.goto('/auth');
  await page.locator('#signin-email').fill(EMAIL);
  await page.locator('#signin-password').fill(PASSWORD);
  await page.locator('button[type="submit"]').click();
  await expect(page.getByRole('dialog')).toBeVisible({ timeout: 15000 });
}

const guestProjects = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('renofine_guest_projects') ?? '[]').length as number);

test.beforeEach(() => {
  test.skip(!EMAIL || !PASSWORD, 'E2E_HOME_EMAIL / E2E_HOME_PASSWORD not set');
});

test('Inte nu keeps the local projects and does not ask again this session', async ({ page }) => {
  await seedAndSignIn(page);
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('.bg-primary')).toHaveText('Flytta alla');

  await dialog.getByRole('button', { name: /Inte nu/ }).click();
  await expect(page).toHaveURL(/\/(start|projects)/, { timeout: 15000 });
  expect(await guestProjects(page)).toBe(1);

  await page.reload();
  await page.waitForLoadState('networkidle');
  await expect(page.getByText('Flytta dina projekt')).toHaveCount(0);
  expect(await guestProjects(page)).toBe(1);
});

test('unticking every project cannot delete; deleting asks first', async ({ page }) => {
  await seedAndSignIn(page);
  const dialog = page.getByRole('dialog');

  await dialog.getByText('Badrum, Odengatan').click();
  await expect(dialog.getByRole('button', { name: 'Flytta valda (0)' })).toBeDisabled();

  await dialog.getByRole('button', { name: /Radera dem från den här webbläsaren/ }).click();
  await expect(dialog.getByText('1 projekt raderas för gott')).toBeVisible();
  expect(await guestProjects(page)).toBe(1);

  await dialog.getByRole('button', { name: 'Radera dem' }).click();
  await expect(page).toHaveURL(/\/(start|projects)/, { timeout: 15000 });
  expect(await guestProjects(page)).toBe(0);
});
