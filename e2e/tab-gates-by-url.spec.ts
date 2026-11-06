/**
 * A tab hidden from the menu must not render by its URL either (cards timetracking-panel-has-no-access-gate,
 * chat-panel-has-no-access-gate). Every panel asks isTabBlocked(), the same map the menu reads.
 */
import { test, expect, type Page } from '@playwright/test';
import { dismissDemoGuide } from './lib/demoPlanner';

async function openDemoTab(page: Page, role: 'homeowner' | 'contractor', tab: string) {
  await page.addInitScript((r) => {
    localStorage.setItem('i18nextLng', 'sv');
    localStorage.setItem('demo_view_role', r);
  }, role);
  await page.goto(`/demo?tab=${tab}`);
  await page.waitForURL(/\/projects\//);
  await dismissDemoGuide(page);
}

test('the example as Hemägare: ?tab=timetracking says Ingen behörighet', async ({ page }) => {
  await openDemoTab(page, 'homeowner', 'timetracking');
  await expect(page.getByRole('heading', { name: 'Ingen behörighet' })).toBeVisible({ timeout: 15000 });
});

test('the example as the firm: ?tab=timetracking still opens the hours', async ({ page }) => {
  await openDemoTab(page, 'contractor', 'timetracking');
  await expect(page.locator('[role="tabpanel"][data-state="active"]')).toBeVisible({ timeout: 15000 });
  await expect(page.getByRole('heading', { name: 'Ingen behörighet' })).toHaveCount(0);
});
