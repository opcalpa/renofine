/**
 * Gå (Carl 14 dec): "jag skulle vilja klicka på ett objekt, och när det är markerat dra med musen för att flytta
 * det UTAN att kameran vrider sig". In Gå a drag on what is selected moves it and the head stands still, as in 3D
 * from outside; a drag elsewhere still turns the head. "Titta med musen" is on the bar, a computer's choice.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ timeout: 150_000 });

type P2 = { x: number; y: number };
type Size = { width: number; depth: number; height: number; bottom: number; x: number; z: number };

const call = <T,>(page: Page, method: string, ...args: unknown[]) =>
  page.evaluate(
    ([m, a]) => {
      const s = (window as unknown as { __rf3dScene?: Record<string, (...x: unknown[]) => unknown> }).__rf3dScene;
      return (s ? s[m as string](...(a as unknown[])) : null) as unknown;
    },
    [method, args] as const,
  ) as Promise<T | null>;

const yawOf = async (page: Page) => {
  const d = (await call<number[]>(page, 'cameraDir'))!;
  return Math.atan2(d[0], d[2]);
};

test('Gå: en markerad sak flyttas och blicken står still; Titta med musen finns på raden', async ({ page }) => {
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
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.__rfEditorDebug!.select([]));

  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-walk').click();
  await expect(page.getByTestId('view-switch')).toHaveAttribute('data-view', 'walk', { timeout: 60000 });
  await expect(page.getByTestId('view-switch')).toContainText('Gå');
  await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 60000 });
  await expect.poll(async () => Math.round((await call<number[]>(page, 'camera'))?.[1] ?? 0), { timeout: 60000 }).toBe(1600);
  await expect(page.getByTestId('3d-mouse-look')).toBeVisible();
  await expect(page.getByTestId('3d-mouse-look')).toHaveAttribute('aria-pressed', 'false');

  // An armchair two metres ahead of where Gå stands you (it stands you there every time): placed on the plan.
  const eye = (await call<number[]>(page, 'camera'))!;
  const dir = (await call<number[]>(page, 'cameraDir'))!;
  const flat = Math.hypot(dir[0], dir[2]);
  const ahead = { x: eye[0] + (dir[0] / flat) * 2000, z: eye[2] + (dir[2] / flat) * 2000 };
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-plan').click();
  await expect(page.getByTestId('editor-v2-canvas')).toBeVisible({ timeout: 20000 });
  const id = await page.evaluate((ahead) => {
    const d = window.__rfEditorDebug as unknown as {
      execute: (c: string, p: unknown) => { id: string } | null;
      getScale: () => { pixelsPerMm: number };
      select: (ids: string[]) => void;
    };
    const ppm = d.getScale().pixelsPerMm || 0.1;
    const placed = d.execute('object.place', { definitionId: 'furniture_armchair', center: { x: ahead.x * ppm, y: ahead.z * ppm } });
    d.select([]);
    return placed?.id ?? null;
  }, ahead);
  expect(id).not.toBeNull();
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-walk').click();
  await expect.poll(() => call<Size>(page, 'sizeOf', id), { timeout: 60000 }).not.toBeNull();
  await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 60000 });
  await expect.poll(async () => Math.round((await call<number[]>(page, 'camera'))?.[1] ?? 0), { timeout: 60000 }).toBe(1600);
  await page.waitForTimeout(500);
  const a0 = (await call<Size>(page, 'sizeOf', id))!;
  expect(Math.hypot(a0.x - ahead.x, a0.z - ahead.z)).toBeLessThan(400);

  const box = (await page.locator('canvas').last().boundingBox())!;
  const on = (await call<P2>(page, 'screenAt', a0.x, a0.height * 0.5, a0.z))!;
  // The first click selects.
  await page.mouse.click(box.x + on.x, box.y + on.y);
  await expect.poll(() => call<string[]>(page, 'selectedIds'), { timeout: 5000 }).toEqual([id]);

  // A drag on the selected armchair moves it; the head stands still.
  const yaw0 = await yawOf(page);
  await page.mouse.move(box.x + on.x, box.y + on.y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(box.x + on.x + i * 15, box.y + on.y, { steps: 2 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  expect(Math.abs((await yawOf(page)) - yaw0)).toBeLessThan(0.001);
  const a1 = (await call<Size>(page, 'sizeOf', id))!;
  expect(Math.hypot(a1.x - a0.x, a1.z - a0.z)).toBeGreaterThan(100);

  // A drag on the floor beside it still turns the head.
  await page.mouse.move(box.x + 40, box.y + box.height - 40);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(box.x + 40 + i * 15, box.y + box.height - 40, { steps: 2 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  expect(Math.abs((await yawOf(page)) - yaw0)).toBeGreaterThan(0.05);
});
