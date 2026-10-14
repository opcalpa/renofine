import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

/**
 * guest-can-draw nivå 1: in the demo planner the banner's call to action
 * keeps the visitor's drawing, and asks for nothing but an e-mail address.
 * (The save itself needs anonymous sign-ins enabled on the project.)
 */
test('the demo planner offers "Spara min ritning" with one e-mail field', async ({ page }) => {
  await openDemoPlanner(page);
  await page.getByRole('button', { name: 'Spara min ritning' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Spara din ritning' })).toBeVisible();
  await expect(dialog.getByTestId('save-drawing-email')).toBeFocused();
  await expect(dialog.getByRole('button', { name: 'Mejla mig länken' })).toBeDisabled();
  await dialog.getByTestId('save-drawing-email').fill('test@example.com');
  await expect(dialog.getByRole('button', { name: 'Mejla mig länken' })).toBeEnabled();
});
