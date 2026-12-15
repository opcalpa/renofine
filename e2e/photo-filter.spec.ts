/**
 * Översikts bilder har EN väljare (bandet): Före · Pågående · Efter · Inspiration · Alla bilder. Sedan 15 dec bor
 * väljaren i bostadsbandet och "Alla bilder ›" öppnar galleriet under det; moodboarden hör till Inspiration.
 * Kör mot publika demot som gäst: inspirationsbilder men inga fasbilder.
 */
import { test, expect, type Page } from '@playwright/test';
import { dismissDemoGuide } from './lib/demoPlanner';

async function openOverview(page: Page): Promise<void> {
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'sv'));
  await page.goto('/demo?tab=overview');
  await page.waitForURL(/\/projects\//);
  await dismissDemoGuide(page);
  await expect(page.getByTestId('home-band-kind')).toBeVisible({ timeout: 40_000 });
}

test('väljaren har alla sorter, och en tom sort säger det', async ({ page }) => {
  await openOverview(page);
  await page.getByTestId('home-band-kind').click();
  for (const v of ['before', 'during', 'after', 'inspiration', 'all']) {
    await expect(page.getByTestId(`home-band-kind-${v}`)).toBeVisible();
  }
  await page.getByTestId('home-band-kind-inspiration').click();
  await expect(page.getByTestId('home-band').locator('img').first()).toBeVisible({ timeout: 20_000 });
  await page.getByTestId('home-band-kind').click();
  await page.getByTestId('home-band-kind-before').click();
  await expect(page.getByTestId('home-band').locator('img')).toHaveCount(0);
});

test('moodboarden hör till Inspiration och följer inte med till Alla bilder', async ({ page }) => {
  await openOverview(page);
  await page.getByTestId('home-band-kind').click();
  await page.getByTestId('home-band-kind-inspiration').click();
  await page.getByTestId('home-band-all').click();
  const moodboard = page.locator('button[title*="oodboard"], button:has(svg.lucide-palette)').first();
  await expect(moodboard).toBeVisible({ timeout: 20_000 });
  await page.getByTestId('home-band-kind').click();
  await page.getByTestId('home-band-kind-all').click();
  await expect(moodboard).toBeHidden();
});
