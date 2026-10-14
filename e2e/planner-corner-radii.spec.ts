/**
 * Rundade hörn på ett eget objekt (rounded-corners-on-polygons): Objektdetaljer →
 * Rundade hörn, välj två hörn, radie 200. Planen ritar bågen, ett ångra tar den bort.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test('eget objekt: två hörn rundas med 200 mm, planen ritar bågen, ångra', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  const id = await page.evaluate((c) => {
    const d = window.__rfEditorDebug!;
    const s = d.execute('object.place', { definitionId: 'custom_box', center: c }) as { id: string; metadata?: Record<string, unknown> };
    d.execute('shape.update', { id: s.id, updates: { metadata: { ...s.metadata, customWidthMM: 1200, customDepthMM: 400 } } });
    return s.id;
  }, c);
  const radii = () =>
    page.evaluate((id) => ((window.__rfEditorDebug!.getShapes().find((s) => s.id === id) as { metadata?: { cornerRadiiMM?: number[] } }).metadata?.cornerRadiiMM ?? null), id);

  const at = await page.evaluate((c) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + c.x * v.zoom + v.panX, y: r.top + c.y * v.zoom + v.panY };
  }, c);
  await page.mouse.dblclick(at.x, at.y);
  await expect(page.getByTestId('object-details-panel')).toBeVisible();
  await expect(page.getByTestId('row-object-corners-value')).toHaveText('inga');
  await page.getByTestId('row-object-corners-toggle').click();
  // Start: all four picked. Unpick the left two.
  await page.getByTestId('corner-radii-corner-0').click();
  await page.getByTestId('corner-radii-corner-3').click();
  await page.getByTestId('corner-radii-radius').fill('200');
  await page.getByTestId('corner-radii-radius').press('Enter');
  await expect.poll(radii).toEqual([0, 200, 200, 0]);
  await expect(page.getByTestId('row-object-corners-value')).toHaveText('2 hörn · r 200 mm');
  // The plan's outline is now the arc: more than four points.
  await expect
    .poll(() =>
      page.evaluate((id) => {
        type N = { attrs: { name?: string; points?: number[] }; getClassName: () => string };
        for (const st of (window as unknown as { Konva: { stages: { find: (f: (n: N) => boolean) => N[] }[] } }).Konva.stages) {
          const line = st.find((n) => n.attrs.name === id && n.getClassName() === 'Line')[0];
          if (line) return (line.attrs.points?.length ?? 0) / 2;
        }
        return 0;
      }, id)
    )
    .toBeGreaterThan(10);
  if (process.env.RF_SHOTS) await page.screenshot({ path: `${process.env.RF_SHOTS}/corner-radii.png` });
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(radii).toBeNull();
});
