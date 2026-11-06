import { test, expect, type Page } from '@playwright/test';
import { dismissDemoGuide } from './lib/demoPlanner';

/**
 * guest-can-draw steg 7 / F205: a visitor without an account goes the guide with a 2,4 × 1,8 m
 * bathroom, and "Börja rita" lands her in THAT room, not the Vasastan demo flat. The browser keeps
 * it over a reload (the planner's one draft key), and "Spara min ritning" says it makes an account
 * and mails a link.
 */

const CORS_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
  'access-control-allow-methods': 'POST, OPTIONS',
};

async function stubCritic(page: Page) {
  await page.route('**/functions/v1/renaida-critic', async (route) => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ status: 200, headers: CORS_HEADERS, body: 'ok' });
      return;
    }
    await route.fulfill({ status: 200, headers: { ...CORS_HEADERS, 'content-type': 'application/json' }, body: '{"flags":[]}' });
  });
}

const rooms = (page: Page) =>
  page.evaluate(() =>
    (window.__rfEditorDebug?.getShapes() ?? []).filter((s) => s.type === 'room').map((s) => ({ name: (s as { name?: string }).name, area: s.area }))
  );

test('the guide’s 2,4 × 1,8 m bathroom is the room the planner opens on, and stays over a reload', async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => {
    if (sessionStorage.getItem('e2e-seeded')) return;
    sessionStorage.setItem('e2e-seeded', '1');
    localStorage.setItem('renofine_guest_mode', JSON.stringify({ isGuest: true, guestId: 'guest_e2e_guide_room' }));
    localStorage.setItem('i18nextLng', 'sv');
    localStorage.setItem('guest_onboarding_completed', 'true');
    localStorage.setItem('guest_user_type', 'homeowner');
  });
  await stubCritic(page);

  await page.goto('/start?setup=guided');
  await expect(page.getByText('Berätta om din renovering').first()).toBeVisible({ timeout: 25000 });
  await page.getByRole('button', { name: 'Fyll i stegen själv' }).click();
  await page.getByRole('button', { name: '🛁 Badrum' }).click();
  // The room's measures: open its card and type 2,4 × 1,8 m.
  await page.locator('.rounded-lg.border.bg-card button').first().click();
  await page.locator('input[id^="width-"]').fill('2,4');
  await page.locator('input[id^="depth-"]').fill('1,8');
  await page.getByRole('button', { name: 'Nästa' }).click();
  await page.getByRole('button', { name: '🧱 Kakel' }).click();
  await page.getByRole('button', { name: 'Nästa' }).click();
  const boxes = page.getByRole('checkbox');
  for (let i = 0; i < (await boxes.count()); i++) if (!(await boxes.nth(i).isChecked())) await boxes.nth(i).check();
  await page.getByRole('button', { name: 'Nästa' }).click();
  // The name step starts filled with the suggestion, so Nästa is never grey without a word.
  await expect(page.locator('#projectName')).not.toHaveValue('');
  await page.getByRole('button', { name: 'Nästa' }).click();
  await page.getByRole('button', { name: 'Skapa projekt' }).click();
  await page.getByRole('button', { name: 'Fortsätt utan konto' }).click();
  await page.waitForURL(/\/projects\//);

  // The planner tab of her project: one way on, and it says where the drawing is kept.
  const projectUrl = new URL(page.url());
  await page.goto(`${projectUrl.pathname}?tab=spaceplanner&subtab=floorplan`);
  await expect(page.getByText(/Vi ritar upp Badrum/)).toBeVisible({ timeout: 25000 });
  await expect(page.getByText(/sparas i den här webbläsaren/)).toBeVisible();
  await page.getByRole('button', { name: 'Börja rita' }).click();

  await expect(page.getByTestId('editor-v2-canvas')).toBeVisible({ timeout: 25000 });
  await expect.poll(() => rooms(page), { timeout: 20000 }).toEqual([{ name: 'Badrum', area: 4.32 }]);
  await expect(page.getByText(/Badrum \(2\s400\smm × 1\s800\smm invändigt\)/)).toBeVisible();
  await dismissDemoGuide(page);
  // Named in the guide, so the planner does not ask for a name.
  await expect(page.getByText('Namnge rummet')).toHaveCount(0);

  // The draft is written a moment after the change; then a reload brings the same room back.
  await page.waitForTimeout(1500);
  await page.reload();
  await dismissDemoGuide(page);
  await page.waitForFunction(() => !!window.__rfEditorDebug);
  await expect.poll(() => rooms(page), { timeout: 20000 }).toEqual([{ name: 'Badrum', area: 4.32 }]);
  await expect(page.getByText(/finns kvar/)).toBeVisible();

  await page.getByRole('button', { name: 'Spara min ritning' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText(/konto/)).toBeVisible();
  await expect(dialog.getByText(/mejlar dig en länk/)).toBeVisible();
});
