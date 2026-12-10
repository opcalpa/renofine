/**
 * Byt mot… with letters (Carl 10 dec): the list filters as you type, searches every type the thing can become, and
 * Enter picks the first row, which is marked.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner, openSelectionMore } from './lib/demoPlanner';

test('Byt mot: skriv "hög", Enter gör underskåpet till ett högskåp', async ({ page }) => {
  await openDemoPlanner(page);
  const cabinet = await page.evaluate(() => {
    const s = window.__rfEditorDebug!.getShapes() as unknown as { id: string; metadata?: Record<string, unknown> }[];
    return s.find((x) => x.metadata?.unifiedObjectId === 'base_cabinet')?.id ?? null;
  });
  expect(cabinet).toBeTruthy();
  await page.evaluate((id) => window.__rfEditorDebug!.select([id!]), cabinet);
  await openSelectionMore(page);
  const menu = page.getByTestId('selection-more-menu');
  await menu.getByText('Byt mot…').click();
  const search = menu.getByPlaceholder('Skriv för att söka…');
  await expect(search).toBeFocused();
  await search.fill('hög');
  await expect(menu.getByRole('button', { name: /^Högskåp/ }).first()).toBeVisible();
  await expect(menu.getByText('Underskåp', { exact: true })).toHaveCount(0);
  await search.press('Enter');
  await expect
    .poll(() => page.evaluate((id) => (window.__rfEditorDebug!.getShapes() as unknown as { id: string; metadata?: Record<string, unknown> }[]).find((x) => x.id === id)?.metadata?.unifiedObjectId, cabinet))
    .not.toBe('base_cabinet');
});
