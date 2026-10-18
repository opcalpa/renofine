/**
 * blind-review-drawing-basics-2026-10-16 punkt 3: the selection row never lies
 * on what is selected. Above it as before; below it when above would cover it
 * (a wall near the top edge of the canvas).
 */
import { test, expect, type Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

type Box = { x: number; y: number; width: number; height: number };
const overlaps = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** Draw one wall at a screen height and select it; returns the wall's box on screen. */
async function wallAt(page: Page, screenY: number): Promise<Box> {
  return page.evaluate((sy) => {
    const d = window.__rfEditorDebug!;
    const v = d.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    const y = (sy - v.panY) / v.zoom;
    const x1 = (r.width * 0.3 - v.panX) / v.zoom;
    const x2 = (r.width * 0.7 - v.panX) / v.zoom;
    const before = new Set(d.getShapes().map((s) => s.id));
    d.execute('wall.draw', { points: [{ x: x1, y }, { x: x2, y }], thicknessMM: 150 });
    const wall = d.getShapes().find((s) => s.type === 'wall' && !before.has(s.id))!;
    d.select([wall.id]);
    const half = 12;
    return { x: r.left + r.width * 0.3, y: r.top + sy - half, width: r.width * 0.4, height: half * 2 };
  }, screenY);
}

test('markeringsraden ligger ovanför en vägg mitt på ritytan och under en vägg vid överkanten, aldrig på den', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openDemoPlanner(page, { blank: true });
  const row = page.getByTestId('selection-toolbar');

  const middle = await wallAt(page, 400);
  await expect(row).toBeVisible();
  let box = (await row.boundingBox())!;
  expect(overlaps(box, middle), 'the row covers a wall in the middle').toBe(false);
  expect(box.y + box.height).toBeLessThanOrEqual(middle.y);

  await page.keyboard.press('Escape');
  const top = await wallAt(page, 40);
  await expect(row).toBeVisible();
  await expect.poll(async () => overlaps((await row.boundingBox())!, top), { message: 'the row covers a wall at the top edge' }).toBe(false);
  box = (await row.boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(top.y + top.height);
});

test('efter ett drag mäter raden om sig, så den inte ligger kvar över det som just flyttades', async ({ page }) => {
  // Blind review 19 okt S1: a floor corner dropped where the row was ended up under it until reselected.
  await page.setViewportSize({ width: 1280, height: 800 });
  await openDemoPlanner(page, { blank: true });
  const row = page.getByTestId('selection-toolbar');
  const wall = await wallAt(page, 400);
  await expect(row).toBeVisible();
  // A gesture hides the row; meanwhile the wall moves up to where the row stood.
  const moved = await page.evaluate(() => {
    const d = window.__rfEditorDebug!;
    const ui = d.getUi() as unknown as { setGestureActive: (a: boolean) => void };
    ui.setGestureActive(true);
    const v = d.getView();
    const id = d.getSelection()[0];
    const w = d.getShapes().find((s) => s.id === id)! as unknown as { coordinates: { x1: number; x2: number; y1: number } };
    const dy = (400 - 330) / v.zoom;
    d.execute('shape.update', { id, updates: { coordinates: { ...w.coordinates, y1: w.coordinates.y1 - dy, y2: w.coordinates.y1 - dy } } });
    return 70;
  });
  await page.evaluate(() => (window.__rfEditorDebug!.getUi() as unknown as { setGestureActive: (a: boolean) => void }).setGestureActive(false));
  await expect(row).toBeVisible();
  const now = { ...wall, y: wall.y - moved };
  await expect.poll(async () => overlaps((await row.boundingBox())!, now), { message: 'the row still lies where it was before the drag' }).toBe(false);
});
