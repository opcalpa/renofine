/**
 * A passage (an opening without a door) shows in the wall view as a hole to the floor with its width and height.
 * Gotlandsgatan, Carl 14 dec: the kitchen's wall view showed a whole wall where one walks through to the hall.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test('väggvyn visar en öppning utan dörr som ett hål med sina mått', async ({ page }) => {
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
  await expect(naming).toBeVisible();
  await naming.getByPlaceholder(/Vardagsrum/).fill('Kök');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();

  const south = await page.evaluate((c) => window.__rfEditorDebug!.getShapes().find((s) => s.type === 'wall' && Math.abs((s.coordinates as { y1: number }).y1 - (c.y + 200)) < 0.5)!.id, c);
  const onWall = await page.evaluate((wallId) => {
    const d = window.__rfEditorDebug!;
    const w = d.getShapes().find((s) => s.id === wallId)!;
    const l = w.coordinates as { x1: number; y1: number; x2: number; y2: number };
    const t = l.x1 < l.x2 ? 0.25 : 0.75;
    d.execute('opening.add', { wallId, t, kind: 'passage', widthMM: 1600 });
    // Double-click the wall away from the passage.
    const at = { x: l.x1 + (l.x2 - l.x1) * (1 - t), y: l.y1 };
    const v = d.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + at.x * v.zoom + v.panX, y: r.top + at.y * v.zoom + v.panY };
  }, south);
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'opening' && s.openingKind === 'passage').length)).toBe(1);

  await page.evaluate(() => { (window as unknown as { __keepDbg: unknown }).__keepDbg = window.__rfEditorDebug; });
  await page.mouse.dblclick(onWall.x, onWall.y);
  await page.getByTestId('wall-details-show-elevation').click();
  await expect(page.locator('[data-elevation-objects]')).toBeVisible();

  const passageBox = () =>
    page.evaluate(() => {
      type N = { getClientRect: () => { width: number; height: number }; getClassName: () => string; name: () => string };
      const stages = (window as unknown as { Konva: { stages: { find: (f: (n: N) => boolean) => N[] }[] } }).Konva.stages;
      for (const st of stages) {
        const rects = st.find((n) => n.getClassName() === 'Rect' && n.name() === 'elevation-passage');
        if (rects.length) return rects[0].getClientRect();
      }
      return null;
    });
  await expect.poll(async () => (await passageBox()) !== null).toBe(true);
  const box = (await passageBox())!;
  // 2 100 tall on 1 600 wide, as a door without a leaf.
  expect(box.height / box.width).toBeCloseTo(2100 / 1600, 1);
});
