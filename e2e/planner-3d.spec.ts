/**
 * 3D, the view that had no test (Playwright's Chrome has no GPU; SwiftShader
 * gives it WebGL in software). Measured through the scene, not the pixels:
 * what was drawn, where the camera stands, which wall is cut down.
 * - the plan's walls, room and cabinet are all in the scene
 * - a drag turns the camera
 * - seen low from outside, the wall between camera and room is cut to a stub;
 *   seen from above, nothing is cut
 * - a click on the cabinet's front selects it in the shared store; a click on
 *   the worktop over it (from above) opens Bänkskivedetaljer
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });

type Look = { look: (from: [number, number, number], at: [number, number, number]) => void };
/** Call a method on the dev-only 3D scene handle; null until the scene is up. */
const scene = <T,>(page: Page, method: 'counts' | 'cut' | 'camera' | 'selected' | 'screenOf' | 'frontOf' | 'worktops', arg?: string) =>
  page.evaluate(
    ([m, a]) => {
      const s = (window as unknown as { __rf3dScene?: Record<string, (x?: string) => unknown> }).__rf3dScene;
      return (s ? s[m](a) : null) as unknown;
    },
    [method, arg] as const,
  ) as Promise<T | null>;

test('3D: väggar, rum och skåp syns, drag vrider kameran, väggen framför fälls, klick markerar', async ({ page }) => {
  // Opening the demo alone takes ~13 s when the machine is loaded; the scene needs ~40 s then.
  test.setTimeout(90000);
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
  await expect(naming).toBeVisible();
  await naming.getByPlaceholder(/Vardagsrum/).fill('Kök');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();
  await page.evaluate((c) => {
    const v = window.__rfEditorDebug!.getView();
    const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
    const rect = container.getBoundingClientRect();
    const dt = new DataTransfer();
    dt.setData('application/x-renofine-object', 'base_cabinet');
    const at = { clientX: rect.left + c.x * v.zoom + v.panX, clientY: rect.top + (c.y + 160) * v.zoom + v.panY };
    for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
  }, c);
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => (s as { name?: string }).name === 'Underskåp').length)).toBe(1);
  const ids = await page.evaluate(() => {
    const shapes = window.__rfEditorDebug!.getShapes();
    const walls = shapes.filter((s) => s.type === 'wall') as unknown as { id: string; coordinates: { y1: number; y2: number } }[];
    const south = walls.reduce((a, b) => (b.coordinates.y1 + b.coordinates.y2 > a.coordinates.y1 + a.coordinates.y2 ? b : a));
    const cab = shapes.find((s) => (s as { name?: string }).name === 'Underskåp')!;
    return { south: south.id, cab: cab.id };
  });
  // The room's middle and south edge in mm (the plan's debug hook is gone in 3D).
  const mid = await page.evaluate(() => {
    const px = window.__rfEditorDebug!.getScale().pixelsPerMm || 0.1;
    const walls = window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall') as unknown as { coordinates: { x1: number; y1: number } }[];
    const xs = walls.map((w) => w.coordinates.x1 / px), ys = walls.map((w) => w.coordinates.y1 / px);
    return { x: (Math.min(...xs) + Math.max(...xs)) / 2, z: (Math.min(...ys) + Math.max(...ys)) / 2, maxZ: Math.max(...ys) };
  });
  await page.keyboard.press('Escape');

  await page.getByTestId('view-3d').click();
  await expect.poll(() => scene(page, 'counts'), { timeout: 20000 }).toEqual({ walls: 4, rooms: 1, openings: 0, objects: 1, worktops: 1 });
  // The worktop lies on the cabinet: as long as it, 20 past its front, on top of it.
  expect(await scene(page, 'worktops')).toEqual([{ ids: [ids.cab], length: 600, depth: 620, thickness: 30, bottom: 870, color: null }]);

  // A drag turns the camera.
  const canvas = page.locator('canvas').last();
  const box = (await canvas.boundingBox())!;
  const before = await scene<number[]>(page, 'camera');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2 + 20, { steps: 8 });
  await page.mouse.up();
  await expect.poll(async () => {
    const after = await scene<number[]>(page, 'camera');
    return Math.hypot(after![0] - before![0], after![1] - before![1], after![2] - before![2]);
  }).toBeGreaterThan(200);

  // Low and outside, south of the room, looking at its middle: the south wall is cut.
  await page.evaluate((m) => (window as unknown as { __rf3d: Look }).__rf3d.look([m.x, 1600, m.maxZ + 6000], [m.x, 0, m.z]), mid);
  await expect.poll(() => scene(page, 'cut')).toContain(ids.south);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });

  // From straight above nothing stands in the way.
  await page.evaluate((m) => (window as unknown as { __rf3d: Look }).__rf3d.look([m.x, 15000, m.z + 1], [m.x, 0, m.z]), mid);
  await expect.poll(() => scene(page, 'cut')).toEqual([]);

  // From above, the cabinet's top is the worktop: a click there opens Bänkskivedetaljer.
  const top = await scene<{ x: number; y: number }>(page, 'screenOf', ids.cab);
  await page.mouse.click(box.x + top!.x, box.y + top!.y);
  await expect(page.getByTestId('worktop-details-panel')).toBeVisible();
  await expect(page.getByTestId('worktop-details-size')).toContainText('600 × 620 × 30');

  // Seen from the room, a click on the cabinet's front selects it — the same selection as the plan.
  await page.evaluate((m) => (window as unknown as { __rf3d: Look }).__rf3d.look([m.x, 1200, m.z - 1500], [m.x, 500, m.maxZ]), mid);
  // The open panel took width from the canvas: measure it again.
  await page.waitForTimeout(300);
  const box2 = (await canvas.boundingBox())!;
  const front = await scene<{ x: number; y: number }>(page, 'frontOf', ids.cab);
  await page.mouse.click(box2.x + front!.x, box2.y + front!.y);
  await expect.poll(() => scene(page, 'selected')).toBe(ids.cab);
  await expect(page.getByTestId('worktop-details-panel')).toBeHidden();
  if (process.env.SHOT_WORKTOP) {
    await page.waitForTimeout(800);
    await page.screenshot({ path: process.env.SHOT_WORKTOP });
  }
});
