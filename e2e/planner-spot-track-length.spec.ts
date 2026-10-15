/**
 * A spot track is long and thin (1 200 × 60 mm): its length grips must show
 * even though its depth is a few pixels on screen, and dragging one makes
 * the track longer, the spots following at their spacing (Carl 2026-10-15).
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test('the spot track gets its length grips, and dragging one lengthens it', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const id = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    const c = { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
    return (window.__rfEditorDebug!.execute('object.place', { definitionId: 'spot_track', center: c }) as { id: string }).id;
  });
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), id);
  const grips = await page.evaluate((id) => {
    type N = { attrs: { name?: string }; getClientRect: () => { x: number; y: number; width: number; height: number } };
    const st = (window as unknown as { Konva: { stages: { find: (f: (n: N) => boolean) => N[]; container: () => HTMLElement }[] } }).Konva.stages[0];
    const box = st.container().getBoundingClientRect();
    return Object.fromEntries(
      st.find((n) => (n.attrs.name ?? '').startsWith(`objresize:${id}:`)).map((n) => {
        const r = n.getClientRect();
        return [n.attrs.name!.split(':')[2], { x: box.left + r.x + r.width / 2, y: box.top + r.y + r.height / 2 }];
      })
    );
  }, id);
  expect(Object.keys(grips).sort()).toEqual(['left', 'right']);

  const width = () =>
    page.evaluate((id) => {
      const s = window.__rfEditorDebug!.getShapes().find((x) => x.id === id) as unknown as { metadata?: { customWidthMM?: number } };
      return s.metadata?.customWidthMM ?? 1200;
    }, id);
  const zoom = await page.evaluate(() => window.__rfEditorDebug!.getView().zoom);
  await page.mouse.move(grips.right.x, grips.right.y);
  await page.mouse.down();
  expect(await width()).toBe(1200);
  for (let i = 1; i <= 6; i++) await page.mouse.move(grips.right.x + (60 * zoom * i) / 6, grips.right.y);
  await page.mouse.up();
  // 600 mm dragged on the right end: the track is that much longer.
  expect(await width()).toBeGreaterThan(1700);
});
