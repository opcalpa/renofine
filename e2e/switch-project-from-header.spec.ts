import { test, expect } from '@playwright/test';
import { login, requireAuth } from './helpers/auth';

/**
 * Carl 11 dec: from inside a project, the project name in the header lists
 * the other projects and switches straight to one.
 */

const SHOTS = process.env.E2E_SHOT_DIR || 'test-results/switch-project';

test.use({ viewport: { width: 1400, height: 850 } });

test('project name in the header switches to another project', async ({ page }) => {
  requireAuth();
  await login(page);

  // Reach a project the way a user does: Start ▾ → first project.
  await page.goto('/tips');
  await page.locator('header button:has(svg.lucide-chevron-down)').first().click();
  await page.getByRole('menuitem').first().click();
  await expect(page).toHaveURL(/\/projects\/[0-9a-f-]+/);
  const first = page.url().match(/\/projects\/([0-9a-f-]+)/)![1];

  const switcher = page.getByTestId('project-switcher');
  await expect(switcher).toBeVisible({ timeout: 15000 });
  await switcher.click();

  const items = page.getByRole('menuitem');
  await expect(items.nth(1)).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/01-open.png`, clip: { x: 0, y: 0, width: 900, height: 650 } });

  // Pick a project that is not the one we are in.
  const names = await items.allInnerTexts();
  const current = (await switcher.innerText()).trim();
  const target = names.findIndex((n) => n.trim() !== current);
  await items.nth(target).click();

  await expect(page).toHaveURL(/\/projects\/[0-9a-f-]+/);
  await expect.poll(() => page.url()).not.toContain(first);
  await expect(page.getByTestId('project-switcher')).toHaveText(names[target].trim(), { timeout: 15000 });
});
