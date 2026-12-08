/**
 * Karm och foder (domen 8 dec § 3): en dörr har 56 mm slät foder som förval; 69 i raden frågar "Samma foder på 1
 * andra dörrar?", och Ja ger den andra dörren samma.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test('foder: förval 56 slät, 69 på en dörr frågar om den andra, Ja ger samma', async ({ page }) => {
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
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Hall');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();

  const south = await page.evaluate((c) => window.__rfEditorDebug!.getShapes().find((s) => s.type === 'wall' && Math.abs((s.coordinates as { y1: number }).y1 - (c.y + 200)) < 0.5)!.id, c);
  const at = await page.evaluate((wallId) => {
    const w = window.__rfEditorDebug!.getShapes().find((s) => s.id === wallId)!;
    const l = w.coordinates as { x1: number; y1: number; x2: number; y2: number };
    const t = l.x1 < l.x2 ? 0.25 : 0.75;
    window.__rfEditorDebug!.execute('opening.add', { wallId, t, kind: 'door', widthMM: 825 });
    window.__rfEditorDebug!.execute('opening.add', { wallId, t: 1 - t, kind: 'door', widthMM: 825 });
    return { x: l.x1 + (l.x2 - l.x1) * t, y: l.y1 };
  }, south);
  const onDoor = await page.evaluate((at) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + at.x * v.zoom + v.panX, y: r.top + at.y * v.zoom + v.panY };
  }, at);
  await expect.poll(async () => {
    await page.mouse.dblclick(onDoor.x, onDoor.y);
    return page.getByTestId('opening-details-panel').isVisible();
  }).toBe(true);

  await expect(page.getByTestId('row-opening-trim-value')).toHaveText('Foder 56 mm slät · vit');
  await page.getByTestId('row-opening-trim-toggle').click();
  await page.getByTestId('trim-width-69').click();
  const offer = page.getByTestId('sibling-offer');
  await expect(offer).toContainText('Samma foder på 1 andra dörrar?');
  await page.getByTestId('sibling-offer-yes').click();
  const widths = () =>
    page.evaluate(() =>
      window.__rfEditorDebug!.getShapes()
        .filter((s) => s.type === 'opening')
        .map((s) => ((s.metadata as { trim?: { widthMM: number } } | undefined)?.trim?.widthMM ?? null)),
    );
  await expect.poll(widths).toEqual([69, 69]);
  await expect(page.getByTestId('trim-length')).toContainText('m');
});
