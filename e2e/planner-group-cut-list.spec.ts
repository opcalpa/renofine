/**
 * Platsbyggt (site-built-shelf-as-one-object, steg 1): egna skivor grupperade
 * till "Ekhylla" visar gruppens namn, yttermått och en kaplista med lika
 * skivor räknade, att kopiera.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test('grupp av egna skivor: namn, yttermått och kaplista i panelen', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  // Two sides and two shelves of a 1 200 wide, 300 deep, 2 000 high shelf (mm → world at 0.1).
  const ids = await page.evaluate((c) => {
    const d = window.__rfEditorDebug!;
    const parts = [
      { x: -58.9, w: 22, h: 2000, b: 0 },
      { x: 58.9, w: 22, h: 2000, b: 0 },
      { x: 0, w: 1156, h: 22, b: 0 },
      { x: 0, w: 1156, h: 22, b: 1000 },
    ];
    const out: string[] = [];
    for (const p of parts) {
      const s = d.execute('object.place', { definitionId: 'custom_box', center: { x: c.x + p.x, y: c.y } }) as { id: string; metadata?: Record<string, unknown> };
      d.execute('shape.update', { id: s.id, updates: { metadata: { ...s.metadata, customWidthMM: p.w, customDepthMM: 300, elevationHeight: p.h, elevationBottom: p.b } } });
      out.push(s.id);
    }
    d.execute('selection.group', { ids: out, name: 'Ekhylla' });
    d.select(out);
    return out;
  }, c);
  expect(ids).toHaveLength(4);

  const onSide = await page.evaluate((c) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + (c.x - 58.9) * v.zoom + v.panX, y: r.top + c.y * v.zoom + v.panY };
  }, c);
  await page.mouse.dblclick(onSide.x, onSide.y);
  const panel = page.getByTestId('multi-details-panel');
  await expect(panel).toBeVisible();
  await expect(page.getByTestId('multi-details-title')).toHaveText('Ekhylla');
  await expect(page.getByTestId('row-group-outer-value')).toHaveText('1 200 × 300 × 2 000 mm');
  await expect(page.getByTestId('row-group-cut-list-value')).toHaveText('4 skivor');
  await page.getByTestId('row-group-cut-list-toggle').click();
  await expect(page.getByTestId('group-cut-list').locator('li')).toHaveText(['2 × 2 000 × 300 × 22 mm', '2 × 1 156 × 300 × 22 mm']);
  if (process.env.RF_SHOTS) await panel.screenshot({ path: `${process.env.RF_SHOTS}/group-cut-list.png` });
  await page.getByTestId('group-cut-list-copy').click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText().then((s) => s.replace(/\u00a0/g, ' ')))).toBe('Ekhylla\nYttermått 1 200 × 300 × 2 000 mm\n2 × 2 000 × 300 × 22 mm\n2 × 1 156 × 300 × 22 mm');
});

// Beslut 2 dec: loose boards are as good as a möbel; several selected get their cut list without grouping.
test('lösa skivor: flera markerade får kaplistan utan att grupperas', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  await page.evaluate((c) => {
    const d = window.__rfEditorDebug!;
    const out: string[] = [];
    for (const x of [-58.9, 58.9, 0]) {
      const s = d.execute('object.place', { definitionId: 'custom_box', center: { x: c.x + x, y: c.y } }) as { id: string; metadata?: Record<string, unknown> };
      const w = x === 0 ? 1156 : 22;
      d.execute('shape.update', { id: s.id, updates: { metadata: { ...s.metadata, customWidthMM: w, customDepthMM: 300, elevationHeight: x === 0 ? 22 : 2000, elevationBottom: 0 } } });
      out.push(s.id);
    }
    d.select(out);
  }, c);
  await page.getByTestId('open-multi-details').click();
  await expect(page.getByTestId('multi-details-panel')).toBeVisible();
  await expect(page.getByTestId('row-group-cut-list-value')).toHaveText('3 skivor');
  await page.getByTestId('row-group-cut-list-toggle').click();
  await expect(page.getByTestId('group-cut-list').locator('li')).toHaveText(['2 × 2 000 × 300 × 22 mm', '1 × 1 156 × 300 × 22 mm']);
});
