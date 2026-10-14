/**
 * Glasvägg (wall-niche-and-glass): Väggdetaljer → Sort → Glasvägg. The plan
 * draws the wall as a pale pane with a centre hairline, the wall view draws
 * the glass mark, and Vägg turns it back. One undo step each.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const SHOTS = process.env.RF_SHOTS;
const konvaHas = (page: import('@playwright/test').Page, name: string) =>
  page.evaluate(
    (name) =>
      (window as unknown as { Konva: { stages: { findOne: (f: (n: { attrs: { name?: string } }) => boolean) => unknown }[] } }).Konva.stages.some(
        (st) => !!st.findOne((n) => n.attrs.name === name)
      ),
    name
  );

test('glasvägg: välj i Väggdetaljer, planen och väggvyn ritar glas, ångra', async ({ page }) => {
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
  const south = await page.evaluate((c) => window.__rfEditorDebug!.getShapes().find((s) => s.type === 'wall' && Math.abs((s.coordinates as { y1: number }).y1 - (c.y + 200)) < 0.5)!.id, c);
  const materialOf = () =>
    page.evaluate((id) => {
      const d = (window as unknown as { __keepDbg?: typeof window.__rfEditorDebug }).__keepDbg ?? window.__rfEditorDebug;
      return (d!.getShapes().find((s) => s.id === id) as { material?: string }).material ?? null;
    }, south);

  const at = await page.evaluate((c) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + c.x * v.zoom + v.panX, y: r.top + (c.y + 200) * v.zoom + v.panY };
  }, c);
  await page.mouse.dblclick(at.x, at.y);
  const panel = page.getByTestId('wall-details-panel');
  await expect(panel).toBeVisible();
  await page.getByTestId('row-wall-construction-toggle').click();
  await expect(page.getByTestId('wall-kind-solid')).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('wall-kind-glass').click();
  await expect.poll(materialOf).toBe('Glas');
  await expect(page.getByTestId('row-wall-construction-value')).toContainText('Glas');
  await expect(page.getByTestId('wall-kind-glass')).toHaveAttribute('aria-checked', 'true');
  if (SHOTS) {
    await panel.locator('header').click();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${SHOTS}/glass-plan.png` });
    await page.mouse.dblclick(at.x, at.y);
  }

  await page.evaluate(() => { (window as unknown as { __keepDbg: unknown }).__keepDbg = window.__rfEditorDebug; });
  await page.getByTestId('wall-details-show-elevation').click();
  await expect(page.locator('[data-elevation-objects]')).toBeVisible();
  await expect.poll(() => konvaHas(page, 'elevation-glass')).toBe(true);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/glass-elevation.png` });
  await page.keyboard.press('Escape');

  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(materialOf).toBeNull();
});
