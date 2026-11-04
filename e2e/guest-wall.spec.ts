/**
 * The guest's wall (beslut 4 nov, PLG): "Kom igång gratis" asks for nothing, and the account is asked for where
 * the guest would otherwise lose what they built. The wall is one e-mail field, never the sign-up form. An
 * address that already has an account gets a sign-in link and the project waits in the browser.
 * (The new-account path creates a real account in prod and is proven by hand, with Carl's ok.)
 */
import { test, expect, type Page } from '@playwright/test';

const PROJECT = 'guest_proj_wall';

async function seedGuestProject(page: Page) {
  await page.addInitScript((id) => {
    if (sessionStorage.getItem('e2e-seeded')) return;
    sessionStorage.setItem('e2e-seeded', '1');
    const now = new Date().toISOString();
    localStorage.setItem('i18nextLng', 'sv');
    localStorage.setItem('guest_onboarding_completed', 'true');
    localStorage.setItem('guest_user_type', 'homeowner');
    localStorage.setItem('renofine_guest_mode', JSON.stringify({ isGuest: true, guestId: 'guest_e2e_wall' }));
    localStorage.setItem('renofine_guest_projects', JSON.stringify([{ id, name: 'Badrum, Odengatan', description: null, status: 'planning', created_at: now }]));
    localStorage.setItem(`renofine_guest_rooms_${id}`, JSON.stringify([{ id: 'guest_room_1', project_id: id, name: 'Badrum', room_type: null, status: 'planning', area_sqm: 4.32, floor_number: null, notes: null, created_at: now, width_mm: 2400, height_mm: 1800, ceiling_height_mm: 2400 }]));
    localStorage.setItem(`renofine_guest_tasks_${id}`, JSON.stringify([{ id: 'guest_task_1', project_id: id, room_id: 'guest_room_1', title: 'Ny dusch', description: null, status: 'to_do', priority: 'medium', due_date: null, created_at: now }]));
  }, PROJECT);
}

test('Spara planen opens one e-mail field, not the sign-up form; a known address gets a sign-in link', async ({ page }) => {
  const known = process.env.E2E_USER_EMAIL;
  test.skip(!known, 'E2E_USER_EMAIL not set');
  await seedGuestProject(page);
  await page.goto(`/projects/${PROJECT}`);
  await page.getByTestId('guest-next-save').click({ timeout: 25000 });

  const wall = page.getByTestId('guest-wall');
  await expect(wall).toBeVisible();
  await expect(wall).toContainText('Spara ditt projekt');
  await expect(wall).toContainText('Rummen, måtten och arbetena följer med');
  await expect(page).toHaveURL(new RegExp(`/projects/${PROJECT}`));
  await expect(wall.locator('input[type="password"]')).toHaveCount(0);

  await page.getByTestId('guest-wall-email').fill(known!);
  await wall.getByRole('button', { name: 'Spara och mejla mig länken' }).click();
  await expect(page.getByTestId('guest-wall-link-sent')).toBeVisible({ timeout: 20000 });
  // Nothing left the browser: the project still waits there for the signed-in visit.
  const left = await page.evaluate(() => JSON.parse(localStorage.getItem('renofine_guest_projects') ?? '[]').length);
  expect(left).toBe(1);
});
