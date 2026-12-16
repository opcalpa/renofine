/**
 * Form on a table (library-shape-variants-2026-11-30, Carl 30 nov: "Runt, fyrkantigt … så kan man dra och ändra
 * själv"): Objektdetaljer has Form (Kantig · Rund), one pick makes the dining table round in the plan and in 3D, and
 * one Ångra takes it back. With SHOTS set the plan and the room are photographed.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ locale: 'sv-SE' });
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.use({ viewport: { width: 1400, height: 900 } });

const U = 0.1;
const O = 100;
const W = 5000;
const D = 4000;
const h = 60;

type Shape = { id: string; type: string; metadata?: { host?: { id: string }; unifiedObjectId?: string } };
const shapes = (page: Page) => page.evaluate(() => window.__rfEditorDebug!.getShapes() as unknown as Shape[]);

async function drop(page: Page, defId: string, xMM: number, yMM: number): Promise<string> {
  const before = (await shapes(page)).map((s) => s.id);
  await page.evaluate(
    ({ defId, wx, wy }) => {
      const v = window.__rfEditorDebug!.getView();
      const c = document.querySelector('[data-testid="editor-v2-canvas"]')!;
      const r = c.getBoundingClientRect();
      const dt = new DataTransfer();
      dt.setData('application/x-renofine-object', defId);
      const at = { clientX: r.left + wx * v.zoom + v.panX, clientY: r.top + wy * v.zoom + v.panY };
      for (const t of ['dragover', 'drop']) c.dispatchEvent(new DragEvent(t, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
    },
    { defId, wx: O + xMM * U, wy: O + yMM * U },
  );
  await expect.poll(async () => (await shapes(page)).length).toBeGreaterThan(before.length);
  return (await shapes(page)).find((s) => !before.includes(s.id) && s.metadata?.unifiedObjectId === defId)!.id;
}

type Look = { look: (from: [number, number, number], at: [number, number, number]) => void };
const look = (page: Page, from: [number, number, number], at: [number, number, number]) =>
  page.evaluate(({ from, at }) => (window as unknown as { __rf3d: Look }).__rf3d.look(from, at), { from, at });
const formOf = (page: Page, id: string) =>
  page.evaluate((id) => (window.__rfEditorDebug!.getShapes() as unknown as { id: string; metadata?: { form?: string } }[]).find((s) => s.id === id)?.metadata?.form ?? null, id);

test('Form: Rund gör matbordet runt i planen och i 3D, ett Ångra tar tillbaka det', async ({ page }) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openDemoPlanner(page, { blank: true });
  await page.evaluate(
    (pts) => window.__rfEditorDebug!.execute('wall.draw', { points: pts, thicknessMM: 120, heightMM: 2500 }),
    [[-h, -h], [W + h, -h], [W + h, D + h], [-h, D + h], [-h, -h]].map(([x, y]) => ({ x: O + x * U, y: O + y * U })),
  );
  const naming = page.getByRole('dialog');
  // The card empties its field as it opens: on a busy machine the first typing can land before that.
  await expect(async () => {
    if (await naming.isHidden()) return;
    await naming.getByPlaceholder(/Vardagsrum/).fill('Kök', { timeout: 2000 });
    await naming.getByRole('button', { name: 'Spara' }).click({ timeout: 2000 });
    await expect(naming).toBeHidden({ timeout: 2000 });
  }).toPass({ timeout: 30000 });

  const table = await drop(page, 'furniture_dining_table', 2500, 2000);
  await drop(page, 'furniture_coffee_table', 1200, 800);
  await page.keyboard.press('Escape');
  const at = await page.evaluate(({ wx, wy }) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: r.left + wx * v.zoom + v.panX, y: r.top + wy * v.zoom + v.panY };
  }, { wx: O + 2500 * U, wy: O + 2000 * U });
  await expect(async () => {
    await page.mouse.dblclick(at.x, at.y);
    await expect(page.getByTestId('object-details-panel')).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: 30000 });
  // The row may open by itself as the panel opens: only toggle it when it is closed.
  await expect(async () => {
    if (!(await page.getByTestId('object-form-round').isVisible())) await page.getByTestId('row-object-form-toggle').click();
    await expect(page.getByTestId('object-form-round')).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 15000 });
  await page.getByTestId('object-form-round').click();
  await expect.poll(() => formOf(page, table)).toBe('round');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/form-plan.png` });

  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __rf3dScene?: { counts: () => { objects: number } } }).__rf3dScene?.counts().objects ?? 0), { timeout: 20000 })
    .toBe(2);
  if (process.env.SHOTS) {
    const c = O / U;
    await look(page, [c + 4200, 1800, c + 3800], [c + 2200, 400, c + 1600]);
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${process.env.SHOTS}/form-3d.png` });
  }
  // Carl 16 dec: turned back to Kantig in 3D the table filled the whole view (the circle's scale stayed on the box).
  const drawn = () => page.evaluate((id) => (window as unknown as { __rf3dScene: { drawnOf: (id: string) => { x: number; z: number } | null } }).__rf3dScene.drawnOf(id), table);
  const round = await drawn();
  expect(round!.x).toBeLessThan(1500);
  // Through the same panel as in the plan: double-click the table, Form, Kantig.
  const top = await page.evaluate((id) => (window as unknown as { __rf3dScene: { screenOf: (id: string) => { x: number; y: number } } }).__rf3dScene.screenOf(id), table);
  const view = (await page.locator('canvas').first().boundingBox())!;
  if (!(await page.getByTestId('object-form-square').isVisible())) {
    await page.mouse.dblclick(view.x + top.x, view.y + top.y);
    await expect(page.getByTestId('object-details-panel')).toBeVisible();
    if (!(await page.getByTestId('object-form-square').isVisible())) await page.getByTestId('row-object-form-toggle').click();
  }
  await page.getByTestId('object-form-square').click();
  await page.waitForTimeout(600);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/form-3d-kantig.png` });
  expect((await drawn())!.x).toBeLessThan(1500);
  expect((await drawn())!.z).toBeLessThan(1500);
  // Carl 16 dec ("suddigt"): back to Rund in 3D the ink edges stayed the box's, scaled by the circle, far off screen.
  await page.getByTestId('object-form-round').click();
  await page.waitForTimeout(600);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/form-3d-rund-igen.png` });
  expect((await drawn())!.x).toBeLessThan(1500);
  expect((await drawn())!.z).toBeLessThan(1500);
  await page.getByTestId('object-form-square').click();
  await page.waitForTimeout(300);
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-plan').click();
  // Kantig, Rund and Kantig again in 3D: three Ångra back to the plan's Rund, one more to none.
  for (const want of ['round', null, 'round']) {
    await page.keyboard.press('ControlOrMeta+z');
    await expect.poll(() => formOf(page, table)).toBe(want);
  }
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => formOf(page, table)).toBe(null);
  expect(errors).toEqual([]);
});

// Carl 16 dec: "vill iallafall ha kvar dom första varianterna med fyra vanliga ben, men att man kan välja sedan".
test('Ben: ett runt soffbord har fyra ben tills man väljer En pelare, ett Ångra tar tillbaka det', async ({ page }) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openDemoPlanner(page, { blank: true });
  await page.evaluate(
    (pts) => window.__rfEditorDebug!.execute('wall.draw', { points: pts, thicknessMM: 120, heightMM: 2500 }),
    [[-h, -h], [W + h, -h], [W + h, D + h], [-h, D + h], [-h, -h]].map(([x, y]) => ({ x: O + x * U, y: O + y * U })),
  );
  const naming = page.getByRole('dialog');
  await expect(async () => {
    if (await naming.isHidden()) return;
    await naming.getByPlaceholder(/Vardagsrum/).fill('Vardagsrum', { timeout: 2000 });
    await naming.getByRole('button', { name: 'Spara' }).click({ timeout: 2000 });
    await expect(naming).toBeHidden({ timeout: 2000 });
  }).toPass({ timeout: 30000 });
  const table = await drop(page, 'furniture_coffee_table', 2500, 2000);
  await page.keyboard.press('Escape');
  // The plan's debug handle: it is gone while 3D is shown, so the shape is read back in the plan.
  const base = () => page.evaluate((id) => (window.__rfEditorDebug!.getShapes() as unknown as { id: string; metadata?: { tableBase?: string } }[]).find((s) => s.id === id)?.metadata?.tableBase ?? null, table);
  const at = await page.evaluate(({ wx, wy }) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: r.left + wx * v.zoom + v.panX, y: r.top + wy * v.zoom + v.panY };
  }, { wx: O + 2500 * U, wy: O + 2000 * U });
  await expect(async () => {
    await page.mouse.dblclick(at.x, at.y);
    await expect(page.getByTestId('object-details-panel')).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: 30000 });
  const open = (row: string, chip: string) =>
    expect(async () => {
      if (!(await page.getByTestId(chip).isVisible())) await page.getByTestId(`row-${row}-toggle`).click();
      await expect(page.getByTestId(chip)).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 15000 });
  await open('object-form', 'object-form-round');
  await page.getByTestId('object-form-round').click();
  await expect(page.getByTestId('row-table-base-value')).toHaveText('Fyra ben');

  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __rf3dScene?: { counts: () => { objects: number } } }).__rf3dScene?.counts().objects ?? 0), { timeout: 40000 })
    .toBe(1);
  const c = O / U;
  if (process.env.SHOTS) {
    await look(page, [c + 3800, 1300, c + 3400], [c + 2500, 200, c + 2000]);
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${process.env.SHOTS}/ben-fyra.png` });
  }
  await open('table-base', 'table-base-pedestal');
  await page.getByTestId('table-base-pedestal').click();
  await expect(page.getByTestId('row-table-base-value')).toHaveText('En pelare');
  if (process.env.SHOTS) {
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${process.env.SHOTS}/ben-pelarfot.png` });
  }
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-plan').click();
  await expect.poll(base).toBe('pedestal');
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(base).toBe(null);
  expect(errors).toEqual([]);
});
