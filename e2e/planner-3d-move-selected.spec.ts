/**
 * Moving in 3D (object-move-too-easy-3d-2026-11-26, Carl 26 nov: "objekt flyttas lite för enkelt … mitt skåp låst inne
 * i sängen"): a drag that starts on something not selected turns the camera and moves nothing; a selected armchair
 * dragged into the table ends beside it, never inside; the arrows nudge it 10 mm, Shift 100. A hand over what is
 * selected says before the drag that it will move (Carl 7 dec).
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ timeout: 150_000 });

type P2 = { x: number; y: number };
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
const sizeOf = (page: Page, id: string) => call<Size>(page, 'sizeOf', id);
const screenAt = (page: Page, p: [number, number, number]) => call<P2>(page, 'screenAt', ...p);

test('3D: bara det markerade flyttas, aldrig in i ett annat, pilarna finjusterar', async ({ page }) => {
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
  for (const [id, dx] of [['furniture_dining_table', -80], ['furniture_armchair', 120]] as const) {
    await page.evaluate(([c, id, dx]) => {
      const v = window.__rfEditorDebug!.getView();
      const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
      const rect = container.getBoundingClientRect();
      const dt = new DataTransfer();
      dt.setData('application/x-renofine-object', id as string);
      const at = { clientX: rect.left + (c.x + (dx as number)) * v.zoom + v.panX, clientY: rect.top + c.y * v.zoom + v.panY };
      for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
    }, [c, id, dx] as const);
  }
  const ids = await page.evaluate(() => {
    const shapes = window.__rfEditorDebug!.getShapes() as unknown as { id: string; metadata?: { unifiedObjectId?: string } }[];
    return { table: shapes.find((s) => s.metadata?.unifiedObjectId === 'furniture_dining_table')!.id, chair: shapes.find((s) => s.metadata?.unifiedObjectId === 'furniture_armchair')!.id };
  });
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.__rfEditorDebug!.select([]));

  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect.poll(() => call(page, 'counts'), { timeout: 60000 }).toMatchObject({ objects: 2 });
  await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 30000 });
  const t0 = (await sizeOf(page, ids.table))!;
  const a0 = (await sizeOf(page, ids.chair))!;
  // From above and in front, both in view.
  await page.evaluate(([t, a]) => (window as unknown as { __rf3d: Look }).__rf3d.look([(t.x + a.x) / 2, 3500, t.z + 2600], [(t.x + a.x) / 2, 0, t.z]), [t0, a0] as const);
  await page.waitForTimeout(500);
  const box = (await page.locator('canvas').last().boundingBox())!;

  // Not selected: the drag turns the camera, the armchair stays.
  const onChair = (await screenAt(page, [a0.x, a0.height * 0.4, a0.z]))!;
  const toTable = (await screenAt(page, [t0.x, a0.height * 0.4, t0.z]))!;
  await page.mouse.move(box.x + onChair.x, box.y + onChair.y);
  // Not selected: no hand, the drag turns the view.
  expect(await page.locator('canvas').last().evaluate((el) => (el as HTMLElement).style.cursor)).not.toBe('grab');
  await page.mouse.down();
  await page.mouse.move(box.x + toTable.x, box.y + toTable.y, { steps: 12 });
  await page.mouse.up();
  const a1 = (await sizeOf(page, ids.chair))!;
  expect([Math.round(a1.x), Math.round(a1.z)]).toEqual([Math.round(a0.x), Math.round(a0.z)]);

  // Selected with a click (the camera put back first): dragged onto the table, it ends beside it.
  await page.evaluate(([t, a]) => (window as unknown as { __rf3d: Look }).__rf3d.look([(t.x + a.x) / 2, 3500, t.z + 2600], [(t.x + a.x) / 2, 0, t.z]), [t0, a0] as const);
  await page.waitForTimeout(500);
  await expect(async () => {
    const at = (await call<P2>(page, 'screenOf', ids.chair))!;
    await page.mouse.click(box.x + at.x, box.y + at.y);
    await expect.poll(() => call(page, 'selectedIds'), { timeout: 2000 }).toEqual([ids.chair]);
  }).toPass({ timeout: 30000 });
  // Selected under the pointer: the hand comes at once, before any move.
  await expect.poll(() => page.locator('canvas').last().evaluate((el) => (el as HTMLElement).style.cursor)).toBe('grab');
  const from = (await screenAt(page, [a0.x, a0.height * 0.4, a0.z]))!;
  const to = (await screenAt(page, [t0.x + 150, a0.height * 0.4, t0.z]))!;
  await page.mouse.move(box.x + from.x, box.y + from.y);
  // The pointer says the drag will move it (Carl 7 dec): a hand over what is selected.
  await expect.poll(() => page.locator('canvas').last().evaluate((el) => (el as HTMLElement).style.cursor)).toBe('grab');
  await page.mouse.down();
  await page.mouse.move(box.x + to.x, box.y + to.y, { steps: 15 });
  await page.mouse.up();
  await expect.poll(async () => Math.round((await sizeOf(page, ids.chair))!.x)).not.toBe(Math.round(a0.x));
  const a2 = (await sizeOf(page, ids.chair))!;
  const apartX = Math.abs(a2.x - t0.x) >= (a2.width + t0.width) / 2 - 1;
  const apartZ = Math.abs(a2.z - t0.z) >= (a2.depth + t0.depth) / 2 - 1;
  expect(apartX || apartZ).toBe(true);

  // The arrows: 10 mm, Shift 100, on the floor.
  await page.keyboard.press('ArrowRight');
  await expect.poll(async () => { const a = (await sizeOf(page, ids.chair))!; return Math.round(Math.hypot(a.x - a2.x, a.z - a2.z)); }).toBe(10);
  await page.keyboard.press('Shift+ArrowRight');
  await expect.poll(async () => { const a = (await sizeOf(page, ids.chair))!; return Math.round(Math.hypot(a.x - a2.x, a.z - a2.z)); }).toBe(110);
});
