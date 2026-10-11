/**
 * Escape in the wall view puts the cursor back: an armed opening (or object)
 * is dropped on the first press, the wall view closes on the next.
 *
 * Two Escape listeners share window; one used to swallow the key with
 * preventDefault, so whether a press disarmed depended on which listener React
 * had registered last (Carl 2026-10-11: "saknar att kunna trycka esc").
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test('Esc i väggvyn släpper det valda, nästa Esc stänger väggvyn', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - 250, y: c.y - 200 }, { x: c.x + 250, y: c.y - 200 }, { x: c.x + 250, y: c.y + 200 }, { x: c.x - 250, y: c.y + 200 }, { x: c.x - 250, y: c.y - 200 }],
      thicknessMM: 120,
    });
  }, c);
  const naming = page.getByRole('dialog');
  await expect(naming).toBeVisible();
  await naming.getByPlaceholder(/Vardagsrum/).fill('Kök');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();

  const onWall = await page.evaluate((c) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + (c.x + 100) * v.zoom + v.panX, y: r.top + (c.y + 200) * v.zoom + v.panY };
  }, c);
  await page.mouse.dblclick(onWall.x, onWall.y);
  await page.getByTestId('wall-details-show-elevation').click();
  const wallView = page.locator('[data-elevation-objects]');
  await expect(wallView).toBeVisible();

  const openingTool = page.getByTestId('elevation-tool-opening');
  // Several rounds: the old bug depended on listener order, which shifts as
  // the view re-renders between presses.
  for (let round = 0; round < 3; round++) {
    await openingTool.click();
    await page.getByRole('button', { name: 'Fönster' }).click();
    await expect(openingTool).toHaveClass(/bg-primary/);
    // The menu must be gone first (it stays mounted while it animates out), or
    // Escape (rightly) closes the menu instead.
    await expect(page.getByRole('dialog').filter({ hasText: 'Skjutdörr' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(openingTool).not.toHaveClass(/bg-primary/);
    await expect(wallView).toBeVisible();
  }

  await page.keyboard.press('Escape');
  await expect(wallView).toBeHidden();
});
