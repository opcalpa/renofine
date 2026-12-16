/**
 * Rummets foto ligger kvar när vyn byts till 3D, och scroll över fotot zoomar fotot, inte kameran (Carl 16 dec:
 * "hur jag ser och bläddrar och zoomar bland dessa i mitt 3d läge").
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';
import { openRoomWithPhotos } from './lib/roomPhotos';

test.use({ locale: 'sv-SE' });
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ timeout: 120_000 });

type Scene = { camera: () => number[] };

test('fotot står kvar i 3D, scroll över det rör inte kameran, och rummets rad i 3D öppnar det igen', async ({ page }) => {
  await openDemoPlanner(page);
  await openRoomWithPhotos(page);
  await page.getByTestId('room-photos-strip').getByTestId('room-photos-strip-thumb').first().click();
  const win = page.getByTestId('photo-window');
  await expect(win).toBeVisible();

  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect.poll(() => page.evaluate(() => typeof (window as unknown as { __rf3dScene?: Scene }).__rf3dScene?.camera), { timeout: 30000 }).toBe('function');
  await expect(win).toBeVisible();

  const camera = () => page.evaluate(() => (window as unknown as { __rf3dScene: Scene }).__rf3dScene.camera().map((n) => Math.round(n)));
  const before = await camera();
  const box = (await win.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -400);
  await page.waitForTimeout(400);
  expect(await camera()).toEqual(before);
  const scale = await page.getByTestId('photo-window-image').evaluate((el) => (el as HTMLElement).style.transform);
  expect(scale).not.toContain('scale(1)');

  // Closed, it opens again from the room's row in 3D: the room chosen in the plan is still chosen.
  await win.hover();
  await page.getByTestId('photo-window-close').click();
  await expect(win).toBeHidden();
  await page.getByTestId('3d-surface-inspector').getByRole('button', { name: /^Foton/ }).click();
  await expect(win).toBeVisible();
});
