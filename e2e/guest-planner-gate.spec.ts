import { test, expect } from '@playwright/test';

/**
 * A guest's own project used to answer the planner tab with a padlock and
 * "Ingen behörighet" (Cowork test 14 Oct, F02/F03). Now the tab is there,
 * says why the planner needs an account, and offers the demo to try it.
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

  await page.getByRole('button', { name: 'Prova ritverktyget' }).click();
  await page.waitForURL(/tab=spaceplanner/);
  await expect(page.getByTestId('editor-v2-canvas')).toBeVisible({ timeout: 20000 });
});
