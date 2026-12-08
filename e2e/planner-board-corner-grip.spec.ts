/**
 * Hörnets grepp (domen 8 dec § 5): en markerad skiva har ett litet grepp innanför varje hörn. Drag inåt rundar
 * hörnet (ett ångra-steg), ett klick på ett annat hörn öppnar Rundade hörn med det hörnet valt.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

type N = { attrs: { name?: string }; getClientRect: () => { x: number; y: number; width: number; height: number } };
const grip = (page: Page, name: string) =>
  page.evaluate((name) => {
    const st = (window as unknown as { Konva: { stages: { container: () => HTMLElement; find: (f: (n: N) => boolean) => N[] }[] } }).Konva.stages.find((s) => s.container().closest('[data-testid="editor-v2-canvas"]'))!;
    const n = st.find((n) => n.attrs.name === name)[0];
    if (!n) return null;
    const r = n.getClientRect(), box = st.container().getBoundingClientRect();
    return { x: box.left + r.x + r.width / 2, y: box.top + r.y + r.height / 2 };
  }, name);
const radii = (page: Page, id: string) =>
  page.evaluate((id) => (window.__rfEditorDebug!.getShapes().find((s) => s.id === id)?.metadata as { cornerRadiiMM?: number[] } | undefined)?.cornerRadiiMM ?? null, id);

test('skivans hörn: drag inåt rundar, ett ångra tar bort det, klick öppnar Rundade hörn för det hörnet', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  const id = await page.evaluate((c) => (window.__rfEditorDebug!.execute('object.place', { definitionId: 'custom_box', center: c, metadata: { customWidthMM: 1200, customDepthMM: 600 } }) as { id: string }).id, c);
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), id);

  await expect.poll(() => grip(page, `objcorner:${id}:0`)).not.toBeNull();
  const g0 = (await grip(page, `objcorner:${id}:0`))!;
  const g2 = (await grip(page, `objcorner:${id}:2`))!;
  // Toward the board's middle, along the corner's diagonal.
  const dx = (g2.x - g0.x) * 0.12, dy = (g2.y - g0.y) * 0.12;
  await page.mouse.move(g0.x, g0.y);
  await page.mouse.down();
  await page.mouse.move(g0.x + dx / 2, g0.y + dy / 2, { steps: 4 });
  await page.mouse.move(g0.x + dx, g0.y + dy, { steps: 4 });
  await page.mouse.up();
  const r = await radii(page, id);
  expect(r?.[0] ?? 0).toBeGreaterThan(0);
  expect(r?.[0] ?? 0).toBeLessThanOrEqual(300);
  expect((r?.[0] ?? 0) % 5).toBe(0);
  expect(r?.slice(1)).toEqual([0, 0, 0]);

  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z');
  await expect.poll(() => radii(page, id)).toBeNull();

  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), id);
  const g1 = await grip(page, `objcorner:${id}:1`);
  await page.mouse.click(g1!.x, g1!.y);
  await expect(page.getByTestId('row-object-corners-value')).toBeVisible();
  await page.getByTestId('object-details-panel').screenshot({ path: '/private/tmp/claude-501/s/580477124093/scratchpad/corner-panel.png' }).catch(() => undefined);
});
