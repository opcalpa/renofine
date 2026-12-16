/**
 * Switching drawing while standing in 3D or the wall view shows the other drawing (Carl 16 dec: "jag såg bara en tom
 * canvas"): only the plan loaded it, so the name changed over an empty scene. On the s2hemagare test account's own
 * project; the copy made here is deleted again at the end.
 */
import { test, expect, type Page } from '@playwright/test';
import { login } from './helpers/auth';
import { dismissDemoGuide } from './lib/demoPlanner';

test.use({ launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } });

const EMAIL = process.env.E2E_S2_EMAIL ?? '';
const PASSWORD = process.env.E2E_S2_PASSWORD ?? '';
const PROJECT = process.env.E2E_S2_PROJECT ?? 'e332d224-4498-4c5e-9619-cf593063ce99';

const planButton = (page: Page) => page.getByTestId('plan-menu-trigger');
const counts = (page: Page) =>
  page.evaluate(() => (window as unknown as { __rf3dScene?: { counts: () => { walls: number; rooms: number } } }).__rf3dScene?.counts() ?? { walls: 0, rooms: 0 });
const camera = (page: Page) =>
  page.evaluate(() => (window as unknown as { __rf3dScene: { camera: () => number[] } }).__rf3dScene.camera().map((n) => Math.round(n / 10)));
const openPlanList = async (page: Page) => {
  // By its own state: the view menu may still be closing.
  if ((await planButton(page).getAttribute('aria-expanded')) !== 'true') await planButton(page).click();
  await expect(planButton(page)).toHaveAttribute('aria-expanded', 'true');
};
const openView = async (page: Page, view: string) => {
  // The list stays open after a copy, and a tooltip in it can take the first Esc.
  await expect(async () => {
    if (await page.getByRole('menu').isVisible()) await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toHaveCount(0, { timeout: 1000 });
  }).toPass({ timeout: 10000 });
  await page.getByTestId('view-switch').click();
  await page.getByTestId(view).click();
};

test('another drawing opened in 3D and in the wall view is drawn there', async ({ page }) => {
  test.skip(!EMAIL || !PASSWORD, 'needs the s2 test account');
  test.setTimeout(240000);
  page.setDefaultTimeout(20000);
  await login(page, EMAIL, PASSWORD);
  await page.goto(`/projects/${PROJECT}?tab=spaceplanner&subtab=floorplan`);
  await dismissDemoGuide(page);
  await expect(page.getByTestId('editor-v2-canvas')).toBeVisible({ timeout: 30000 });
  await page.waitForFunction(() => (window.__rfEditorDebug?.getShapes().length ?? 0) > 0, null, { timeout: 30000 });
  const originalName = (await planButton(page).innerText()).trim();

  await openPlanList(page);
  const source = page.getByRole('menuitem').filter({ has: page.getByTestId('plan-copy') }).first();
  await source.hover();
  await source.getByTestId('plan-copy').click();
  await expect(page.getByText(/är skapad och öppen/).first()).toBeVisible({ timeout: 20000 });
  const copyName = (await planButton(page).innerText()).trim();
  expect(copyName).not.toBe(originalName);

  try {
    await openView(page, 'view-3d');
    await expect.poll(async () => (await counts(page)).walls, { timeout: 60000 }).toBeGreaterThan(0);
    const inCopy = await counts(page);
    const stood = await camera(page);

    await openPlanList(page);
    await page.getByRole('menuitem').filter({ hasText: originalName }).filter({ hasNotText: 'kopia' }).first().click({ position: { x: 12, y: 12 } });
    await expect(planButton(page)).toHaveText(originalName);
    // The same drawing, so the same number of walls and rooms; before the fix both were 0.
    await expect.poll(() => counts(page), { timeout: 30000 }).toMatchObject({ walls: inCopy.walls, rooms: inCopy.rooms });
    // Seen from the same spot, so the two can be compared.
    await page.waitForTimeout(1500);
    expect(await counts(page)).toMatchObject({ walls: inCopy.walls, rooms: inCopy.rooms });
    expect(await camera(page)).toEqual(stood);

    // The wall view opens on the marked room.
    await openView(page, 'view-plan');
    await expect(page.getByTestId('editor-v2-canvas')).toBeVisible();
    await page.waitForTimeout(1500);
    await page.evaluate(() => {
      const d = window.__rfEditorDebug!;
      d.select([d.getShapes().find((s) => s.type === 'room')!.id]);
    });
    await openView(page, 'view-wall');
    await expect(page.getByTestId('elevation-import-open')).toBeVisible({ timeout: 15000 });
    await openPlanList(page);
    await page.getByRole('menuitem').filter({ hasText: copyName }).first().click({ position: { x: 12, y: 12 } });
    await expect(planButton(page)).toHaveText(copyName);
    // The same room in the copy, not the room list and not an empty sheet.
    await expect(page.getByTestId('elevation-import-open')).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('dialog')).toHaveCount(0);
  } finally {
    await openPlanList(page);
    const copyRow = page.getByRole('menuitem').filter({ hasText: copyName }).last();
    await copyRow.hover();
    await copyRow.locator('button:has(svg.lucide-trash2)').click({ force: true });
    await page.getByRole('alertdialog').getByRole('button', { name: /ta bort|radera|delete/i }).last().click();
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
  }
});
