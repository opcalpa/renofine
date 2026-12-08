import { test, expect } from '@playwright/test';
import { login } from './helpers/auth';

/**
 * The ROT box on an invoice row takes the first click, also when the row above has focus
 * (kort nattprov-rot-rutan-tappar-klick; provlistan 8 dec). The focused row's note collapsed
 * on mousedown and moved the next row up before mouseup, so the click missed the box.
 * Nothing is saved: the invoice is never stored.
 */
const PRO_EMAIL = process.env.E2E_PRO_EMAIL ?? '';
const PRO_PASSWORD = process.env.E2E_PRO_PASSWORD ?? '';

test('ROT box on row 2 takes the first click while row 1 has focus', async ({ page }) => {
  test.skip(!PRO_EMAIL || !PRO_PASSWORD, 'E2E_PRO_EMAIL / E2E_PRO_PASSWORD not set');
  await login(page, PRO_EMAIL, PRO_PASSWORD);
  await page.goto('/invoices/new');

  const desc = page.locator('input[placeholder="Description"], input[placeholder="Beskrivning"]');
  await expect(desc.first()).toBeVisible({ timeout: 20000 });
  await page.getByRole('button', { name: /Add item|Lägg till rad/ }).click();
  await expect(desc).toHaveCount(2);

  const rowBoxes = page.locator('[data-testid="quote-item-rot"]');
  await expect(rowBoxes).toHaveCount(2);

  await desc.nth(0).fill('Målning');
  await desc.nth(0).click();
  const box = await rowBoxes.nth(1).boundingBox();
  if (!box) throw new Error('no box');
  // A real press: down and up at the same screen point, as a hand does.
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.up();
  await expect(rowBoxes.nth(1)).toHaveAttribute('data-state', 'checked');
  await expect(rowBoxes.nth(0)).toHaveAttribute('data-state', 'unchecked');
});
