/**
 * A locked drawing under the plan: one click on it shows its row (opacity,
 * Rita av, Sätt skalan, Lås upp) without unlocking first; a drag over it still
 * draws a marquee, and it never moves while locked. Carl 16 okt: "Lås upp
 * bild" down in the right corner was hard to find.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

test('ett klick på den låsta ritningen visar dess rad, ett drag ritar en ruta', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  await page.evaluate((url) => {
    const dbg = window.__rfEditorDebug!;
    dbg.setView({ zoom: 1, panX: 0, panY: 0 });
    (dbg.execute as (name: string, params: unknown) => void)('shape.add', {
      shape: { id: 'layer-1', type: 'image', coordinates: { x: 200, y: 150, width: 500, height: 350 }, imageUrl: url, imageOpacity: 0.4, locked: true, zIndex: -200, name: 'ritning.png' },
    });
  }, PIXEL);
  const canvas = await page.getByTestId('editor-v2-canvas').boundingBox();
  const at = (x: number, y: number) => ({ x: canvas!.x + x, y: canvas!.y + y });

  const p = at(450, 320);
  await page.mouse.click(p.x, p.y);
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug!.getSelection())).toEqual(['layer-1']);
  const bar = page.getByTestId('selection-toolbar');
  await expect(bar.getByTestId('image-opacity')).toBeVisible();
  await expect(bar.getByTestId('image-lock-toggle')).toHaveText('Lås upp');
  await expect(bar.getByTestId('image-width')).toHaveCount(0);
  if (process.env.RF_SHOTS) await page.screenshot({ path: `${process.env.RF_SHOTS}/locked-layer-row.png` });

  // A drag over it is a marquee: the drawing is not dragged along.
  await page.mouse.click(at(900, 600).x, at(900, 600).y);
  const from = at(300, 200), to = at(600, 450);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await page.mouse.up();
  const c = await page.evaluate(() => window.__rfEditorDebug!.getShapes().find((s) => s.id === 'layer-1')!.coordinates as { x: number; y: number });
  expect(c).toMatchObject({ x: 200, y: 150 });
  expect(await page.evaluate(() => window.__rfEditorDebug!.getSelection())).not.toContain('layer-1');

  // Unlocking from its row: then it can be sized.
  await page.mouse.click(p.x, p.y);
  await bar.getByTestId('image-lock-toggle').click();
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug!.getShapes().find((s) => s.id === 'layer-1')!.locked)).toBe(false);
  await expect(bar.getByTestId('image-lock-toggle')).toHaveText('Lås fast');
  await expect(bar.getByTestId('image-width')).toBeVisible();

  // Over the plan (Carl 12 dec): half see-through and no longer caught by a click, which goes to what lies under it.
  await bar.getByTestId('image-on-top-toggle').click();
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug!.getShapes().find((s) => s.id === 'layer-1')!.imageOnTop)).toBe(true);
  await expect(bar.getByTestId('image-on-top-toggle')).toHaveText('Lägg under planen');
  await page.mouse.click(at(900, 600).x, at(900, 600).y);
  await page.mouse.click(p.x, p.y);
  expect(await page.evaluate(() => window.__rfEditorDebug!.getSelection())).not.toContain('layer-1');
});
