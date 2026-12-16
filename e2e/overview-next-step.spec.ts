/**
 * Advice has one place on the Overview: the "Bra att göra" row at the foot. What is closed stays closed, every piece of
 * advice has a button, Renaida keeps no list of her own, and an overspent budget is said by the budget tile.
 * Nothing is written to the project: closing a row is kept in the browser, and the overspend is put into the answer.
 */
import { test, expect, type Page } from '@playwright/test';
import { login } from './helpers/auth';

const FIRM = { email: process.env.E2E_FIRM_EMAIL ?? '', password: process.env.E2E_FIRM_PASSWORD ?? '' };
const PROJECT = '/projects/3b199b61-9416-4bf2-8d19-2a1774e57d56';

test.setTimeout(180_000);

/** Changes the rows in the answers only; nothing is written. */
async function patch(page: Page, path: RegExp, change: Record<string, unknown> | 'none') {
  await page.route(path, async (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    if (change === 'none') return route.fulfill({ json: [] });
    const response = await route.fetch();
    const body: unknown = await response.json().catch(() => null);
    const one = (r: unknown) => (r && typeof r === 'object' ? { ...r, ...change } : r);
    await route.fulfill({ response, json: Array.isArray(body) ? body.map(one) : one(body) });
  });
}

/** Closes the advice above until the row says what the test is about. */
async function closeUntil(page: Page, text: RegExp) {
  const row = page.getByTestId('overview-next-step');
  await expect(row).toBeVisible({ timeout: 60_000 });
  for (let i = 0; i < 12 && !text.test(await row.innerText()); i++) await row.getByRole('button', { name: 'Stäng' }).click();
  await expect(row).toHaveText(text);
  return row;
}

async function openOverview(page: Page) {
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'sv'));
  await login(page, FIRM.email, FIRM.password);
  await page.goto(PROJECT);
  await expect(page.getByTestId('overview-tiles')).toBeVisible({ timeout: 60_000 });
}

test('each piece of advice is said once, with a button, and Renaida has no list of her own', async ({ page }) => {
  test.skip(!FIRM.email, 'E2E_FIRM_* not set');
  await openOverview(page);
  const row = page.getByTestId('overview-next-step');
  await expect(row).toBeVisible({ timeout: 60_000 });
  await page.screenshot({ path: test.info().outputPath('overview.png'), fullPage: true });

  await page.locator('[data-renaida-opener]').first().click();
  const panel = page.getByRole('dialog', { name: 'Renaida' });
  await expect(panel).toBeVisible();
  await expect(panel.getByText(/saker att förbättra/)).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath('renaida.png') });
  await page.keyboard.press('Escape');
  if (await panel.isVisible()) await page.locator('[data-renaida-opener]').first().click();
  await expect(panel).toHaveCount(0);

  const said: string[] = [];
  while ((await row.count()) > 0 && said.length < 12) {
    const text = (await row.locator('span').first().innerText()).trim();
    const buttons = await row.getByRole('button').count();
    said.push(text);
    if (!/ROT/.test(text)) expect(buttons, text).toBe(2);
    await row.getByRole('button', { name: 'Stäng' }).click();
    await expect(row.getByText(text, { exact: true })).toHaveCount(0);
  }
  expect(said.filter((s) => /måldatum/i.test(s)).length).toBeLessThanOrEqual(1);
  expect(said.filter((s) => /budget/i.test(s)).length).toBeLessThanOrEqual(1);
});

test('an overspent budget is said by the budget tile, not among the advice', async ({ page }) => {
  test.skip(!FIRM.email, 'E2E_FIRM_* not set');
  // The test project has no budget of its own: give it a small one and expensive work, in the answers only.
  await patch(page, /\/rest\/v1\/projects\?/, { total_budget: 1000, contract_value: null });
  await patch(page, /\/rest\/v1\/tasks\?/, { budget: 90_000 });
  await openOverview(page);
  const over = page.getByTestId('pulse-budget-over');
  await expect(over).toHaveText('Budgeten överskriden', { timeout: 60_000 });
  await over.scrollIntoViewIfNeeded();
  await page.screenshot({ path: test.info().outputPath('over.png') });
  await expect(page.getByTestId('overview-next-step').getByText(/överskridit/)).toHaveCount(0);
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});

test('a firm in planning without a customer invites one from the row', async ({ page }) => {
  test.skip(!FIRM.email, 'E2E_FIRM_* not set');
  await patch(page, /\/rest\/v1\/projects\?/, { status: 'planning' });
  await patch(page, /\/rest\/v1\/project_shares\?/, 'none');
  await openOverview(page);
  const row = await closeUntil(page, /Dela projektet med din kund/);
  await row.getByRole('button', { name: 'Bjud in kund' }).click();
  await expect(page.getByRole('dialog').getByText('Bjud in kund att planera')).toBeVisible();
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});

test('a homeowner in planning reaches the planning page from the row', async ({ page }) => {
  test.skip(!FIRM.email, 'E2E_FIRM_* not set');
  await patch(page, /\/rest\/v1\/projects\?/, { status: 'planning' });
  await patch(page, /\/rest\/v1\/profiles\?/, { onboarding_user_type: 'homeowner', onboarding_asked_household: true });
  await openOverview(page);
  const row = await closeUntil(page, /offertförfrågan/);
  await row.getByRole('button', { name: 'Se alternativ' }).click();
  await expect(page).toHaveURL(/tab=planning/);
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});
