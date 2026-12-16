/**
 * Rummets foton bredvid ritningen (Carl 16 dec: "titta på köksbild och redigera ritningen samtidigt"). Rummets panel
 * har Foton sist; ett klick på ett foto lägger det i ett fönster ovanpå ritytan. Fönstret flyttas och ändrar storlek
 * med låst format, ← → bläddrar bara med pekaren över fotot, och ritningen går att ändra medan det är öppet.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';
import { openRoomWithPhotos } from './lib/roomPhotos';

test.describe.configure({ timeout: 120_000 });

test('ett foto ur rummets panel ligger ovanpå ritningen medan ritningen ändras', async ({ page }) => {
  await openDemoPlanner(page);
  const { name } = await openRoomWithPhotos(page);
  const strip = page.getByTestId('room-photos-strip');
  await strip.getByTestId('room-photos-strip-thumb').first().click();

  const win = page.getByTestId('photo-window');
  await expect(win).toBeVisible();
  // Cut to the photo: the window has the photo's own shape, no fill around it.
  await expect.poll(async () => {
    const { ratio, natural } = await win.evaluate((el) => {
      const img = el.querySelector('img')!;
      return { ratio: el.clientWidth / el.clientHeight, natural: img.naturalWidth / Math.max(1, img.naturalHeight) };
    });
    return Math.abs(ratio - natural) < 0.03;
  }).toBe(true);
  await win.hover();
  await expect(page.getByTestId('photo-window-caption')).toContainText(name);

  // Moved by a drag on the photo.
  const before = (await win.boundingBox())!;
  await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
  await page.mouse.down();
  await page.mouse.move(before.x + before.width / 2 + 120, before.y + before.height / 2 + 40, { steps: 5 });
  await page.mouse.up();
  const moved = (await win.boundingBox())!;
  expect(Math.round(moved.x - before.x)).toBe(120);

  // Resized from the corner, keeping the photo's shape (smaller: a portrait photo is already as tall as the screen allows).
  await win.hover();
  const grip = (await page.getByTestId('photo-window-resize').boundingBox())!;
  await page.mouse.move(grip.x + 8, grip.y + 8);
  await page.mouse.down();
  await page.mouse.move(grip.x - 72, grip.y + 8, { steps: 5 });
  await page.mouse.up();
  const smaller = (await win.boundingBox())!;
  expect(Math.round(moved.width - smaller.width)).toBe(80);
  expect(Math.abs(smaller.width / smaller.height - moved.width / moved.height)).toBeLessThan(0.02);

  // Zoomed in, a drag moves the photo inside the window; the pill says how far in, and takes it back to whole.
  const now = (await win.boundingBox())!;
  await page.mouse.move(now.x + now.width / 2, now.y + now.height / 2);
  await page.mouse.wheel(0, -300);
  const whole = page.getByTestId('photo-window-whole');
  await expect(whole).toBeVisible();
  await whole.click();
  await expect(whole).toBeHidden();

  // The drawing is still there to edit: Esc belongs to it and leaves the photo open.
  await page.keyboard.press('Escape');
  await expect(win).toBeVisible();

  // Closed with its ×.
  await win.hover();
  await page.getByTestId('photo-window-close').click();
  await expect(win).toBeHidden();
});

test('Foton i rummets rad lägger rummets första foto bredvid ritningen', async ({ page }) => {
  await openDemoPlanner(page);
  const { spot } = await openRoomWithPhotos(page);
  await page.getByTestId('room-floor-close').click();
  // One click on the floor: the room's row, and Foton in it, as a first-time user finds it.
  await page.mouse.click(spot.x, spot.y);
  await page.getByRole('button', { name: /^Foton/ }).click();
  await expect(page.getByTestId('photo-window')).toBeVisible();
});

test('pilarna bläddrar bara med pekaren över fotot', async ({ page }) => {
  await openDemoPlanner(page);
  await openRoomWithPhotos(page);
  const thumbs = page.getByTestId('room-photos-strip').getByTestId('room-photos-strip-thumb');
  test.skip((await thumbs.count()) < 2, 'Rummet har bara ett foto');
  await thumbs.first().click();
  const win = page.getByTestId('photo-window');
  const img = page.getByTestId('photo-window-image');
  const first = await img.getAttribute('src');
  await win.hover();
  await page.keyboard.press('ArrowRight');
  await expect(img).not.toHaveAttribute('src', first!);
  // Pointer away from the photo: the arrow is the drawing's again.
  await page.mouse.move(5, 300);
  const second = await img.getAttribute('src');
  await page.keyboard.press('ArrowRight');
  await expect(img).toHaveAttribute('src', second!);
});
