/**
 * Placeringsreglerna i "Se över ritningen" (docs/placeringsregler.md, regel 4): en häll som hänger i luften mellan två
 * underskåp blir en fråga, och det troliga svaret ställer ett skåp som fyller glappet. Ångra tar tillbaka.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const SHOTS = process.env.RF_SHOTS;

test('en häll utan skåp under sig: frågan, ett tryck ställer dit skåpet, Ångra tar bort det', async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openDemoPlanner(page, { blank: true });
  await page.evaluate(() => {
    const dbg = window.__rfEditorDebug!;
    const k = (dbg.getScale() as { pixelsPerMm: number }).pixelsPerMm;
    const p = (x: number, y: number) => ({ x: (2000 + x) * k, y: (2000 + y) * k });
    const [wall] = dbg.execute('wall.draw', { points: [p(0, 0), p(4000, 0), p(4000, 3000), p(0, 3000), p(0, 0)], thicknessMM: 100 }) as { id: string }[];
    const put = (definitionId: string, from: number, width: number, height: number, bottom: number) =>
      dbg.execute('object.place', {
        definitionId, center: p(from + width / 2, 350), rotation: 0,
        wallRelative: { wallId: wall.id, distanceFromWallStart: from, perpendicularOffset: 50, width, depth: 600, height, elevationBottom: bottom },
      });
    put('base_cabinet', 600, 600, 870, 0);
    put('cooktop', 1200, 600, 50, 900);
    put('base_cabinet', 1800, 600, 870, 0);
  });
  const units = () => page.evaluate(() => (window.__rfEditorDebug!.getShapes() as unknown as { metadata?: { unifiedObjectId?: string } }[]).filter((s) => s.metadata?.unifiedObjectId === 'base_cabinet').length);
  const before = await units();

  const review = page.getByTestId('plan-review');
  await expect(review).toBeVisible({ timeout: 15000 });
  await review.getByTestId('plan-review-toggle').click();
  const row = review.locator('[data-kind="noCounter"]');
  for (let i = 0; i < 6 && !(await row.count()); i++) await review.getByTestId('plan-review-next').click();
  await expect(row).toContainText('Hällen har inget skåp under sig');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/fraga.png` });
  await expect(row.getByTestId('plan-review-choice')).toHaveText(['Ställ ett underskåp där', 'Det är en spis med ugn']);
  await row.getByTestId('plan-review-choice').first().click();
  await expect(page.getByText('Underskåpet står på plats')).toBeVisible();
  expect(await units()).toBe(before + 1);
  await expect(row).toHaveCount(0);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/efter.png` });
  await page.locator('[data-sonner-toast]').filter({ hasText: 'Underskåpet' }).getByRole('button', { name: 'Ångra' }).click();
  await expect.poll(units).toBe(before);
});
