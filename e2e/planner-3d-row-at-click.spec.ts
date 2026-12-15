/**
 * The row at the click in 3D (3D-ronden 8 dec, D1): a click on a thing shows what can be done with it, so the colour
 * is found without a right-click (three testers looked for it, a-38, c-65), and ⋯ opens the same menu.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ timeout: 150_000 });

type Size = { width: number; depth: number; height: number; bottom: number; x: number; z: number };
type Look = { look: (from: [number, number, number], at: [number, number, number]) => void };
const call = <T,>(page: Page, method: string, ...args: unknown[]) =>
  page.evaluate(
    ([m, a]) => {
      const s = (window as unknown as { __rf3dScene?: Record<string, (...x: unknown[]) => unknown> }).__rf3dScene;
      return (s ? s[m as string](...(a as unknown[])) : null) as unknown;
    },
    [method, args] as const,
  ) as Promise<T | null>;

test('3D: ett klick på soffan visar raden, färgen byts utan högerklick, ⋯ öppnar menyn', async ({ page }) => {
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
  await naming.getByPlaceholder(/Vardagsrum/).fill('Vardagsrum');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();
  const id = await page.evaluate((c) => (window.__rfEditorDebug!.execute('object.place', { definitionId: 'furniture_sofa_3', center: { x: c.x, y: c.y } }) as { id: string }).id, c);
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.__rfEditorDebug!.select([]));

  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect.poll(() => call(page, 'counts'), { timeout: 60000 }).toMatchObject({ objects: 1 });
  await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 30000 });
  const s = (await call<Size>(page, 'sizeOf', id))!;
  await page.evaluate((s) => (window as unknown as { __rf3d: Look }).__rf3d.look([s.x, 3000, s.z + 2600], [s.x, 0, s.z]), s);
  await page.waitForTimeout(500);
  const box = (await page.locator('canvas').last().boundingBox())!;
  const on = (await call<{ x: number; y: number }>(page, 'screenAt', s.x, s.height * 0.5, s.z))!;

  // A plain click on the sofa: the row stands there.
  await expect(page.getByTestId('3d-selection-row')).toHaveCount(0);
  await page.mouse.click(box.x + on.x, box.y + on.y);
  await expect(page.getByTestId('3d-selection-row')).toBeVisible();

  // The colour from the row: the same menu as a right-click, Utseende first.
  await page.getByTestId('3d-row-colour').click();
  const menu = page.getByTestId('3d-object-menu');
  await expect(menu).toBeVisible();
  await menu.locator('[data-testid^="appearance-swatch"]').nth(2).click();
  await expect.poll(async () => (await call<{ color: string | null }>(page, 'lookOf', id))?.color ?? null).not.toBeNull();
  await page.keyboard.press('Escape');

  // Turn from the row: 90°, one step.
  await page.getByTestId('3d-row-rotate').click();
  await expect.poll(() => call<number>(page, 'rotationOf', id)).toBe(90);
  await page.screenshot({ path: 'test-results/3d-row.png' });
});

test('3D: Rotera 90° i högerklicksmenyn lämnar soffan markerad, inte rummet (a-59, återskapades inte 8 dec: vakt)', async ({ page }) => {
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
  await naming.getByPlaceholder(/Vardagsrum/).fill('Vardagsrum');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();
  const id = await page.evaluate((c) => (window.__rfEditorDebug!.execute('object.place', { definitionId: 'furniture_sofa_3', center: { x: c.x, y: c.y } }) as { id: string }).id, c);
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.__rfEditorDebug!.select([]));

  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect.poll(() => call(page, 'counts'), { timeout: 60000 }).toMatchObject({ objects: 1 });
  await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 30000 });
  const s = (await call<Size>(page, 'sizeOf', id))!;
  await page.evaluate((s) => (window as unknown as { __rf3d: Look }).__rf3d.look([s.x, 3000, s.z + 2600], [s.x, 0, s.z]), s);
  await page.waitForTimeout(500);
  const box = (await page.locator('canvas').last().boundingBox())!;
  const on = (await call<{ x: number; y: number }>(page, 'screenAt', s.x, s.height * 0.5, s.z))!;

  await page.mouse.click(box.x + on.x, box.y + on.y, { button: 'right' });
  const menu = page.getByTestId('3d-object-menu');
  await expect(menu).toBeVisible();
  // Rotera stands in the object's row; in the menu it is under Mer › (fakta i raden, verb i menyn, 10 dec).
  await menu.getByTestId('3d-fold-more').click();
  await menu.getByText('Rotera 90°').click();
  await expect(menu).toBeHidden();
  await page.waitForTimeout(400);
  expect(await call(page, 'selectedIds')).toEqual([id]);
});
