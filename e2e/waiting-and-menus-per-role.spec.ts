import { expect, test, type Page } from '@playwright/test';
import { login } from './helpers/auth';
import { dismissDemoGuide } from './lib/demoPlanner';

/**
 * Menyn per roll, steg 1 (BACKLOG navigation-per-role-and-overview-2026-12-15): what waits for the customer is on
 * the page the customer lands on, phone included; the demo's budget opens; the customer register is in the firm's
 * menu on Start; nobody is told "no tasks" while the tasks are loading. Test accounts (Marek, Anna), reads only.
 */
const FIRM = { email: process.env.E2E_FIRM_EMAIL ?? '', password: process.env.E2E_FIRM_PASSWORD ?? '' };
const CLIENT = { email: process.env.E2E_CLIENT_EMAIL ?? '', password: process.env.E2E_CLIENT_PASSWORD ?? '' };
const PROJECT = '/projects/3b199b61-9416-4bf2-8d19-2a1774e57d56';

test.setTimeout(120_000);
const swedish = (page: Page) => page.addInitScript(() => localStorage.setItem('i18nextLng', 'sv'));

test('the customer lands on what waits for an answer, on a phone', async ({ page }) => {
  test.skip(!CLIENT.email, 'E2E_CLIENT_* not set');
  await page.setViewportSize({ width: 390, height: 844 });
  await swedish(page);
  await login(page, CLIENT.email, CLIENT.password);
  await page.goto(PROJECT);
  const tile = page.getByTestId('customer-waiting').getByTestId('tile-approvals');
  await expect(tile).toBeVisible({ timeout: 40_000 });
  await expect(page).toHaveURL(/tab=sharing/);
  await expect(tile).toBeInViewport();
  await tile.click();
  await page.getByTestId('approval-quote').first().click();
  await expect(page).toHaveURL(/\/quotes\//);
});

test('the overview never says there are no tasks while they load', async ({ page }) => {
  test.skip(!FIRM.email, 'E2E_FIRM_* not set');
  await swedish(page);
  await login(page, FIRM.email, FIRM.password);
  await page.route(/\/rest\/v1\/tasks\?/, async (route) => {
    await new Promise((r) => setTimeout(r, 4000));
    await route.continue();
  });
  await page.goto(PROJECT);
  await expect(page.getByRole('heading', { name: 'Meddelanden' })).toBeVisible({ timeout: 40_000 });
  const wrong = page.getByText('Inga arbeten skapade');
  await expect(wrong).toHaveCount(0);
  await expect(page.getByTestId('overview-next-step')).toBeVisible({ timeout: 40_000 });
  await expect(wrong).toHaveCount(0);
});

test('the firm reaches the customer register from Start, and a quote is not called a result', async ({ page }) => {
  test.skip(!FIRM.email, 'E2E_FIRM_* not set');
  await swedish(page);
  await login(page, FIRM.email, FIRM.password);
  await page.goto('/tips');
  await page.locator('header').getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.getByText('Kunden betalar').first()).toBeVisible({ timeout: 40_000 });
  await expect(page.getByText('Beräknat resultat')).toHaveCount(0);
  // The public demo's accepted quote (134 000) is readable by everyone and belongs to nobody's own list.
  await expect(page.getByText(/134[\s\u00a0]000/)).toHaveCount(0);
  await page.locator('header').getByRole('button', { name: 'Kundregister' }).click();
  await expect(page).toHaveURL(/\/clients/);
});

test("the demo firm's budget tile opens the budget", async ({ page }) => {
  await swedish(page);
  await page.addInitScript(() => localStorage.setItem('demo_view_role', 'contractor'));
  await page.goto('/demo?tab=overview');
  await page.waitForURL(/\/projects\//);
  await dismissDemoGuide(page);
  await page.getByTestId('pulse-budget-builder').click({ timeout: 40_000 });
  await expect(page).toHaveURL(/tab=budget/);
  await dismissDemoGuide(page);
  await expect(page.getByText('Ingen behörighet')).toHaveCount(0);
  await expect(page.getByText('Kundpris').first()).toBeVisible({ timeout: 40_000 });
});

test('the customer opens another tab from Översikt and stays there', async ({ page }) => {
  test.skip(!CLIENT.email, 'E2E_CLIENT_* not set');
  await swedish(page);
  await login(page, CLIENT.email, CLIENT.password);
  await page.goto(PROJECT);
  await expect(page).toHaveURL(/tab=sharing/, { timeout: 40_000 });
  const header = page.locator('header');
  for (const [name, tab] of [['Arbeten', 'tasks'], ['Filer', 'files']] as const) {
    await header.getByText('Översikt', { exact: true }).filter({ visible: true }).first().click();
    await expect(page).not.toHaveURL(/tab=/);
    await header.getByText(name, { exact: true }).filter({ visible: true }).first().click();
    await expect(page).toHaveURL(new RegExp(`tab=${tab}`));
    await page.waitForTimeout(1500); // a late redirect would land here
    await expect(page).toHaveURL(new RegExp(`tab=${tab}`));
  }
});

test("the demo's homeowner reads the budget as a customer, without the firm's figures", async ({ page }) => {
  await swedish(page);
  await page.addInitScript(() => localStorage.setItem('demo_view_role', 'homeowner'));
  await page.goto('/demo?tab=budget');
  await page.waitForURL(/\/projects\//);
  await dismissDemoGuide(page);
  await expect(page.getByText('Avtalat').first()).toBeVisible({ timeout: 40_000 });
  await expect(page.getByText(/^(Kostnad|Vinst|Marginal|Påslag)$/)).toHaveCount(0);
});
