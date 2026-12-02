/**
 * En meny, tre vyer (§ 5, 2 dec): a right-click on an object in the wall view opens the same menu as in 3D,
 * Utseende first. A colour picked there paints the cabinet and the menu stays to try another.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ locale: 'sv-SE' });

type Dbg = NonNullable<typeof window.__rfEditorDebug>;
// The wall view unmounts the plan's debug hook; the test keeps a copy.
const keepDbg = (page: Page) => page.evaluate(() => { (window as unknown as { __keepDbg: Dbg }).__keepDbg = window.__rfEditorDebug!; });
const colourOf = (page: Page, id: string) =>
  page.evaluate((id) => (window as unknown as { __keepDbg: Dbg }).__keepDbg.getShapes().find((s) => s.id === id)?.color ?? null, id);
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

test('väggvyn: högerklick på ett skåp ger samma meny som i 3D, Utseende först, och menyn står kvar', async ({ page }) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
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
  await naming.getByPlaceholder(/Vardagsrum/).fill('Kök');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();
  await page.evaluate((c) => {
    const v = window.__rfEditorDebug!.getView();
    const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
    const rect = container.getBoundingClientRect();
    const dt = new DataTransfer();
    dt.setData('application/x-renofine-object', 'base_cabinet');
    const at = { clientX: rect.left + c.x * v.zoom + v.panX, clientY: rect.top + (c.y + 160) * v.zoom + v.panY };
    for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
  }, c);
  const cabinet = async () =>
    page.evaluate(() => window.__rfEditorDebug!.getShapes().find((s) => (s as { name?: string }).name === 'Underskåp')?.id ?? null);
  await expect.poll(cabinet).not.toBeNull();
  const id = (await cabinet())!;

  await page.keyboard.press('Escape');
  await keepDbg(page);
  const onWall = await page.evaluate((c) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + (c.x + 230) * v.zoom + v.panX, y: r.top + (c.y + 200) * v.zoom + v.panY };
  }, c);
  await page.mouse.dblclick(onWall.x, onWall.y);
  await page.getByTestId('wall-details-show-elevation').click();
  await expect(page.locator('[data-elevation-objects]')).toHaveAttribute('data-elevation-objects', '1');
  await expect
    .poll(async () => {
      const first = JSON.stringify(await boxOf(page, id));
      await page.waitForTimeout(150);
      return first !== 'null' && first === JSON.stringify(await boxOf(page, id));
    })
    .toBe(true);
  const b = (await boxOf(page, id))!;

  // Not selected before: the right-click selects it and opens the menu.
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2, { button: 'right' });
  const menu = page.getByTestId('3d-object-menu');
  await expect(menu).toBeVisible();
  await expect(menu.getByTestId('appearance-menu')).toBeVisible();
  await menu.getByRole('button', { name: 'Salvia' }).click();
  await expect.poll(() => colourOf(page, id)).toBe('#a8b59b');
  await expect(menu).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/vaggvy-meny.png` });
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  expect(errors).toEqual([]);
});
