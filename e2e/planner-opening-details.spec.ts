/**
 * Öppningsdetaljer: a window placed on a wall has a height and a sill, set
 * from a panel (plan or wall view) or by dragging its edges in the wall view.
 * The plan, the wall view and 3D read the same numbers; each change is one
 * undo step.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

type Meta = { heightMM?: number; sillHeightMM?: number; widthMM?: number };
const dbg = (page: Page) =>
  page.evaluate(() => {
    const d = ((window as unknown as { __keepDbg?: typeof window.__rfEditorDebug }).__keepDbg ?? window.__rfEditorDebug)!;
    const o = d.getShapes().find((s) => s.type === 'opening') as unknown as { openingKind?: string; metadata?: Meta } | undefined;
    return o ? { kind: o.openingKind ?? null, height: o.metadata?.heightMM ?? null, sill: o.metadata?.sillHeightMM ?? null, width: o.metadata?.widthMM ?? null } : null;
  });

test('fönster: höjd och bröstning från panelen och genom att dra i väggvyn, ett ångra-steg var', async ({ page }) => {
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
  // On the wall's left half: the demo's toasts stack bottom right and would catch the clicks.
  const at = await page.evaluate((wallId) => {
    const w = window.__rfEditorDebug!.getShapes().find((s) => s.id === wallId)!;
    const l = w.coordinates as { x1: number; y1: number; x2: number; y2: number };
    const t = l.x1 < l.x2 ? 0.25 : 0.75;
    window.__rfEditorDebug!.execute('opening.add', { wallId, t, kind: 'window', widthMM: 1200 });
    return { x: l.x1 + (l.x2 - l.x1) * t, y: l.y1 };
  }, south);
  await expect.poll(() => dbg(page)).toMatchObject({ kind: 'window' });

  // 1. Double-click the window in the plan: the panel shows the standard 1 200 on a 900 sill.
  const onWindow = await page.evaluate((at) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + at.x * v.zoom + v.panX, y: r.top + at.y * v.zoom + v.panY };
  }, at);
  // Konva redraws its hit map on the next frame: wait until the window is what is under the point.
  await expect
    .poll(() =>
      page.evaluate((p) => {
        const d = window.__rfEditorDebug!;
        const id = d.getShapes().find((s) => s.type === 'opening')!.id;
        type St = { container: () => HTMLElement; getIntersection: (pt: { x: number; y: number }) => { name: () => string; getParent: () => unknown } | null };
        const st = (window as unknown as { Konva: { stages: St[] } }).Konva.stages.find((s) => s.container().closest('[data-testid="editor-v2-canvas"]'));
        if (!st) return false;
        const r = st.container().getBoundingClientRect();
        let n = st.getIntersection({ x: p.x - r.left, y: p.y - r.top }) as { name: () => string; getParent: () => unknown } | null;
        while (n) {
          if (n.name() === id) return true;
          n = n.getParent() as typeof n;
        }
        return false;
      }, onWindow)
    )
    .toBe(true);
  await page.mouse.dblclick(onWindow.x, onWindow.y);
  const panel = page.getByTestId('opening-details-panel');
  await expect(panel).toBeVisible();
  await expect(page.getByTestId('opening-details-title')).toHaveText('Fönster');
  // Rows closed on opening; Mått opens on a click.
  await page.getByTestId('row-opening-size-toggle').click();
  await expect(page.getByTestId('opening-height')).toHaveValue('1200');
  await expect(page.getByTestId('opening-sill')).toHaveValue('900');

  // 2. Height and sill from the panel, one undo step each.
  await page.getByTestId('opening-height-chip-1400').click();
  await expect.poll(() => dbg(page)).toMatchObject({ height: 1400 });
  await page.getByTestId('opening-sill').fill('600');
  await page.getByTestId('opening-sill').press('Enter');
  await expect.poll(() => dbg(page)).toMatchObject({ height: 1400, sill: 600 });
  await expect(panel).toContainText('Överkant 2 000 mm från golv');
  await panel.locator('header h3').click();
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => dbg(page)).toMatchObject({ height: 1400, sill: 900 });
  await expect(panel).toBeVisible();

  // 3. In the wall view: select the window, drag its top grip up.
  await page.evaluate(() => { (window as unknown as { __keepDbg: unknown }).__keepDbg = window.__rfEditorDebug; });
  await page.getByTestId('opening-details-close').click();
  await page.mouse.dblclick(onWindow.x - 90, onWindow.y);
  await page.getByTestId('wall-details-show-elevation').click();
  await expect(page.locator('[data-elevation-objects]')).toBeVisible();

  const windowBox = () =>
    page.evaluate(() => {
      type N = { getClientRect: () => { x: number; y: number; width: number; height: number }; getStage: () => { container: () => HTMLElement }; getClassName: () => string; name: () => string };
      const stages = (window as unknown as { Konva: { stages: { find: (f: (n: N) => boolean) => N[] }[] } }).Konva.stages;
      for (const st of stages) {
        const rects = st.find((n) => n.getClassName() === 'Rect' && n.name() === 'elevation-window');
        if (rects.length) {
          const r = rects[0].getClientRect();
          const c = rects[0].getStage().container().getBoundingClientRect();
          return { x: c.left + r.x, y: c.top + r.y, width: r.width, height: r.height };
        }
      }
      return null;
    });
  await expect.poll(async () => {
    const a = JSON.stringify(await windowBox());
    await page.waitForTimeout(150);
    return a === JSON.stringify(await windowBox()) && a !== 'null';
  }).toBe(true);
  const box = (await windowBox())!;
  // 1 400 tall in the view, as the panel said.
  expect(box.height / box.width).toBeCloseTo(1400 / 1200, 1);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);

  const grip = () =>
    page.evaluate(() => {
      type N = { getClientRect: () => { x: number; y: number; width: number; height: number }; getStage: () => { container: () => HTMLElement } };
      const stages = (window as unknown as { Konva: { stages: { findOne: (s: string) => N | undefined }[] } }).Konva.stages;
      for (const st of stages) {
        const n = st.findOne('.elev-opening-top');
        if (n) {
          const r = n.getClientRect();
          const c = n.getStage().container().getBoundingClientRect();
          return { x: c.left + r.x + r.width / 2, y: c.top + r.y + r.height / 2 };
        }
      }
      return null;
    });
  await expect.poll(grip).not.toBeNull();
  const g = (await grip())!;
  const pxPerMm = box.width / 1200;
  await page.mouse.move(g.x, g.y);
  await page.mouse.down();
  await page.mouse.move(g.x, g.y - 100 * pxPerMm, { steps: 4 });
  await page.mouse.move(g.x, g.y - 200 * pxPerMm, { steps: 4 });
  await page.mouse.up();
  // Taller in 50 mm steps until the top meets the ceiling (2 400 − 900 sill); the sill stayed.
  await expect.poll(() => dbg(page)).toMatchObject({ height: 1500, sill: 900 });

  // 4. The wall view opens the same panel on a double-click.
  await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2 + 20);
  await expect(panel).toBeVisible();
  await page.getByTestId('row-opening-size-toggle').click();
  await expect(page.getByTestId('opening-height')).toHaveValue('1500');
});
