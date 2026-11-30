/**
 * A corner keeps the shape (beslut 27 nov: "sidans handtag ändrar ett mått, hörnets håller formen"; Carl 30 nov:
 * "skulle jag inte kunna dra i hörnen för att minska objektets storlek?"): a free table dragged by its corner gets
 * smaller in both measures alike, the opposite corner still.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test('ett bord som dras i hörnet blir mindre åt båda hållen, i samma form', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  await page.evaluate((c) => {
    const v = window.__rfEditorDebug!.getView();
    const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
    const rect = container.getBoundingClientRect();
    const dt = new DataTransfer();
    dt.setData('application/x-renofine-object', 'furniture_dining_table');
    const at = { clientX: rect.left + c.x * v.zoom + v.panX, clientY: rect.top + c.y * v.zoom + v.panY };
    for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
  }, c);
  type Meta = { customWidthMM?: number; customDepthMM?: number };
  const table = await page.evaluate(() => (window.__rfEditorDebug!.getShapes() as unknown as { id: string; metadata?: { unifiedObjectId?: string } }[]).find((s) => s.metadata?.unifiedObjectId === 'furniture_dining_table')!.id);
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), table);
  const size = () => page.evaluate((id) => {
    const s = (window.__rfEditorDebug!.getShapes() as unknown as { id: string; metadata?: Meta }[]).find((x) => x.id === id)!;
    return s.metadata ?? {};
  }, table);
  // The corner grip on screen.
  const grip = async () => {
    await expect.poll(() => page.evaluate((id) => {
      const stage = (window as unknown as { Konva: { stages: { find: (f: (n: { name: () => string }) => boolean) => unknown[] }[] } }).Konva.stages[0];
      return stage.find((n) => n.name() === `objresize:${id}:front-right`).length;
    }, table)).toBe(1);
    return page.evaluate((id) => {
      const stage = (window as unknown as { Konva: { stages: { container: () => HTMLElement; find: (f: (n: { name: () => string }) => boolean) => { getClientRect: () => { x: number; y: number; width: number; height: number } }[] }[] } }).Konva.stages[0];
      const r = stage.find((n) => n.name() === `objresize:${id}:front-right`)[0].getClientRect();
      const box = stage.container().getBoundingClientRect();
      return { x: box.left + r.x + r.width / 2, y: box.top + r.y + r.height / 2 };
    }, table);
  };
  const before = await size();
  const g = await grip();
  await page.mouse.move(g.x, g.y);
  await page.mouse.down();
  await page.mouse.move(g.x - 40, g.y - 30, { steps: 10 });
  await page.mouse.up();
  const after = await size();
  // The catalog's 1400 × 900 unless the drop gave it its own size.
  const w0 = before.customWidthMM ?? 1400, d0 = before.customDepthMM ?? 900;
  const w1 = after.customWidthMM!, d1 = after.customDepthMM!;
  expect(w1).toBeLessThan(w0);
  expect(d1).toBeLessThan(d0);
  expect(Math.abs(w1 / d1 - w0 / d0)).toBeLessThan(0.02);
});
