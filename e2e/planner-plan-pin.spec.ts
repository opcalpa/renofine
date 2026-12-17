/**
 * Fäst en planritning (Carl 17 dec: "Pinna fast en planritning, så att den hamnar högst upp och som default när man
 * går in i ritverktyget"). The pin in a plan's row puts it first in the plan list, and the planner opens it next time.
 * On the s2hemagare test account's own project, never Carl's; the copy made for it is unpinned and deleted at the end.
 */
import { test, expect, type Page } from '@playwright/test';
import { login } from './helpers/auth';
import { dismissDemoGuide } from './lib/demoPlanner';

const EMAIL = process.env.E2E_S2_EMAIL ?? '';
const PASSWORD = process.env.E2E_S2_PASSWORD ?? '';
const PROJECT = process.env.E2E_S2_PROJECT ?? 'e332d224-4498-4c5e-9619-cf593063ce99';

const openPlanner = async (page: Page) => {
  await page.goto(`/projects/${PROJECT}?tab=spaceplanner&subtab=floorplan`);
  await dismissDemoGuide(page);
  await expect(page.getByTestId('editor-v2-canvas')).toBeVisible({ timeout: 30000 });
};
const openPlanList = async (page: Page) => {
  if (!(await page.getByRole('menu').isVisible())) await page.getByTestId('plan-menu-trigger').click();
  await expect(page.getByRole('menu')).toBeVisible();
};
const rows = (page: Page) => page.getByRole('menu').getByRole('menuitem').filter({ has: page.getByTestId('plan-copy') });

test('a pinned plan stands first in the plan list and is the one the planner opens', async ({ page }) => {
  test.skip(!EMAIL || !PASSWORD, 'needs the s2 test account');
  test.setTimeout(150000);
  await login(page, EMAIL, PASSWORD);
  await openPlanner(page);
  await page.waitForFunction(() => (window.__rfEditorDebug?.getShapes().length ?? 0) > 0, null, { timeout: 30000 });

  // A second plan to pin: a copy of the drawing, which never touches the project.
  await openPlanList(page);
  const first = rows(page).first();
  const firstName = (await first.locator('span.truncate').first().textContent())?.trim() ?? '';
  await first.hover();
  await first.getByTestId('plan-copy').click();
  await expect(page.getByText(/är skapad och öppen/).first()).toBeVisible({ timeout: 20000 });

  // Open the first plan again, then pin the copy (last in the list).
  await openPlanList(page);
  await rows(page).first().locator('div.cursor-pointer').click();
  await openPlanList(page);
  const copyRow = rows(page).filter({ hasText: /– kopia/ }).last();
  const copyName = (await copyRow.locator('span.truncate').first().textContent())?.trim() ?? '';
  await copyRow.hover();
  await copyRow.getByTestId('plan-pin').click();
  await expect(page.getByText(/ligger överst och öppnas först/).first()).toBeVisible({ timeout: 10000 });
  await expect(rows(page).first()).toContainText(copyName);
  await expect(rows(page).first().getByTestId('plan-pinned-mark')).toBeVisible();
  await page.screenshot({ path: 'test-results/plan-pin-menu.png' });

  // Back into the planner: the pinned plan is open.
  await page.keyboard.press('Escape');
  await openPlanner(page);
  await expect(page.getByTestId('plan-menu-trigger')).toContainText(copyName, { timeout: 20000 });

  // Unpin: the list is back in the order the plans were made.
  await openPlanList(page);
  const pinned = rows(page).first();
  await pinned.hover();
  await pinned.getByTestId('plan-pin').click();
  await expect(page.getByText(/är inte fäst längre/).first()).toBeVisible({ timeout: 10000 });
  await expect(rows(page).first()).toContainText(firstName);
  await expect(page.getByTestId('plan-pinned-mark')).toHaveCount(0);

  // Clean up: delete the copy.
  const again = rows(page).filter({ hasText: copyName }).last();
  await again.hover();
  await again.locator('button:has(svg.lucide-trash2)').click({ force: true });
  await page.getByRole('alertdialog').getByRole('button', { name: /ta bort|radera|delete/i }).last().click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
});
