/**
 * Klistra in visar kopian (Cowork varv 5, F413): the copy of a room lands beside the original, and when
 * that is outside the view the plan pans (never zooms) so the copy shows. Without it the original stayed
 * alone in view and the copy read as one lying on top of it.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test('ett rum som klistras in bredvid, utanför bilden: planen panorerar så kopian syns, zoomen står kvar', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  await page.evaluate(() => {
    const d = window.__rfEditorDebug!;
    const k = (d as unknown as { getScale: () => { pixelsPerMm: number } }).getScale().pixelsPerMm;
    const p = (x: number, y: number) => ({ x: (2000 + x) * k, y: (2000 + y) * k });
    d.execute('wall.draw', { points: [p(0, 0), p(2900, 0), p(2900, 1900), p(0, 1900), p(0, 0)], thicknessMM: 150 });
  });
  const naming = page.getByRole('dialog');
  await naming.getByRole('button', { name: /Behåll/ }).first().click();
  await expect(naming).toBeHidden();
  // Zoomed in on the room so the space beside it is out of view.
  await page.evaluate(() => {
    const d = window.__rfEditorDebug!;
    const k = (d as unknown as { getScale: () => { pixelsPerMm: number } }).getScale().pixelsPerMm;
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    const zoom = (r.width * 0.8) / (3100 * k);
    d.setView({ zoom, panX: r.width / 2 - 3450 * k * zoom, panY: r.height / 2 - 2950 * k * zoom });
    d.select!(d.getShapes().filter((s) => s.type === 'room').map((s) => s.id));
  });
  const zoomBefore = await page.evaluate(() => (window.__rfEditorDebug as unknown as { getView: () => { zoom: number } }).getView().zoom);
  await page.keyboard.press('Meta+c');
  await page.keyboard.press('Meta+v');
  const copyInView = () =>
    page.evaluate(() => {
      const d = window.__rfEditorDebug as unknown as { getShapes: () => { id: string; type: string; coordinates: { points?: { x: number; y: number }[] } }[]; getSelection: () => string[]; getView: () => { zoom: number; panX: number; panY: number } };
      const v = d.getView();
      const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
      const sel = new Set(d.getSelection());
      const room = d.getShapes().find((s) => s.type === 'room' && sel.has(s.id));
      const pts = room?.coordinates.points ?? [];
      return pts.length > 0 && pts.every((q) => q.x * v.zoom + v.panX >= 0 && q.x * v.zoom + v.panX <= r.width && q.y * v.zoom + v.panY >= 0 && q.y * v.zoom + v.panY <= r.height);
    });
  await expect.poll(copyInView).toBe(true);
  const zoomAfter = await page.evaluate(() => (window.__rfEditorDebug as unknown as { getView: () => { zoom: number } }).getView().zoom);
  expect(zoomAfter).toBeCloseTo(zoomBefore, 5);
});
