/**
 * Produktlänk (surface-and-object-product-links, nivå 2 punkt 11): en länk inklistrad i Objektdetaljer
 * sparas på objektet, blir en länk som öppnas (https:// läggs till) och raden visar bara sajten.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const SHOTS = process.env.RF_SHOTS;

test('en inklistrad produktlänk sparas på skåpet och raden visar sajten', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openDemoPlanner(page);
  const cabinet = await page.evaluate(() => {
    const shapes = window.__rfEditorDebug!.getShapes() as unknown as { id: string; name?: string; metadata?: Record<string, unknown> }[];
    return shapes.find((s) => s.metadata?.isUnifiedObject && /skåp/i.test(s.name ?? ''))!.id;
  });
  await page.evaluate((id) => window.__rfEditorDebug!.select!([id]), cabinet);
  await page.getByTestId('open-object-details').click();
  await page.getByText('Produktlänk', { exact: true }).click();
  await page.getByTestId('object-product-link').fill('www.ikea.com/se/sv/p/metod-underskap-60');
  await page.getByTestId('object-product-link').press('Enter');
  await expect.poll(() => page.evaluate((id) => (window.__rfEditorDebug!.getShapes() as unknown as { id: string; productLink?: string }[]).find((s) => s.id === id)?.productLink, cabinet))
    .toBe('https://www.ikea.com/se/sv/p/metod-underskap-60');
  await expect(page.getByRole('link', { name: 'Öppna länken' })).toHaveAttribute('href', 'https://www.ikea.com/se/sv/p/metod-underskap-60');
  await page.getByText('Produktlänk', { exact: true }).click();
  await expect(page.getByText('ikea.com', { exact: true })).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/produktlank.png` });

  // One Ångra takes it back.
  await page.keyboard.press('Escape');
  await page.keyboard.press('Meta+z');
  await expect.poll(() => page.evaluate((id) => (window.__rfEditorDebug!.getShapes() as unknown as { id: string; productLink?: string }[]).find((s) => s.id === id)?.productLink, cabinet)).toBeUndefined();
});
