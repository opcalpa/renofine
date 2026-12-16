/**
 * A table in the opening between two rooms (Carl 16 dec, Gotlandsgatan: "dra ett matbord och placera det mellan denna
 * öppning"), in 3D with a real mouse: dragged to the middle of the opening it stands there, half in each room.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ timeout: 240_000 });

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
const sizeOf = async (page: Page, id: string) => (await call<Size>(page, 'sizeOf', id))!;
const screenAt = async (page: Page, p: [number, number, number]) => (await call<P2>(page, 'screenAt', ...p))!;

/** The card empties its field as it opens, so on a busy machine the first typing can land before that: try again. */
async function nameRoom(page: Page, name: string) {
  const field = page.getByRole('dialog').getByPlaceholder(/Vardagsrum/);
  await expect(field).toBeVisible({ timeout: 15000 });
  await expect(async () => {
    if (await field.isHidden()) return;
    await field.fill(name, { timeout: 3000 });
    await page.getByRole('dialog').getByRole('button', { name: 'Spara' }).click({ timeout: 3000 });
    await expect(field).toBeHidden({ timeout: 3000 });
  }).toPass({ timeout: 60000 });
}

test('3D: matbordet dras in i öppningen mellan rummen och står kvar mitt i den', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const { c, ppm } = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    const ppm = (window.__rfEditorDebug!.getScale() as { pixelsPerMm: number }).pixelsPerMm;
    return { c: { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom }, ppm };
  });
  const h = { x: 3000 * ppm, y: 2000 * ppm };
  await page.evaluate(([c, h]) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - h.x, y: c.y - h.y }, { x: c.x + h.x, y: c.y - h.y }, { x: c.x + h.x, y: c.y + h.y }, { x: c.x - h.x, y: c.y + h.y }, { x: c.x - h.x, y: c.y - h.y }],
      thicknessMM: 120,
    });
  }, [c, h] as const);
  await nameRoom(page, 'Kök');
  await page.evaluate(([c, h]) => {
    window.__rfEditorDebug!.execute('wall.draw', { points: [{ x: c.x, y: c.y - h.y }, { x: c.x, y: c.y + h.y }], thicknessMM: 120 });
  }, [c, h] as const);
  await nameRoom(page, 'Vardagsrum');
  const midMM = c.x / ppm;

  const table = await page.evaluate(([c, ppm]) => {
    const d = window.__rfEditorDebug!;
    const all = () => d.getShapes() as unknown as { id: string; type: string; coordinates: { x1: number; x2: number }; metadata: Record<string, unknown> }[];
    const wall = all().find((s) => s.type === 'wall' && Math.abs(s.coordinates.x1 - c.x) < 1 && Math.abs(s.coordinates.x2 - c.x) < 1)!;
    d.execute('opening.add', { wallId: wall.id, kind: 'passage', t: 0.5, widthMM: 2400 });
    const id = (d.placeObject('furniture_dining_table', { x: c.x - 1500 * ppm, y: c.y }) as unknown as { id: string }).id;
    d.select([]);
    return id;
  }, [c, ppm] as const);
  const kinds = await page.evaluate(() => (window.__rfEditorDebug!.getShapes() as unknown as { openingKind?: string }[]).map((s) => s.openingKind).filter(Boolean));
  expect(kinds).toEqual(['passage']);

  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect.poll(() => call(page, 'counts'), { timeout: 60000 }).toMatchObject({ objects: 1 });
  await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 30000 });
  const t0 = await sizeOf(page, table);
  // From inside the kitchen's side, over the kitchen's outer wall, looking through the opening.
  await page.evaluate(([x, z]) => (window as unknown as { __rf3d: Look }).__rf3d.look([x - 2500, 7000, z + 3500], [x, 0, z]), [midMM, t0.z] as const);
  await page.waitForTimeout(500);
  const box = (await page.locator('canvas').last().boundingBox())!;
  const top = t0.bottom + t0.height;
  const from = await screenAt(page, [t0.x, top, t0.z]);
  await expect(async () => {
    await page.mouse.click(box.x + from.x, box.y + from.y);
    await expect.poll(() => call<string[]>(page, 'selectedIds'), { timeout: 2000 }).toEqual([table]);
  }).toPass({ timeout: 30000 });
  const to = await screenAt(page, [midMM, top, t0.z]);
  await page.mouse.move(box.x + from.x, box.y + from.y);
  await page.mouse.down();
  await page.mouse.move(box.x + to.x, box.y + to.y, { steps: 30 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/opening.png` });
  const t1 = await sizeOf(page, table);
  expect(Math.abs(t1.x - midMM), 'bordets mitt i öppningen').toBeLessThan(80);
  expect(Math.abs(t1.z - t0.z)).toBeLessThan(80);
});
