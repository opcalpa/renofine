/**
 * The kitchen row from Carl's test of Jossi's kitchen (12 Oct): an object can
 * be told what it is (a "Vitvara" becomes a dishwasher, keeping its size and
 * place), a base cabinet can have drawers, and the row gets ONE plinth of a
 * chosen height instead of a piece under every unit.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

type Dbg = NonNullable<typeof window.__rfEditorDebug>;
const meta = (page: Page, id: string) =>
  page.evaluate(
    (id) => {
      const d = ((window as unknown as { __keepDbg?: Dbg }).__keepDbg ?? window.__rfEditorDebug)!;
      const s = d.getShapes().find((x) => x.id === id) as unknown as { name?: string; metadata: Record<string, unknown> };
      return { name: s.name, ...s.metadata };
    },
    id,
  );

test('köksraden: byt typ till diskmaskin, lådor i skåpet, en sockel under hela raden', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - 300, y: c.y - 200 }, { x: c.x + 300, y: c.y - 200 }, { x: c.x + 300, y: c.y + 200 }, { x: c.x - 300, y: c.y + 200 }, { x: c.x - 300, y: c.y - 200 }],
      thicknessMM: 120,
    });
  }, c);
  const naming = page.getByRole('dialog');
  await expect(naming).toBeVisible();
  await naming.getByPlaceholder(/Vardagsrum/).fill('Kök');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();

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
      { wx, wy },
    );
  await drop(c.x - 200, c.y + 160);
  await drop(c.x - 50, c.y + 160);
  await drop(c.x + 100, c.y + 160);
  const ids = await page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => (s as { name?: string }).name === 'Underskåp').map((s) => s.id));
  expect(ids).toHaveLength(3);
  // Edge to edge, so they are one row.
  await page.keyboard.press('Escape');
  await page.evaluate((ids) => window.__rfEditorDebug!.select(ids), ids);
  await page.keyboard.press('Alt+KeyK');

  const toPage = (wx: number, wy: number) =>
    page.evaluate(({ wx, wy }) => {
      const v = window.__rfEditorDebug!.getView();
      const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
      return { x: r.left + wx * v.zoom + v.panX, y: r.top + wy * v.zoom + v.panY };
    }, { wx, wy });
  const centreOf = (id: string) =>
    page.evaluate((id) => {
      const s = window.__rfEditorDebug!.getShapes().find((x) => x.id === id) as unknown as { metadata: { placementX: number; placementY: number } };
      return { x: s.metadata.placementX, y: s.metadata.placementY };
    }, id);

  // The middle one is a dishwasher: same width, its own name and height.
  await page.keyboard.press('Escape');
  const mid = await centreOf(ids[1]);
  const midOnPage = await toPage(mid.x, mid.y);
  await page.mouse.dblclick(midOnPage.x, midOnPage.y);
  await expect(page.getByTestId('object-details-panel')).toBeVisible();
  await page.getByTestId('row-object-type-toggle').click();
  await page.getByTestId('object-type-dishwasher').click();
  await expect.poll(async () => (await meta(page, ids[1])).unifiedObjectId).toBe('dishwasher');
  const dw = await meta(page, ids[1]);
  expect(dw.name).toBe('Diskmaskin');
  expect(dw.customWidthMM).toBe(600);
  // One undo step brings the cabinet back.
  await page.getByTestId('object-details-panel').locator('header').click();
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(async () => (await meta(page, ids[1])).unifiedObjectId).toBe('base_cabinet');
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expect.poll(async () => (await meta(page, ids[1])).unifiedObjectId).toBe('dishwasher');
  await page.getByTestId('object-details-close').click();

  // The first one gets drawers.
  const first = await centreOf(ids[0]);
  const firstOnPage = await toPage(first.x, first.y);
  await page.mouse.dblclick(firstOnPage.x, firstOnPage.y);
  await page.getByTestId('row-object-look-toggle').click();
  await page.getByTestId('object-front-drawers').click();
  await expect.poll(async () => (await meta(page, ids[0])).front).toBe('drawers');
  await page.getByTestId('object-details-close').click();

  // All three: a 10 cm plinth, one undo step.
  await page.evaluate((ids) => window.__rfEditorDebug!.select(ids), ids);
  await page.mouse.dblclick(firstOnPage.x, firstOnPage.y);
  await expect(page.getByTestId('multi-details-panel')).toBeVisible();
  await page.getByTestId('row-multi-look-toggle').click();
  await page.getByTestId('multi-plinth-100').click();
  await expect.poll(async () => Promise.all(ids.map(async (id) => (await meta(page, id)).plinthMM))).toEqual([100, 100, 100]);
  await page.getByTestId('multi-details-close').click();

  // ⌥U: a wall cabinet over each unit, as wide as it, 1 400 above the floor; a second run adds nothing.
  const uppers = () =>
    page.evaluate(() =>
      window.__rfEditorDebug!.getShapes()
        .filter((s) => (s as unknown as { metadata?: { unifiedObjectId?: string } }).metadata?.unifiedObjectId === 'wall_cabinet')
        .map((s) => {
          const r = (s as unknown as { wallRelative: { width: number; elevationBottom: number } }).wallRelative;
          return [Math.round(r.width), Math.round(r.elevationBottom)];
        }),
    );
  await page.evaluate((ids) => window.__rfEditorDebug!.select(ids), ids);
  await page.keyboard.press('Alt+KeyU');
  await expect.poll(uppers).toEqual([[600, 1400], [600, 1400], [600, 1400]]);
  await page.evaluate((ids) => window.__rfEditorDebug!.select(ids), ids);
  await page.keyboard.press('Alt+KeyU');
  await page.waitForTimeout(300);
  expect((await uppers()).length).toBe(3);
  await page.keyboard.press('Escape');

  // The wall view draws one plinth under the row.
  await page.keyboard.press('Escape');
  await page.evaluate(() => { (window as unknown as { __keepDbg: unknown }).__keepDbg = window.__rfEditorDebug; });
  const onWall = await toPage(c.x + 250, c.y + 200);
  await page.mouse.dblclick(onWall.x, onWall.y);
  await page.getByTestId('wall-details-show-elevation').click();
  await expect(page.locator('[data-elevation-objects]')).toHaveAttribute('data-elevation-objects', '6');
  const plinths = () =>
    page.evaluate(() =>
      (window as unknown as { Konva: { stages: { find: (sel: string) => unknown[] }[] } }).Konva.stages.reduce((n, st) => n + st.find('.elevation-plinths').length, 0),
    );
  await expect.poll(plinths).toBe(1);
  await page.waitForTimeout(400);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
});
