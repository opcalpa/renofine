import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

/**
 * guest-can-draw nivå 1: in the demo planner the banner's call to action
 * keeps the visitor's drawing, and asks for nothing but an e-mail address.
 * (The save itself needs anonymous sign-ins enabled on the project.)
 */
test('the demo planner offers "Spara min ritning" with one e-mail field, and says it is an account', async ({ page }) => {
  await openDemoPlanner(page);
  await page.getByRole('button', { name: 'Spara min ritning' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Spara din ritning' })).toBeVisible();
  await expect(dialog.getByText(/skapar ett konto/)).toBeVisible();
  await expect(dialog.getByTestId('save-drawing-email')).toBeFocused();
  const submit = dialog.getByRole('button', { name: 'Spara och mejla mig länken' });
  await expect(submit).toBeDisabled();
  await dialog.getByTestId('save-drawing-email').fill('test@example.com');
  await expect(submit).toBeEnabled();
});

/**
 * Cowork F202/F203: an address that already has an account gets a sign-in
 * link, and only what the visitor drew waits in the browser — not the demo's
 * flat. The sign-in link is mocked: no user is created and no mail is sent.
 */
test('an address with an account gets a sign-in link, and only the visitor’s drawing waits', async ({ page }) => {
  const otpCalls: string[] = [];
  await page.route('**/auth/v1/otp**', (route) => {
    otpCalls.push(route.request().postData() ?? '');
    return route.fulfill({ json: {} });
  });

  await openDemoPlanner(page);
  const demoCount = await page.evaluate(() => window.__rfEditorDebug!.getShapes().length);
  const canvas = page.getByTestId('editor-v2-canvas');
  const box = (await canvas.boundingBox())!;
  await page.keyboard.press('w');
  // Empty grid above-left of the demo flat; Renaida's panel covers the lower right.
  for (const x of [120, 340]) {
    await page.mouse.move(box.x + x, box.y + 50);
    await page.mouse.down();
    await page.mouse.up();
  }
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug!.getShapes().length)).toBe(demoCount + 1);

  await page.getByRole('button', { name: 'Spara min ritning' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByTestId('save-drawing-email').fill('finns@example.com');
  await dialog.getByRole('button', { name: 'Spara och mejla mig länken' }).click();

  await expect(dialog.getByTestId('save-drawing-link-sent')).toContainText('finns@example.com');
  expect(otpCalls.length).toBe(1);
  expect(otpCalls[0]).toContain('"create_user":false');
  const pending = await page.evaluate(() => JSON.parse(localStorage.getItem('rf:pending-drawing:v1') ?? '[]').length);
  expect(pending).toBeGreaterThan(0);
  expect(pending).toBeLessThan(demoCount);
});
