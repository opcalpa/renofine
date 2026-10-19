/**
 * "Tillbaka" in the floor planner leaves it with one click (blind review 19 okt: the first click changed
 * the address to Översikt while the planner stayed, a second was needed). The URL→tab sync followed a
 * tab change, read the old ?tab= before the new one landed and bounced back.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test('Tillbaka i ritverktyget lämnar det med ett klick, och adressen och vyn är överens', async ({ page }) => {
  await openDemoPlanner(page);
  await page.getByRole('button', { name: 'Tillbaka' }).first().click();
  await expect(page.getByTestId('editor-v2-canvas')).toBeHidden({ timeout: 5000 });
  await page.waitForTimeout(1000);
  await expect(page.getByTestId('editor-v2-canvas')).toBeHidden();
  expect(new URL(page.url()).searchParams.get('tab')).not.toBe('spaceplanner');
});
