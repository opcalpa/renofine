/**
 * A door taller than its wall (blind-3d-hall-findings F7, dom 6 dec): "Se över ritningen" says both heights and
 * offers Gör till öppning · Ta bort dörren · Höj väggen; Höj väggen raises it to the door, and the row is gone.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const SHOTS = process.env.RF_SHOTS;

test('en dörr högre än väggen: raden säger båda höjderna, Höj väggen höjer den till dörren', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  await page.evaluate(() => {
    const dbg = window.__rfEditorDebug!;
    const k = (dbg.getScale() as { pixelsPerMm: number }).pixelsPerMm;
    const p = (x: number, y: number) => ({ x: (2000 + x) * k, y: (2000 + y) * k });
    const [w] = dbg.execute('wall.draw', { points: [p(0, 0), p(4000, 0)], thicknessMM: 100 }) as { id: string }[];
    (window as unknown as { __w: string }).__w = w.id;
    dbg.execute('shapes.update', { label: 'Sänk', changes: [{ id: w.id, updates: { heightMM: 1100 } }] });
    dbg.execute('opening.add', { wallId: w.id, t: 0.5, kind: 'door', widthMM: 900 });
  });

  const review = page.getByTestId('plan-review');
  await review.getByTestId('plan-review-toggle').click();
  const row = review.locator('[data-testid="plan-review-item"][data-kind="openingAboveWall"]');
  await expect(row).toContainText(/Dörren är 2\s100 mm hög, väggen bara 1\s100 mm/);
  await expect(row.getByTestId('plan-review-choice')).toHaveText(['Gör till öppning', 'Ta bort dörren', /Höj väggen till 2\s100 mm/]);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/door-above-wall.png` });

  await row.getByTestId('plan-review-choice').last().click();
  await expect
    .poll(() => page.evaluate(() => window.__rfEditorDebug!.getShapes().find((s) => s.id === (window as unknown as { __w: string }).__w)?.heightMM))
    .toBe(2100);
  await expect(review.locator('[data-kind="openingAboveWall"]')).toHaveCount(0);
});
