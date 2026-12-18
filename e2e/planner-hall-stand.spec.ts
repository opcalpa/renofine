/**
 * Hallställ (Carl 18 dec: "troddet det fanns sådana där smarta hatthyllor som har stång för galgar under sig, kanske även
 * med några krokar på och ibland även multi funktion med sko hylla längst ned"): found by its words, a hat shelf turned
 * into one by its Modell stands on the floor, and it stands in 3D.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ locale: 'sv-SE' });
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.use({ viewport: { width: 1400, height: 900 } });
test.describe.configure({ timeout: 150_000 });

type Shape = { id: string; metadata?: { unifiedObjectId?: string; elevationMM?: number; bottomMM?: number } };

test('hallställ: hittas, hatthyllan blir hallställ som står på golvet, syns i 3D', async ({ page }) => {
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
      points: [{ x: c.x - 300, y: c.y - 250 }, { x: c.x + 300, y: c.y - 250 }, { x: c.x + 300, y: c.y + 250 }, { x: c.x - 300, y: c.y + 250 }, { x: c.x - 300, y: c.y - 250 }],
      thicknessMM: 120,
    });
  }, c);
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Hall');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden({ timeout: 15000 });

  await page.getByTestId('tool-objects').click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('hallställ');
  await expect(page.getByText('Hallställ', { exact: true }).first()).toBeVisible();
  await page.keyboard.press('Escape');

  await page.evaluate((c) => {
    const v = window.__rfEditorDebug!.getView();
    const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
    const rect = container.getBoundingClientRect();
    const dt = new DataTransfer();
    dt.setData('application/x-renofine-object', 'furniture_hat_shelf');
    const at = { clientX: rect.left + c.x * v.zoom + v.panX, clientY: rect.top + (c.y - 230) * v.zoom + v.panY };
    for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
  }, c);
  await page.keyboard.press('Escape');

  const shelf = (await page.evaluate(() => (window.__rfEditorDebug!.getShapes() as unknown as Shape[]).find((s) => s.metadata?.unifiedObjectId === 'furniture_hat_shelf')?.id))!;
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), shelf);
  await page.getByTestId('open-object-details').click();
  await page.getByTestId('row-object-model-toggle').click();
  await page.getByTestId('object-model-hallStand').click();
  const after = () => page.evaluate((id) => (window.__rfEditorDebug!.getShapes() as unknown as Shape[]).find((s) => s.id === id)?.metadata, shelf);
  await expect.poll(() => after().then((m) => m?.unifiedObjectId)).toBe('furniture_hall_stand');
  // Off the wall's hanging height: it stands on the floor.
  expect((await after())?.elevationMM ?? 0).toBe(0);
  await page.keyboard.press('Escape');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/hallstand-plan.png` });

  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __rf3dScene?: { counts: () => { objects: number } } }).__rf3dScene?.counts().objects ?? 0), { timeout: 60000 }).toBe(1);
  await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 30000 });
  await page.waitForTimeout(800);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/hallstand-3d.png` });
  expect(errors).toEqual([]);
});
