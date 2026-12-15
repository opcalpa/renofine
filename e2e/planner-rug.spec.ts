/**
 * A rug (Carl 30 nov: "inga mattor?!"): "matt" in the 3D library finds Matta, a rug lies under the table (a click on
 * the table takes the table), and Form makes it round like a table. With SHOTS set the plan and the room are photographed.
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

test('Matta: hittas i sökningen, ligger under bordet och kan bli rund', async ({ page }) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openDemoPlanner(page, { blank: true });
  await page.evaluate(
    (pts) => window.__rfEditorDebug!.execute('wall.draw', { points: pts, thicknessMM: 120, heightMM: 2500 }),
    [[-h, -h], [W + h, -h], [W + h, D + h], [-h, D + h], [-h, -h]].map(([x, y]) => ({ x: O + x * U, y: O + y * U })),
  );
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Vardagsrum');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();

  // The way Carl looked: 3D, "Ställ in ett objekt", "mat".
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await page.getByTestId('tool-objects').click();
  await page.keyboard.type('mat');
  await expect(page.getByText('Matta', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-plan').click();

  const table = await drop(page, 'furniture_coffee_table', 2500, 2000);
  const rug = await drop(page, 'furniture_rug', 2500, 2000);
  await page.keyboard.press('Escape');
  const at = await page.evaluate(({ wx, wy }) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: r.left + wx * v.zoom + v.panX, y: r.top + wy * v.zoom + v.panY };
  }, { wx: O + 2500 * U, wy: O + 2000 * U });
  // The rug was placed last, yet the table stands on it: a click on the table takes the table.
  // Under load Konva's hit canvas can lag a frame behind the drop: wait until the table is what lies under the point.
  await expect
    .poll(() =>
      page.evaluate(({ x, y }) => {
        const K = (window as unknown as { Konva: { stages: { container: () => HTMLElement; getIntersection: (p: { x: number; y: number }) => { name: () => string } | null }[] } }).Konva;
        return K.stages.map((st) => { const r = st.container().getBoundingClientRect(); return st.getIntersection({ x: x - r.left, y: y - r.top })?.name() ?? null; });
      }, at),
    )
    .toContain(table);
  await page.mouse.dblclick(at.x, at.y);
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug!.getSelection())).toEqual([table]);
  await page.keyboard.press('Escape');
  // Off the table, on the rug: the rug.
  const onRug = { x: at.x + 1000 * U * (await page.evaluate(() => window.__rfEditorDebug!.getView().zoom)), y: at.y };
  // Konva pairs clicks within 400 ms into a double-click: let the table's pass first.
  await page.waitForTimeout(500);
  await page.mouse.dblclick(onRug.x, onRug.y);
  await expect(page.getByTestId('object-details-panel')).toBeVisible();
  await page.getByTestId('row-object-form-toggle').click();
  await page.getByTestId('object-form-round').click();
  await expect.poll(() => formOf(page, rug)).toBe('round');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/rug-plan.png` });

  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __rf3dScene?: { counts: () => { objects: number } } }).__rf3dScene?.counts().objects ?? 0), { timeout: 20000 })
    .toBe(2);
  if (process.env.SHOTS) {
    const c = O / U;
    await look(page, [c + 4200, 1800, c + 3800], [c + 2500, 0, c + 2000]);
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${process.env.SHOTS}/rug-3d.png` });
  }
  expect(errors).toEqual([]);
});
