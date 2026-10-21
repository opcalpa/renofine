/**
 * Se över ritningen (plan-review-after-tool-updates-2026-10-21): a plan with a corner that does
 * not quite meet says so in the legend dock, Rätta closes it as one Ångra step, Ångra brings the
 * line back, and nothing is righted before the person asks.
 */
import { test, expect, type Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const SHOTS = process.env.RF_SHOTS;

const rooms = (page: Page) => page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'room' && !s.metadata?.detached).length);
const firstWallStartMm = (page: Page) =>
  page.evaluate(() => {
    const s = window.__rfEditorDebug!.getScale() as { pixelsPerMm: number };
    const w = window.__rfEditorDebug!.getShapes().find((x) => x.id === (window as unknown as { __reviewWall: string }).__reviewWall);
    return Math.round((w!.coordinates as { x1: number }).x1 / s.pixelsPerMm);
  });

/** A 4 × 3 m box of four walls whose first corner stops `gapMm` short. */
async function drawOpenBox(page: Page, gapMm: number) {
  await openDemoPlanner(page, { blank: true });
  await page.evaluate((gapMm) => {
    const dbg = window.__rfEditorDebug!;
    const k = (dbg.getScale() as { pixelsPerMm: number }).pixelsPerMm;
    const p = (x: number, y: number) => ({ x: (2000 + x) * k, y: (2000 + y) * k });
    const [first] = dbg.execute('wall.draw', { points: [p(gapMm, 0), p(4000, 0)], thicknessMM: 120 }) as { id: string }[];
    (window as unknown as { __reviewWall: string }).__reviewWall = first.id;
    dbg.execute('wall.draw', { points: [p(4000, 0), p(4000, 3000)], thicknessMM: 120 });
    dbg.execute('wall.draw', { points: [p(4000, 3000), p(0, 3000)], thicknessMM: 120 });
    dbg.execute('wall.draw', { points: [p(0, 3000), p(0, 0)], thicknessMM: 120 });
  }, gapMm);
}

test('ett hörn som inte riktigt sluter: raden säger 1 sak, Rätta sluter det, Ångra tar tillbaka det', async ({ page }) => {
  await drawOpenBox(page, 100);
  // Nothing righted on its own: the corner is still open, no room yet.
  expect(await firstWallStartMm(page)).toBe(2100);
  expect(await rooms(page)).toBe(0);

  const review = page.getByTestId('plan-review');
  await expect(review.getByTestId('plan-review-count')).toHaveText('1 sak att se över');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/plan-review-closed.png` });
  await review.getByTestId('plan-review-toggle').click();
  await expect(review.getByTestId('plan-review-item')).toHaveCount(1);
  await expect(review.getByTestId('plan-review-item')).toContainText('100 mm glapp');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/plan-review-open.png` });

  await review.getByTestId('plan-review-show').click();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/plan-review-shown.png` });
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug!.getSelection?.().length ?? 0)).toBe(2);

  await review.getByTestId('plan-review-fix').click();
  await expect(page.getByTestId('plan-review')).toHaveCount(0);
  expect(await firstWallStartMm(page)).toBe(2000);
  await expect.poll(() => rooms(page)).toBe(1);
  await expect(page.getByText('Hörnet är slutet')).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/plan-review-fixed.png` });

  // The closed corner made a room: naming it is a step of its own, and the toast's Ångra still takes the corner back (blind review 21 okt).
  const naming = page.getByRole('dialog');
  await expect(naming).toBeVisible();
  await naming.getByRole('button', { name: /Behåll/ }).first().click();
  await expect(naming).toBeHidden();
  await page.locator('[data-sonner-toast]').getByRole('button', { name: 'Ångra' }).first().click();
  await expect(page.getByTestId('plan-review-count')).toHaveText('1 sak att se över');
  expect(await firstWallStartMm(page)).toBe(2100);
  await expect.poll(() => rooms(page)).toBe(0);
});

test('Låt vara tar bort raden för den här ritningen, och Ångra i toasten visar den igen', async ({ page }) => {
  await drawOpenBox(page, 100);
  const review = page.getByTestId('plan-review');
  await review.getByTestId('plan-review-toggle').click();
  await review.getByTestId('plan-review-dismiss').click();
  await expect(page.getByTestId('plan-review')).toHaveCount(0);
  expect(await firstWallStartMm(page)).toBe(2100);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/plan-review-dismissed.png` });
  // Changed one's mind: Ångra in the toast lists it again.
  await page.locator('[data-sonner-toast]').getByRole('button', { name: 'Ångra' }).first().click();
  await expect(page.getByTestId('plan-review-count')).toHaveText('1 sak att se över');
});

test('ett hörn som redan sluter ger ingen rad', async ({ page }) => {
  await drawOpenBox(page, 0);
  await expect.poll(() => rooms(page)).toBe(1);
  await expect(page.getByTestId('plan-review')).toHaveCount(0);
});
