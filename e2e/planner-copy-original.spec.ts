/**
 * The original behind a copy (Carl 16 dec): an opening widened in a copied drawing shows its original as a dashed
 * ghost with its measure, in the plan and in 3D, and "Som i originalet" in its menu puts it back alone.
 * Unit laws: tests/unit/originalParts.test.ts.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ timeout: 240_000 });

type Shape = { id: string; type: string; parentWallId?: string; positionOnWall?: number; metadata?: Record<string, unknown>; coordinates: { x1: number; y1: number; x2: number; y2: number } };
const shapes = (page: Page) => page.evaluate(() => window.__rfEditorDebug!.getShapes() as unknown as Shape[]);

/** A home of two rooms with a 900 door between them, copied beside itself; the copy's door widened to 2 400. */
async function copiedHomeWithWideDoor(page: Page) {
  await openDemoPlanner(page, { blank: true });
  return page.evaluate(() => {
    const d = window.__rfEditorDebug!;
    const v = d.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    const ppm = (d.getScale() as { pixelsPerMm: number }).pixelsPerMm;
    const c = { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
    const mm = (x: number, y: number) => ({ x: c.x + x * ppm, y: c.y + y * ppm });
    d.execute('wall.draw', { points: [mm(-6000, -2000), mm(0, -2000), mm(0, 2000), mm(-6000, 2000), mm(-6000, -2000)] });
    d.execute('wall.draw', { points: [mm(-3000, -2000), mm(-3000, 2000)] });
    const all = () => d.getShapes() as unknown as Shape[];
    const middle = all().find((s) => s.type === 'wall' && Math.abs(s.coordinates.x1 - s.coordinates.x2) < 1)!;
    const door = d.execute('opening.add', { wallId: middle.id, kind: 'door', t: 0.5, widthMM: 900 }) as { id: string };
    const copies = d.execute('selection.duplicate', { ids: all().map((s) => s.id) }) as string[];
    const copyDoor = all().find((s) => copies.includes(s.id) && s.metadata?.copiedFrom === door.id)!;
    d.execute('opening.setWidth', { id: copyDoor.id, widthMM: 2400 });
    return { door: door.id, copyDoor: copyDoor.id };
  });
}

/** Where on the screen an opening's middle is. */
const openingOnScreen = (page: Page, id: string) =>
  page.evaluate((id) => {
    const d = window.__rfEditorDebug!;
    const v = d.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    const all = d.getShapes() as unknown as Shape[];
    const o = all.find((s) => s.id === id)!;
    const w = all.find((s) => s.id === o.parentWallId)!.coordinates;
    const t = o.positionOnWall ?? 0.5;
    return { x: r.left + (w.x1 + (w.x2 - w.x1) * t) * v.zoom + v.panX, y: r.top + (w.y1 + (w.y2 - w.y1) * t) * v.zoom + v.panY };
  }, id);

const widthOf = async (page: Page, id: string) => (await shapes(page)).find((s) => s.id === id)!.metadata?.widthMM;

test('a widened opening in a copy shows the original and goes back alone, in the plan and in 3D', async ({ page }) => {
  const { door, copyDoor } = await copiedHomeWithWideDoor(page);
  // The copy in view, the door in the middle.
  await page.evaluate((id) => {
    const d = window.__rfEditorDebug!;
    const all = d.getShapes() as unknown as Shape[];
    const o = all.find((s) => s.id === id)!;
    const w = all.find((s) => s.id === o.parentWallId)!.coordinates;
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    const zoom = d.getView().zoom * 1.6;
    d.setView({ zoom, panX: r.width / 2 - ((w.x1 + w.x2) / 2) * zoom, panY: r.height / 2 - ((w.y1 + w.y2) / 2) * zoom });
    d.select([id]);
  }, copyDoor);

  const at = await openingOnScreen(page, copyDoor);
  await page.mouse.click(at.x, at.y, { button: 'right' });
  const row = page.getByTestId('original-back');
  await expect(row).toBeVisible();
  await expect(row).toContainText('900');
  await page.screenshot({ path: 'test-results/copy-original-plan.png' });
  await row.click();
  await expect.poll(() => widthOf(page, copyDoor)).toBe(900);
  expect(await widthOf(page, door)).toBe(900);
  await expect(page.getByTestId('original-back')).toHaveCount(0);

  // Ångra gives the wide door back; in 3D its original stands dashed in the wall with the same measure.
  await page.keyboard.press('Meta+z');
  await expect.poll(() => widthOf(page, copyDoor)).toBe(2400);
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), copyDoor);
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 60000 });
  await expect(page.getByTestId('original-ghost-3d')).toContainText('900 × 2 100 mm', { timeout: 30000 });
  await page.screenshot({ path: 'test-results/copy-original-3d.png' });
});
