/**
 * Se över ritningen städar det en import lämnar (Cowork varv 6: F612 sned vägg, F605 en
 * väggbit kvar). Rätta på "står lite snett" ställer väggen rak utan att rummet ändras
 * mer än väggen flyttar; Rätta på en kort väggbit tar bort den. Ångra tar tillbaka.
 */
import { test, expect, type Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

type W = { id: string; type: string; coordinates: { x1: number; y1: number; x2: number; y2: number } };

const walls = (page: Page) =>
  page.evaluate(() => {
    const k = (window.__rfEditorDebug!.getScale() as { pixelsPerMm: number }).pixelsPerMm;
    return (window.__rfEditorDebug!.getShapes() as unknown as W[])
      .filter((s) => s.type === 'wall')
      .map((w) => ({ id: w.id, dy: Math.round((w.coordinates.y2 - w.coordinates.y1) / k), dx: Math.round((w.coordinates.x2 - w.coordinates.x1) / k) }));
  });

test('en vägg som står lite snett: Rätta ställer den rak, en väggbit som sticker ut tas bort, Ångra tar tillbaka', async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openDemoPlanner(page, { blank: true });
  const ids = await page.evaluate(() => {
    const dbg = window.__rfEditorDebug!;
    const k = (dbg.getScale() as { pixelsPerMm: number }).pixelsPerMm;
    const p = (x: number, y: number) => ({ x: (2000 + x) * k, y: (2000 + y) * k });
    // A room 4 × 3 m whose top wall drops 60 mm over its length, as a read picture leaves it.
    const drawn = dbg.execute('wall.draw', { points: [p(0, 0), p(4000, 60), p(4000, 3000), p(0, 3000), p(0, 0)], thicknessMM: 100 }) as { id: string }[];
    const [stub] = dbg.execute('wall.draw', { points: [p(2000, 3000), p(2000, 2866)], thicknessMM: 100 }) as { id: string }[];
    return { top: drawn[0].id, stub: stub.id };
  });

  const review = page.getByTestId('plan-review');
  await expect(review).toBeVisible({ timeout: 15000 });
  await review.getByTestId('plan-review-toggle').click();
  const slant = review.getByTestId('plan-review-item').filter({ hasText: 'lite snett' });
  await expect(slant).toHaveCount(1);
  await slant.getByTestId('plan-review-fix').click();
  await expect(page.getByText(/rak nu/)).toBeVisible();
  const top = (await walls(page)).find((w) => w.id === ids.top)!;
  expect(top.dy).toBe(0);
  await expect(review.getByTestId('plan-review-item').filter({ hasText: 'lite snett' })).toHaveCount(0);

  const stub = review.getByTestId('plan-review-item').filter({ hasText: 'kort väggbit' });
  await expect(stub).toHaveCount(1);
  await stub.getByTestId('plan-review-fix').click();
  await expect(page.getByText('Väggbiten är borta')).toBeVisible();
  expect((await walls(page)).some((w) => w.id === ids.stub)).toBe(false);
  await page.locator('[data-sonner-toast]').filter({ hasText: 'Väggbiten' }).getByRole('button', { name: 'Ångra' }).click();
  await expect.poll(async () => (await walls(page)).some((w) => w.id === ids.stub)).toBe(true);
});
