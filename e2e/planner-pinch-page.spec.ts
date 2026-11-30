/**
 * A pinch inside the planner never zooms the page (Carl 30 nov: a pinch over a label zoomed the whole tool, toolbar
 * and all, with no way back in sight). Chrome sends a trackpad pinch as a wheel event with ctrlKey; over the drawing
 * the canvas still zooms the plan.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test('ett nyp över en panel zoomar inte sidan, ett nyp över ritningen zoomar ritningen', async ({ page }) => {
  await openDemoPlanner(page);
  const pinchAt = (selector: string) =>
    page.evaluate((selector) => {
      const el = document.querySelector(selector)!;
      const r = el.getBoundingClientRect();
      const ev = new WheelEvent('wheel', { bubbles: true, cancelable: true, ctrlKey: true, deltaY: -40, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 });
      el.dispatchEvent(ev);
      return ev.defaultPrevented;
    }, selector);
  // Over the toolbar: the page's own zoom is stopped.
  expect(await pinchAt('[data-testid="legend-dock"], header, nav')).toBe(true);
  // Over the drawing: the plan zooms.
  const before = await page.evaluate(() => window.__rfEditorDebug!.getView().zoom);
  await page.mouse.move(640, 400);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -200);
  await page.keyboard.up('Control');
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug!.getView().zoom)).not.toBe(before);
});
