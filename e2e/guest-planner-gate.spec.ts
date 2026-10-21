import { test, expect } from '@playwright/test';
import './lib/demoPlanner';

/**
 * A guest's own project used to answer the planner tab with a padlock and
 * "Ingen behörighet" (Cowork test 14 Oct, F02/F03). Now the tab is there,
 * says the drawing is kept in this browser, and "Börja rita" opens her own
 * sheet (a project without rooms: a blank one, not the demo flat).
 */
test('a guest finds the planner tab and a way on, not a padlock', async ({ page }) => {
  const id = '6f1d2c4e-0000-4000-8000-00000000e2e1';
  await page.addInitScript((projectId) => {
    localStorage.setItem('renofine_guest_mode', JSON.stringify({ isGuest: true, guestId: 'guest_e2e_gate' }));
    localStorage.setItem(
      'renofine_guest_projects',
      JSON.stringify([{ id: projectId, name: 'E2E badrum', status: 'planning', created_at: new Date().toISOString() }])
    );
    localStorage.setItem('i18nextLng', 'sv');
    localStorage.setItem('guest_onboarding_completed', 'true');
    localStorage.setItem('guest_user_type', 'homeowner');
  }, id);

  await page.goto(`/projects/${id}?tab=spaceplanner&subtab=floorplan`);
  await expect(page.getByRole('heading', { name: 'Rita din planlösning' })).toBeVisible({ timeout: 25000 });
  await expect(page.getByText('Ingen behörighet')).toHaveCount(0);

  // The planner tab hides the app header, so the gate carries the way back.
  await page.getByRole('button', { name: 'Tillbaka' }).click();
  await page.waitForURL(/tab=overview/);
  await page.goto(`/projects/${id}?tab=spaceplanner&subtab=floorplan`);

  await expect(page.getByText(/sparas i den här webbläsaren/)).toBeVisible();
  await page.getByRole('button', { name: 'Börja rita' }).click();
  await page.waitForURL(/tab=spaceplanner/);
  await expect(page.getByTestId('editor-v2-canvas')).toBeVisible({ timeout: 20000 });
  await page.waitForFunction(() => !!window.__rfEditorDebug);
  // Her own sheet: none of the Vasastan flat's rooms.
  await page.waitForTimeout(3000);
  expect(await page.evaluate(() => window.__rfEditorDebug!.getShapes().length)).toBe(0);
});
