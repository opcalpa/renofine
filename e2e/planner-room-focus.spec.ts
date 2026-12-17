/**
 * Visa bara rummet (Carl 17 dec): one room in the plan and in 3D, switched on from Visa and from the room's own
 * menu, switched to the next room from its line, and off with Esc once nothing is selected.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ timeout: 240_000 });

test('ett rum för sig i planen och i 3D, och tillbaka med Esc', async ({ page }) => {
  await openDemoPlanner(page);
  const rooms = await page.evaluate(() =>
    window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'room').map((s) => ({ id: s.id, name: (s as { name?: string }).name ?? '' })),
  );
  expect(rooms.length).toBeGreaterThan(1);
  const [first, second] = rooms;

  // From Visa: the whole home, or one room.
  await page.getByTestId('sheet-picker').click();
  await page.getByTestId('view-room-focus').click();
  await page.getByRole('option', { name: `Bara ${first.name}` }).click();
  await expect(page.getByTestId('view-menu')).toBeHidden();
  const bar = page.getByTestId('room-focus-bar');
  await expect(bar).toBeVisible();
  await expect(page.getByTestId('room-focus-switch')).toHaveText(first.name);
  if (process.env.RF_SHOTS) await page.screenshot({ path: `${process.env.RF_SHOTS}/room-focus-plan.png` });

  // The line changes room without leaving.
  await page.getByTestId('room-focus-switch').click();
  await page.getByTestId(`room-focus-pick-${second.id}`).click();
  await expect(page.getByTestId('room-focus-switch')).toHaveText(second.name);

  // 3D shows the same room.
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 60000 });
  await expect(bar).toBeVisible();
  await expect(page.getByTestId('room-focus-switch')).toHaveText(second.name);
  await page.waitForTimeout(4000);
  if (process.env.RF_SHOTS) await page.screenshot({ path: `${process.env.RF_SHOTS}/room-focus-3d.png` });

  // Esc lets go of the selection first, then shows the whole home again.
  await page.locator('body').press('Escape');
  await page.locator('body').press('Escape');
  await expect(bar).toBeHidden();
});
