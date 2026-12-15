/**
 * Gå for someone who never played (dom 15 dec § 2): a tap or a click on the floor walks you there, a tap on a wall
 * does not, and one line says so until the first step. Before, the floor took a double-click a phone never sent.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ hasTouch: true, launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ timeout: 150_000 });

const call = <T,>(page: Page, method: string, ...args: unknown[]) =>
  page.evaluate(
    ([m, a]) => {
      const s = (window as unknown as { __rf3dScene?: Record<string, (...x: unknown[]) => unknown> }).__rf3dScene;
      return (s ? s[m as string](...(a as unknown[])) : null) as unknown;
    },
    [method, args] as const,
  ) as Promise<T | null>;

test('Gå: ett tryck på golvet går dit, ett tryck på väggen gör det inte, raden går efter första steget', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - 400, y: c.y - 200 }, { x: c.x + 400, y: c.y - 200 }, { x: c.x + 400, y: c.y + 200 }, { x: c.x - 400, y: c.y + 200 }, { x: c.x - 400, y: c.y - 200 }],
      thicknessMM: 120,
    });
  }, c);
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Vardagsrum');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.__rfEditorDebug!.select([]));

  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-walk').click();
  await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 60000 });
  await expect.poll(async () => Math.round((await call<number[]>(page, 'camera'))?.[1] ?? 0), { timeout: 60000 }).toBe(1600);
  await expect(page.getByTestId('3d-walk-hint')).toContainText('golvet');

  const canvas = (await page.locator('canvas').last().boundingBox())!;
  const eye = (await call<number[]>(page, 'camera'))!;
  const dir = (await call<number[]>(page, 'cameraDir'))!;
  const flat = Math.hypot(dir[0], dir[2]);
  const ahead = (mm: number, y: number): [number, number, number] => [eye[0] + (dir[0] / flat) * mm, y, eye[2] + (dir[2] / flat) * mm];

  // A tap on a wall far ahead (the ray meets the wall first): you stay.
  const wall = (await call<{ x: number; y: number }>(page, 'screenAt', ...ahead(30000, 1400)))!;
  await page.touchscreen.tap(canvas.x + wall.x, canvas.y + wall.y);
  await page.waitForTimeout(1200);
  const still = (await call<number[]>(page, 'camera'))!;
  expect(Math.hypot(still[0] - eye[0], still[2] - eye[2])).toBeLessThan(5);
  await expect(page.getByTestId('3d-walk-hint')).toBeVisible();

  // A tap on the floor 3 m ahead (nearer is under the screen's edge at eye height): you walk there, and the line goes.
  const to = ahead(3000, 0);
  const floor = (await call<{ x: number; y: number }>(page, 'screenAt', ...to))!;
  await page.touchscreen.tap(canvas.x + floor.x, canvas.y + floor.y);
  await expect.poll(async () => {
    const now = (await call<number[]>(page, 'camera'))!;
    return Math.round(Math.hypot(now[0] - to[0], now[2] - to[2]));
  }, { timeout: 5000 }).toBeLessThan(150);
  await expect(page.getByTestId('3d-walk-hint')).toBeHidden();

  // A click with the mouse walks too.
  const eye2 = (await call<number[]>(page, 'camera'))!;
  const fwd = (await call<number[]>(page, 'cameraDir'))!;
  const f2 = Math.hypot(fwd[0], fwd[2]);
  const next: [number, number, number] = [eye2[0] + (fwd[0] / f2) * 2600, 0, eye2[2] + (fwd[2] / f2) * 2600];
  const nextPx = (await call<{ x: number; y: number }>(page, 'screenAt', ...next))!;
  await page.mouse.click(canvas.x + nextPx.x, canvas.y + nextPx.y);
  await expect.poll(async () => {
    const now = (await call<number[]>(page, 'camera'))!;
    return Math.round(Math.hypot(now[0] - next[0], now[2] - next[2]));
  }, { timeout: 5000 }).toBeLessThan(150);

  // Left and right turn you; you stand where you stood.
  const before = (await call<number[]>(page, 'cameraDir'))!;
  const at = (await call<number[]>(page, 'camera'))!;
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(400);
  await page.keyboard.up('ArrowLeft');
  const after = (await call<number[]>(page, 'cameraDir'))!;
  const moved = (await call<number[]>(page, 'camera'))!;
  expect(Math.abs(Math.atan2(after[0], after[2]) - Math.atan2(before[0], before[2]))).toBeGreaterThan(0.2);
  expect(Math.hypot(moved[0] - at[0], moved[2] - at[2])).toBeLessThan(5);
});
