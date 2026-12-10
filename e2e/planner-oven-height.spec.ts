/**
 * F112: the oven in its tall unit sits at a height you can type ("450 från
 * golvet", as the drawing says), from the unit's bar in the plan and its row
 * in the wall view; it stays inside the unit, and the wall view draws it there.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

type Shape = { id: string; type: string; metadata?: { unifiedObjectId?: string; host?: { id?: string } }; wallRelative?: { elevationBottom: number; height: number } };
const U = 0.1;
const W = 3200;
const D = 2400;
const O = 100;
const h = 60;

const shapes = (page: Page) =>
  page.evaluate(() =>
    (((window as unknown as { __keepDbg?: typeof window.__rfEditorDebug }).__keepDbg ?? window.__rfEditorDebug)!.getShapes() as unknown as Shape[])
  );

test('ugnen i högskåpet: skriv 450 i verktygsraden, den sitter 450 från golvet, i väggvyn också', async ({ page }) => {
  test.setTimeout(120000);
  await openDemoPlanner(page, { blank: true });
  await page.evaluate(
    (pts) => window.__rfEditorDebug!.execute('wall.draw', { points: pts, thicknessMM: 120 }),
    [[-h, -h], [W + h, -h], [W + h, D + h], [-h, D + h], [-h, -h]].map(([x, y]) => ({ x: O + x * U, y: O + y * U }))
  );
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Kök');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden({ timeout: 15000 });
  await page.evaluate(({ x, y }) => window.__rfEditorDebug!.placeObject!('tall_cabinet_oven', { x, y }), { x: O + 1200 * U, y: O + 250 * U });
  await expect.poll(async () => (await shapes(page)).filter((s) => s.metadata?.unifiedObjectId === 'oven').length).toBe(1);
  const all = await shapes(page);
  const unit = all.find((s) => s.metadata?.unifiedObjectId === 'tall_cabinet_oven')!;
  const oven = all.find((s) => s.metadata?.unifiedObjectId === 'oven')!;
  await expect.poll(async () => (await shapes(page)).find((s) => s.id === oven.id)!.metadata?.host?.id).toBe(unit.id);

  await page.keyboard.press('Escape');
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), unit.id);
  // The height is a fact: it stands in the row (fakta i raden, verb i menyn, 10 dec).
  const field = page.getByTestId('selection-builtin-height');
  await expect(field).toHaveValue('800');
  await expect(page.getByText('Ugnen sitter')).toBeVisible();
  await field.fill('450');
  await field.press('Enter');
  await expect.poll(async () => Math.round((await shapes(page)).find((s) => s.id === oven.id)!.wallRelative!.elevationBottom)).toBe(450);
  expect((await shapes(page)).find((s) => s.id === oven.id)!.metadata?.host?.id).toBe(unit.id);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/A-4-ugnen-plan.png` });

  // Down in the plinth is not inside the unit: kept at the body's underside, and the toast says so.
  await field.fill('0');
  await field.press('Enter');
  await expect(page.getByText(/Den får plats mellan/)).toBeVisible();
  const lowest = Math.round((await shapes(page)).find((s) => s.id === oven.id)!.wallRelative!.elevationBottom);
  expect(lowest).toBeGreaterThan(50);
  expect(lowest).toBeLessThan(200);
  await page.keyboard.press('Meta+z');
  await expect.poll(async () => Math.round((await shapes(page)).find((s) => s.id === oven.id)!.wallRelative!.elevationBottom)).toBe(450);

  if (process.env.SHOTS) await expect(page.getByText(/Den får plats mellan/)).toBeHidden({ timeout: 15000 });
  // The wall view: the unit's row reads the same height, and the oven is drawn 450 above the floor.
  await page.keyboard.press('Escape');
  await page.evaluate(() => {
    (window as unknown as { __keepDbg: unknown }).__keepDbg = window.__rfEditorDebug;
  });
  const onWall = await page.evaluate(
    ({ x, y }) => {
      const v = window.__rfEditorDebug!.getView();
      const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
      return { x: r.left + x * v.zoom + v.panX, y: r.top + y * v.zoom + v.panY };
    },
    { x: O + 2600 * U, y: O - h * U }
  );
  await page.mouse.dblclick(onWall.x, onWall.y);
  await page.getByTestId('wall-details-show-elevation').click();
  await expect(page.locator('[data-elevation-objects]')).toBeVisible();
  const boxes = async () =>
    page.evaluate(
      ({ unitId, ovenId }) => {
        type N = { getClientRect: () => { x: number; y: number; width: number; height: number } };
        const stages = (window as unknown as { Konva: { stages: { findOne: (sel: string) => N | undefined }[] } }).Konva.stages;
        const find = (id: string) => stages.map((s) => s.findOne(`.elev-obj-${id}`)).find(Boolean)?.getClientRect() ?? null;
        return { unit: find(unitId), oven: find(ovenId) };
      },
      { unitId: unit.id, ovenId: oven.id }
    );
  await expect.poll(async () => !!(await boxes()).oven).toBe(true);
  await page.waitForTimeout(500);
  const b = await boxes();
  const pxPerMm = b.unit!.height / unit.wallRelative!.height;
  const ovenBottomMm = (b.unit!.y + b.unit!.height - (b.oven!.y + b.oven!.height)) / pxPerMm;
  expect(Math.abs(ovenBottomMm - 450)).toBeLessThan(40);
  const c = await page.evaluate((id) => {
    type N = { getClientRect: () => { x: number; y: number; width: number; height: number }; getStage: () => { container: () => HTMLElement } };
    const stages = (window as unknown as { Konva: { stages: { findOne: (sel: string) => N | undefined }[] } }).Konva.stages;
    const n = stages.map((s) => s.findOne(`.elev-obj-${id}`)).find(Boolean)!;
    const r = n.getClientRect();
    const box = n.getStage().container().getBoundingClientRect();
    return { x: box.left + r.x + r.width / 2, y: box.top + r.y + r.height * 0.1 };
  }, unit.id);
  await page.mouse.click(c.x, c.y);
  await expect(page.getByTestId('elevation-builtin-height')).toHaveValue('450');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/A-4-ugnen-vaggvy.png` });
});
