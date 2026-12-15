/**
 * Uppladdningsdialogen öppnas bara när man ber om den (Cowork varv 6 F604): efter "Ladda upp en
 * ritning" på den tomma planen öppnades den igen av sig själv vid byte Vägg/3D → Plan.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner, clearPlan } from './lib/demoPlanner';

test('ladda upp en ritning, stäng, byt till 3D och tillbaka: dialogen öppnas inte av sig själv', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openDemoPlanner(page, { blank: true });
  await clearPlan(page);
  await page.getByTestId('empty-plan-upload').click();
  const picker = page.getByTestId('underlay-picker');
  await expect(picker).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(picker).toBeHidden();

  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-plan').click();
  await page.waitForTimeout(1500);
  await expect(picker).toBeHidden();
});
