/**
 * "Resten räknas fram" (beslut 4 nov § 2): on her own sheet the counting is seen, never invented. The first room
 * she names opens its panel with Mängder unfolded, the legend sums the plan, and a firm's typed price comes back
 * as kronor for the whole home and comes along when the drawing is saved. Before: the room gave a toast and
 * "Golvyta 11,2 m²", and the name "Kök" linked her room to the example's kitchen.
 */
import { openLegend } from './lib/demoPlanner';
import { test, expect, type Page } from '@playwright/test';

async function drawAndName(page: Page, name: string) {
  await page.waitForFunction(() => !!window.__rfEditorDebug);
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - 200, y: c.y - 150 }, { x: c.x + 200, y: c.y - 150 }, { x: c.x + 200, y: c.y + 150 }, { x: c.x - 200, y: c.y + 150 }, { x: c.x - 200, y: c.y - 150 }],
      thicknessMM: 120,
    });
  }, c);
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill(name);
  await naming.getByPlaceholder(/Vardagsrum/).press('Enter');
}

test('her own sheet: the named room shows its quantities, the legend sums the plan, the firm sees kronor', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('i18nextLng', 'sv');
    if (!sessionStorage.getItem('e2e-role')) {
      sessionStorage.setItem('e2e-role', '1');
      localStorage.setItem('demo_view_role', 'contractor');
      localStorage.removeItem('rf:demo-prices:v1');
    }
  });
  await page.goto('/');
  await page.getByTestId('landing-hero-cta').click();
  await expect(page.getByTestId('editor-v2-canvas')).toBeVisible({ timeout: 20000 });

  await drawAndName(page, 'Kök');
  // Her room, not the example's kitchen.
  await expect(page.getByText('har fått det rummets uppgifter')).toHaveCount(0);
  // Mängder open without a click, the articles below.
  const articles = page.getByTestId('room-articles');
  await expect(articles).toBeVisible({ timeout: 10000 });
  await page.getByTestId('room-articles-prices-toggle').click();
  const floor = page.getByTestId('room-article-work-floor_sqm');
  await expect(floor).toContainText('m²');
  // The legend sums the plan.
  await openLegend(page);
  await expect(page.getByTestId('plan-areas-wall')).toContainText('m²');
  await expect(page.getByTestId('plan-areas-skirting')).toContainText('m');

  await floor.getByTestId('room-article-price').fill('450');
  await floor.getByTestId('room-article-price').press('Enter');
  await expect(page.getByTestId('room-articles-sum')).not.toContainText(' 0 kr');

  await page.getByText('Se mängderna för hela planen').click();
  const sum = page.getByTestId('plan-price-sum');
  await expect(sum).toContainText('Med dina priser, hela bostaden');
  await expect(sum).not.toContainText(' 0 kr');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Spara min ritning' }).first().click();
  await expect(page.getByTestId('save-drawing-prices')).toContainText('följer med till din prislista');
});
