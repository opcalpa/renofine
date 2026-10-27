/**
 * Städa efter importen (Carl 2026-10-27): a corner an import left a few
 * degrees crooked is pulled straight by holding Shift while dragging it,
 * the same key that keeps a new wall straight while drawing.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

type Line = { id: string; type: string; coordinates: { x1: number; y1: number; x2: number; y2: number } };

test('Shift-drag på ett snett hörn rätar båda väggarna', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  // The north-east corner sits far enough out that both its walls run 8–9° off, past the plain drag's 7° snap.
  const crooked = { x: c.x + 320, y: c.y - 290 };
  await page.evaluate(({ c, crooked }) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - 250, y: c.y - 200 }, crooked, { x: c.x + 250, y: c.y + 200 }, { x: c.x - 250, y: c.y + 200 }, { x: c.x - 250, y: c.y - 200 }],
      thicknessMM: 120,
    });
  }, { c, crooked });
  const naming = page.getByRole('dialog');
  await expect(naming).toBeVisible();
  await naming.getByPlaceholder(/Vardagsrum/).fill('Rum');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();

  const walls = () => page.evaluate(() => (window.__rfEditorDebug!.getShapes() as unknown as Line[]).filter((s) => s.type === 'wall'));
  const wallIds = (await walls()).map((w) => w.id);
  await page.evaluate((ids) => window.__rfEditorDebug!.select([ids[0]]), wallIds);

  const screen = await page.evaluate((p) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: r.left + p.x * v.zoom + v.panX, y: r.top + p.y * v.zoom + v.panY };
  }, crooked);
  await page.keyboard.down('Shift');
  await page.mouse.move(screen.x, screen.y);
  await page.mouse.down();
  await page.mouse.move(screen.x - 4, screen.y + 4, { steps: 4 });
  await page.mouse.move(screen.x - 6, screen.y + 6, { steps: 4 });
  // While the corner is held: one dashed lock per wall, each saying "rak", so it reads what is straightened.
  await expect
    .poll(() =>
      page.evaluate(() =>
        (window as unknown as { Konva: { stages: { find: (s: string) => { text: () => string }[] }[] } }).Konva.stages.flatMap((st) => st.find('.snap-lock-label').map((n) => n.text()))
      )
    )
    .toEqual(['rak', 'rak']);
  if (process.env.RF_SHOTS) await page.screenshot({ path: `${process.env.RF_SHOTS}/shift-lock-guides.png` });
  await page.mouse.up();
  await page.keyboard.up('Shift');

  // Every wall now runs square: no wall is off 0/90° by more than a hair.
  await expect.poll(async () => {
    const ws = await walls();
    return ws.every((w) => Math.abs(w.coordinates.x1 - w.coordinates.x2) < 0.01 || Math.abs(w.coordinates.y1 - w.coordinates.y2) < 0.01);
  }).toBe(true);
});
