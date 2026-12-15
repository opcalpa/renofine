/**
 * Flermarkering, skiva C: in the wall view a box drawn left→right takes the
 * units wholly inside, right→left everything it touches, and Shift-click adds
 * or removes one. A double-click on one of them opens the plan's multi panel,
 * so a whole kitchen row gets one height in one undo step. Space-drag pans.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';
import { clickWallAboveSovrum } from './lib/sovrumWall';

type Dbg = NonNullable<typeof window.__rfEditorDebug>;
// The wall view unmounts the plan's debug hook; the test keeps a copy.
const dbg = (page: Page) => page.evaluate(() => { (window as unknown as { __keepDbg: Dbg }).__keepDbg = window.__rfEditorDebug!; });
const selection = (page: Page) =>
  page.evaluate(() => [...(window as unknown as { __keepDbg: Dbg }).__keepDbg.getSelection()].sort());
async function boxOf(page: Page, id: string) {
  return page.evaluate((id) => {
    type N = { getClientRect: () => { x: number; y: number; width: number; height: number }; getStage: () => { container: () => HTMLElement } };
    const stages = (window as unknown as { Konva: { stages: { findOne: (sel: string) => N | undefined }[] } }).Konva.stages;
    for (const st of stages) {
      const n = st.findOne(`.elev-obj-${id}`);
      if (n) {
        const r = n.getClientRect();
        const c = n.getStage().container().getBoundingClientRect();
        return { x: c.left + r.x, y: c.top + r.y, width: r.width, height: r.height };
      }
    }
    return null;
  }, id);
}

async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 4 });
  await page.mouse.up();
}

test('väggvyn: rutmarkering och Shift-klick, en panel för hela raden, Space panorerar', async ({ page }) => {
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

  // Three base cabinets against the south wall, apart.
  const drop = (wx: number, wy: number) =>
    page.evaluate(
      ({ wx, wy }) => {
        const v = window.__rfEditorDebug!.getView();
        const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
        const rect = container.getBoundingClientRect();
        const dt = new DataTransfer();
        dt.setData('application/x-renofine-object', 'base_cabinet');
        const at = { clientX: rect.left + wx * v.zoom + v.panX, clientY: rect.top + wy * v.zoom + v.panY };
        for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
      },
      { wx, wy }
    );
  await drop(c.x - 170, c.y + 160);
  await drop(c.x, c.y + 160);
  await drop(c.x + 170, c.y + 160);
  const cabinetIds = () =>
    page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => (s as { name?: string }).name === 'Underskåp').map((s) => s.id));
  await expect.poll(async () => (await cabinetIds()).length).toBe(3);
  const ids = await cabinetIds();

  // Open the south wall's view.
  await page.keyboard.press('Escape');
  await dbg(page);
  const onWall = await page.evaluate((c) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + (c.x + 230) * v.zoom + v.panX, y: r.top + (c.y + 200) * v.zoom + v.panY };
  }, c);
  await page.mouse.dblclick(onWall.x, onWall.y);
  await page.getByTestId('wall-details-show-elevation').click();
  await expect(page.locator('[data-elevation-objects]')).toHaveAttribute('data-elevation-objects', '3');
  await expect
    .poll(async () => {
      const first = JSON.stringify(await boxOf(page, ids[0]));
      await page.waitForTimeout(150);
      return first === JSON.stringify(await boxOf(page, ids[0]));
    })
    .toBe(true);

  // Left to right on screen.
  const boxes = (await Promise.all(ids.map((id) => boxOf(page, id)))).map((b, i) => ({ id: ids[i], ...b! }));
  boxes.sort((a, b) => a.x - b.x);
  const [l, m, r] = boxes;
  const top = Math.min(...boxes.map((b) => b.y)) - 20;
  const bottom = Math.max(...boxes.map((b) => b.y + b.height)) + 10;

  // Left→right around the two left units: wholly inside, both, not the third.
  await drag(page, { x: l.x - 15, y: top }, { x: m.x + m.width + 5, y: bottom });
  await expect.poll(() => selection(page)).toEqual([l.id, m.id].sort());
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });

  // Right→left touching the right half of the middle unit and the right one: both touched.
  // Clear: y 30 is the wall view's own header now, so a click there clears nothing; Esc does.
  await page.keyboard.press('Escape');
  await expect.poll(() => selection(page)).toEqual([]);
  // The selection's panel came and went, and the view re-fits to its width: read the units where they stand now.
  const at = async () => {
    const now = await Promise.all([m.id, r.id].map((id) => boxOf(page, id)));
    await page.waitForTimeout(150);
    return JSON.stringify(now) === JSON.stringify(await Promise.all([m.id, r.id].map((id) => boxOf(page, id)))) ? now : null;
  };
  await expect.poll(at).not.toBeNull();
  const [m2, r2] = (await at())!.map((b) => b!);
  await drag(page, { x: r2.x + r2.width + 15, y: top }, { x: m2.x + m2.width / 2, y: bottom });
  await expect.poll(() => selection(page)).toEqual([m.id, r.id].sort());

  // Shift-click adds the left one, and again removes it.
  await page.keyboard.down('Shift');
  await page.mouse.click(l.x + l.width / 2, l.y + l.height / 2);
  await page.keyboard.up('Shift');
  await expect.poll(() => selection(page)).toEqual([...ids].sort());

  // Cmd-click does what Shift-click does, as in Finder (dom 15 dec § 1.1).
  await page.keyboard.down('Meta');
  await page.mouse.click(l.x + l.width / 2, l.y + l.height / 2);
  await page.keyboard.up('Meta');
  await expect.poll(() => selection(page)).toEqual([m.id, r.id].sort());
  // The view may re-fit when the selection changes: aim where the unit stands now.
  const still = async () => {
    const a = await boxOf(page, l.id);
    await page.waitForTimeout(200);
    return JSON.stringify(a) === JSON.stringify(await boxOf(page, l.id)) ? a : null;
  };
  await expect.poll(still).not.toBeNull();
  const lNow = (await still()) ?? (await boxOf(page, l.id))!;
  await page.keyboard.down('Meta');
  await page.mouse.click(lNow.x + lNow.width / 2, lNow.y + lNow.height / 2);
  await page.keyboard.up('Meta');
  await expect.poll(() => selection(page)).toEqual([...ids].sort());

  // Three selected: ONE grip, the height of the one clicked last, and it drags all three by as much (§ 1.1).
  const heights = () =>
    page.evaluate((ids) => {
      const shapes = (window as unknown as { __keepDbg: Dbg }).__keepDbg.getShapes() as unknown as { id: string; metadata?: { elevationHeight?: number } }[];
      return ids.map((id) => Math.round(shapes.find((s) => s.id === id)?.metadata?.elevationHeight ?? 0));
    }, ids);
  const gripAt = () =>
    page.evaluate(() => {
      type N = { getClientRect: () => { x: number; y: number; width: number; height: number }; getStage: () => { container: () => HTMLElement } };
      const stages = (window as unknown as { Konva: { stages: { find: (sel: string) => N[] }[] } }).Konva.stages;
      const found = stages.flatMap((st) => st.find('.elev-resize-top').map((n) => ({ n, c: n.getStage().container().getBoundingClientRect() })));
      return {
        count: found.length,
        sides: stages.flatMap((st) => st.find('.elev-resize-left')).length,
        at: found[0] ? { x: found[0].c.left + found[0].n.getClientRect().x + found[0].n.getClientRect().width / 2, y: found[0].c.top + found[0].n.getClientRect().y + found[0].n.getClientRect().height / 2 } : null,
      };
    });
  await expect.poll(async () => (await gripAt()).count).toBe(1);
  expect((await gripAt()).sides).toBe(0);
  const was = await heights();
  const grip = (await gripAt()).at!;
  // 100 mm on the screen: the unit's own height in px over its height in mm.
  const pxPerMm = (await boxOf(page, l.id))!.height / was[ids.indexOf(l.id)];
  await drag(page, grip, { x: grip.x, y: grip.y - 100 * pxPerMm });
  // The drag steps in 50 mm: all three by the same amount, up.
  await expect.poll(async () => {
    const now = await heights();
    const d = now.map((h, i) => h - was[i]);
    return d.every((x) => x === d[0]) && d[0] >= 50;
  }).toBe(true);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(heights).toEqual(was);

  // Double-click one of them: the plan's panel for all three; one height, one undo step.
  await page.mouse.dblclick(m.x + m.width / 2, m.y + m.height / 2);
  const panel = page.getByTestId('multi-details-panel');
  await expect(panel).toBeVisible();
  await expect(page.getByTestId('multi-details-title')).toHaveText('3 × Underskåp');
  await page.getByTestId('row-multi-size-toggle').click();
  await page.getByTestId('multi-height').fill('720');
  await page.getByTestId('multi-height').press('Enter');
  await expect(page.getByTestId('row-multi-size-value')).toContainText('× 720 mm');
  await panel.locator('header h3').click();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(page.getByTestId('row-multi-size-value')).not.toContainText('× 720 mm');
  await expect.poll(() => selection(page)).toEqual([...ids].sort());

  // Escape: the panel first, then the selection — the wall view stays open.
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await page.keyboard.press('Escape');
  await expect.poll(() => selection(page)).toEqual([]);
  await expect(page.locator('[data-elevation-objects]')).toBeVisible();

  // Space held: a drag on the wall pans and selects nothing.
  const before = (await boxOf(page, l.id))!;
  await page.keyboard.down('Space');
  await drag(page, { x: l.x - 15, y: top }, { x: r.x + r.width + 15, y: bottom });
  await page.keyboard.up('Space');
  await expect.poll(() => selection(page)).toEqual([]);
  expect((await boxOf(page, l.id))!.x).not.toBeCloseTo(before.x, 0);

  // As in the plan: a two-finger swipe pans the wall, a pinch (ctrl + wheel) zooms it (Carl 2026-10-27).
  const atRest = (await boxOf(page, l.id))!;
  await page.mouse.move(atRest.x + atRest.width / 2, atRest.y - 40);
  await page.mouse.wheel(120, 0);
  await expect.poll(async () => (await boxOf(page, l.id))!.x).toBeLessThan(atRest.x - 60);
  expect((await boxOf(page, l.id))!.width).toBeCloseTo(atRest.width, 0);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -100);
  await page.keyboard.up('Control');
  await expect.poll(async () => (await boxOf(page, l.id))!.width).toBeGreaterThan(atRest.width * 1.05);
});

test('väggvyn: en ruta som börjar på fönstret bakom köket markerar, fönstret glider först när det är markerat', async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openDemoPlanner(page, { blank: true });
  await page.getByTestId('tool-import-drawing').click();
  await page.getByTestId('underlay-picker-file').setInputFiles('e2e/fixtures/vektorplan-tre-rum.pdf');
  await expect(page.getByTestId('vector-import-suggestion')).toContainText('1:50', { timeout: 30000 });
  await page.getByTestId('vector-import-confirm').click();
  await expect(page.getByTestId('vector-import-dialog')).toBeHidden({ timeout: 15000 });
  // SOVRUM's north wall (window 1 800 mm), with the kitchen elevation's eight cabinets on it.
  const wallId = await page.evaluate(() => {
    type W = { id: string; type: string; coordinates: { x1: number; y1: number; x2: number; y2: number } };
    const walls = (window.__rfEditorDebug!.getShapes() as unknown as W[]).filter((s) => s.type === 'wall');
    const flat = walls.filter((w) => Math.abs(w.coordinates.y1 - w.coordinates.y2) < 1);
    const top = Math.min(...flat.map((w) => w.coordinates.y1));
    return flat.filter((w) => Math.abs(w.coordinates.y1 - top) < 1).sort((a, b) => Math.min(a.coordinates.x1, a.coordinates.x2) - Math.min(b.coordinates.x1, b.coordinates.x2))[0].id;
  });
  await clickWallAboveSovrum(page, wallId);
  await dbg(page);
  await page.getByTestId('show-wall-view').click();
  await page.getByTestId('elevation-import-open').click();
  await page.getByTestId('elevation-import-file').setInputFiles('e2e/fixtures/vaggvy-kok.pdf');
  await page.getByTestId('elevation-import-apply').click({ timeout: 30000 });
  await expect(page.locator('[data-elevation-objects]')).toHaveAttribute('data-elevation-objects', '8');
  await expect(page.getByTestId('elevation-import-dialog')).toBeHidden();

  // A point on the window, clear of every cabinet.
  const at = await page.evaluate(() => {
    type N = { name: () => string; getClientRect: () => { x: number; y: number; width: number; height: number } };
    type St = { find: (f: (n: N) => boolean) => N[]; container: () => HTMLElement; getIntersection: (p: { x: number; y: number }) => N | null };
    const st = (window as unknown as { Konva: { stages: St[] } }).Konva.stages.at(-1)!;
    const c = st.container().getBoundingClientRect();
    const win = st.find((n) => n.name() === 'elevation-window')[0].getClientRect();
    for (let x = win.x + win.width - 4; x > win.x; x -= 4) {
      for (let y = win.y + 4; y < win.y + win.height; y += 4) {
        if (st.getIntersection({ x, y })?.name() === 'elevation-window') return { x: c.left + x, y: c.top + y, left: c.left + win.x };
      }
    }
    return null;
  });
  expect(at).not.toBeNull();
  const opening = () =>
    page.evaluate(() => ((window as unknown as { __keepDbg: Dbg }).__keepDbg.getShapes() as unknown as { type: string; positionOnWall?: number }[]).find((s) => s.type === 'opening')!.positionOnWall);
  const before = await opening();

  // Right→left from the window down over the base cabinets: they are selected, the window stays put.
  await drag(page, { x: at!.x, y: at!.y }, { x: at!.left + 20, y: 600 });
  await expect.poll(async () => (await selection(page)).length).toBeGreaterThan(0);
  expect(await opening()).toBe(before);

  // Clicked first, the window slides along the wall.
  await page.mouse.click(at!.x, at!.y);
  await drag(page, { x: at!.x, y: at!.y }, { x: at!.x + 60, y: at!.y });
  await expect.poll(opening).not.toBe(before);
});
