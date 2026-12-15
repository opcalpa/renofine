/**
 * The wall view saves like the plan (Carl 4 nov: "om man inte sparar aktivt i floorplan,
 * varför ska man behöva göra det i wall view?"). A change made in the wall view is saved a
 * moment after it, without a Spara button, so a reload straight from the wall view keeps it.
 * Before: the plan's autosave lived in its canvas, which is not mounted in the wall view,
 * and a reload there lost the change.
 *
 * Runs on the s2hemagare test account's own project (never Carl's account), like
 * planner-persistence: the test owns the plan and clears it first.
 */
import { test, expect, type Page } from '@playwright/test';
import { login } from './helpers/auth';
import { dismissDemoGuide } from './lib/demoPlanner';

const EMAIL = process.env.E2E_S2_EMAIL ?? '';
const PASSWORD = process.env.E2E_S2_PASSWORD ?? '';
const PROJECT = process.env.E2E_S2_PROJECT ?? 'e332d224-4498-4c5e-9619-cf593063ce99';

type Shape = { id: string; type: string; metadata?: Record<string, unknown> };
const shapes = (page: Page) => page.evaluate(() => window.__rfEditorDebug!.getShapes() as unknown as Shape[]);

async function openPlanner(page: Page) {
  await page.goto(`/projects/${PROJECT}?tab=spaceplanner&subtab=floorplan`);
  await dismissDemoGuide(page);
  await expect(page.getByTestId('editor-v2-canvas')).toBeVisible({ timeout: 20000 });
  await page.waitForFunction(() => !!window.__rfEditorDebug);
  await page.waitForTimeout(1500);
}

async function waitSaved(page: Page) {
  await expect(page.getByTestId('save-status')).toHaveAttribute('data-state', 'saved', { timeout: 15000 });
}

async function tap(page: Page, x: number, y: number) {
  await page.mouse.move(x - 5, y - 5);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(120);
}

test.describe.configure({ mode: 'serial' });
test.skip(!EMAIL || !PASSWORD, 'E2E_S2_EMAIL / E2E_S2_PASSWORD not set');

test('a change in the wall view is saved by itself: no Spara button, and a reload from the wall view keeps it', async ({ page }) => {
  test.setTimeout(120000);
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'sv'));
  await login(page, EMAIL, PASSWORD);
  await openPlanner(page);

  const existing = (await shapes(page)).map((s) => s.id);
  if (existing.length) {
    await page.evaluate((ids) => window.__rfEditorDebug!.execute('shape.delete', { ids, confirmed: true }), existing);
    await waitSaved(page);
  }

  // A room with walls, and a base cabinet against the top wall.
  await page.evaluate(() => window.__rfEditorDebug!.setView({ zoom: 1, panX: 0, panY: 0 }));
  const c = (await page.getByTestId('editor-v2-canvas').boundingBox())!;
  const X = c.x + 200, Y = c.y + 140, W = 400, H = 300;
  await page.getByTestId('tool-select').click();
  await page.keyboard.press('w');
  for (const [x, y] of [[X, Y], [X + W, Y], [X + W, Y + H], [X, Y + H], [X, Y]]) await tap(page, x, y);
  const nameInput = page.locator('#room-name');
  await expect(nameInput).toBeVisible();
  await nameInput.fill('E2E Väggvy');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await shapes(page)).some((s) => s.type === 'room'), { timeout: 10000 }).toBe(true);
  const room = (await shapes(page)).find((s) => s.type === 'room')!;
  const cabinet = (await page.evaluate(
    ({ x, y }) => window.__rfEditorDebug!.placeObject('base_cabinet', { x, y }),
    { x: X - c.x + 200, y: Y - c.y + 40 },
  )) as Shape | null;
  expect(cabinet).not.toBeNull();
  await waitSaved(page);

  // Into the room's wall view. Its own Spara button is gone.
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), room.id);
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-wall').click();
  await expect(page.locator('[data-elevation-objects]')).toBeVisible({ timeout: 10000 });
  await expect(page.getByTitle(/^Spara/)).toHaveCount(0);

  // Ångra in the wall view takes the cabinet away: a change made here, not on the plan.
  const wallView = page.locator('[data-elevation-objects]');
  const before = Number(await wallView.getAttribute('data-elevation-objects'));
  await page.keyboard.press('Meta+z');
  await expect.poll(async () => Number(await wallView.getAttribute('data-elevation-objects'))).toBe(before - 1);
  await page.waitForTimeout(4000); // the autosave's 2,5 s, with room to send

  // Straight from the wall view: a reload brings back the plan as it was saved.
  await openPlanner(page);
  const after = await shapes(page);
  expect(after.some((s) => s.id === room.id)).toBe(true);
  expect(after.some((s) => s.id === cabinet!.id)).toBe(false);
});
