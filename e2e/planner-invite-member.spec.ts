/**
 * "Bjud in till projektet" in the planner's share menu (Carl 17 dec): an email and Får rita · Bara titta, one primary
 * button. Sends nothing (no invitation rows, no mail): the dialog's path and its choices only.
 */
import { test, expect } from '@playwright/test';
import { login } from './helpers/auth';
import { dismissDemoGuide } from './lib/demoPlanner';

const EMAIL = process.env.E2E_S2_EMAIL ?? '';
const PASSWORD = process.env.E2E_S2_PASSWORD ?? '';
const PROJECT = process.env.E2E_S2_PROJECT ?? 'e332d224-4498-4c5e-9619-cf593063ce99';

test('the share menu invites a member with one email and one choice', async ({ page }) => {
  test.skip(!EMAIL || !PASSWORD, 'needs the s2 test account');
  test.setTimeout(120000);
  await login(page, EMAIL, PASSWORD);
  await page.goto(`/projects/${PROJECT}?tab=spaceplanner&subtab=floorplan`);
  await dismissDemoGuide(page);
  await expect(page.getByTestId('editor-v2-canvas')).toBeVisible({ timeout: 30000 });

  await page.getByTestId('planner-share-menu').click();
  await page.getByRole('menuitem', { name: /Bjud in till projektet/ }).click();
  const dialog = page.getByTestId('plan-invite-dialog');
  await expect(dialog).toBeVisible();

  // One primary button, off until the address is one.
  const primary = dialog.locator('button.bg-primary');
  await expect(primary).toHaveCount(1);
  await expect(primary).toHaveText(/Skicka inbjudan/);
  await expect(primary).toBeDisabled();
  await dialog.getByRole('textbox').fill('namn@exempel.se');
  await expect(primary).toBeEnabled();

  // Får rita is chosen from the start; Bara titta takes over.
  await expect(dialog.getByRole('button', { name: 'Får rita' })).toHaveAttribute('aria-pressed', 'true');
  await dialog.getByRole('button', { name: 'Bara titta' }).click();
  await expect(dialog.getByRole('button', { name: 'Bara titta' })).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.getByRole('button', { name: 'Får rita' })).toHaveAttribute('aria-pressed', 'false');

  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});
