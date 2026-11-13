import { test, expect } from '@playwright/test';

/**
 * ux-rond 13 nov, kort ux13-spara-min-ritning: "Spara min ritning" on her own sheet really saves.
 * From 22 Oct the planner's demo guard stopped the copy, and every guest save said
 * "Det gick inte att spara ritningen" while leaving an empty "Min ritning" behind. The other
 * save specs stub the account step, so none of them noticed.
 *
 * This one goes all the way: a new address becomes an account (anonymous user + e-mail, as in
 * production), the drawing is copied into her project, and the project opens with her room in it.
 * Only the sign-in link e-mails are stubbed. The project is deleted afterwards; the account stays
 * (carl.palmquist+e2esave…, Carl's own inbox).
 */
test('Spara min ritning på eget blad: kontot skapas, rummet finns i det nya projektet, inget tomt projekt', async ({ page }) => {
  test.setTimeout(90_000);
  await page.route('**/auth/v1/otp**', (route) => {
    const body = route.request().postData() ?? '';
    // The probe asks for a link without creating a user: no account behind this address.
    if (body.includes('"create_user":false')) {
      return route.fulfill({ status: 422, json: { code: 'otp_disabled', msg: 'Signups not allowed for otp' } });
    }
    return route.fulfill({ json: {} });
  });
  await page.addInitScript(() => {
    if (sessionStorage.getItem('e2e-seeded')) return;
    sessionStorage.setItem('e2e-seeded', '1');
    localStorage.clear();
    localStorage.setItem('i18nextLng', 'sv');
  });

  await page.goto('/');
  await page.getByTestId('landing-hero-cta').click();
  await page.waitForURL(/\/projects\//);
  await expect(page.getByTestId('editor-v2-canvas')).toBeVisible({ timeout: 15000 });
  await page.waitForFunction(() => !!window.__rfEditorDebug);
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - 200, y: c.y - 150 }, { x: c.x + 200, y: c.y - 150 }, { x: c.x + 200, y: c.y + 150 }, { x: c.x - 200, y: c.y + 150 }, { x: c.x - 200, y: c.y - 150 }],
      thicknessMM: 120,
    });
  }, c);
  await page.getByRole('dialog').getByPlaceholder(/Vardagsrum/).fill('Ateljé');
  await page.keyboard.press('Enter');

  await page.getByRole('button', { name: 'Spara min ritning' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByTestId('save-drawing-email').fill(`carl.palmquist+e2esave${Date.now()}@gmail.com`);
  await dialog.getByRole('button', { name: 'Spara och mejla mig länken' }).click();

  await expect(page.getByText('Det gick inte att spara ritningen')).toHaveCount(0);
  await page.waitForURL((u) => /\/projects\//.test(u.pathname) && !u.pathname.includes('00000000-0000-0000-0000-000000000001'), { timeout: 30000 });
  const projectId = new URL(page.url()).pathname.split('/')[2];
  await page.waitForLoadState('networkidle');

  // The project is hers and holds the drawing in the database, not only in this browser.
  const rows = await page.evaluate(async (projectId) => {
    const { supabase } = await import('/src/integrations/supabase/client.ts');
    const { data: plans } = await supabase.from('floor_map_plans').select('id').eq('project_id', projectId);
    const ids = (plans ?? []).map((p: { id: string }) => p.id);
    const { count } = await supabase.from('floor_map_shapes').select('id', { count: 'exact', head: true }).in('plan_id', ids);
    await supabase.from('projects').delete().eq('id', projectId);
    return count ?? 0;
  }, projectId);
  expect(rows).toBeGreaterThanOrEqual(4);
});
