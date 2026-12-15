/**
 * 3D, wave 2b (planner-3d-edit-objects, last round; place-object-3d-outside-outer-wall):
 * - "Ställ in ett objekt": a click on the outer wall hangs the wall cabinet on
 *   the wall's face INSIDE the room, not on the outside of the house
 * - a free armchair widened by its side grip stops at the armchair beside it
 * - the details panel lies over the scene: the canvas keeps its width
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ timeout: 150_000 });

type P2 = { x: number; y: number };
type Size = { width: number; depth: number; height: number; bottom: number; x: number; z: number };
type Grip = { edge: string; at: [number, number, number] };
type Obj = { id: string; x: number; z: number; wallId: string | null };
type Look = { look: (from: [number, number, number], at: [number, number, number]) => void };

const call = <T,>(page: Page, method: string, ...args: unknown[]) =>
  page.evaluate(
    ([m, a]) => {
      const s = (window as unknown as { __rf3dScene?: Record<string, (...x: unknown[]) => unknown> }).__rf3dScene;
      return (s ? s[m as string](...(a as unknown[])) : null) as unknown;
    },
    [method, args] as const,
  ) as Promise<T | null>;

/** A blank plan with one 5 × 4 m room: every wall is an outer wall. */
async function room(page: Page) {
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
  await naming.getByPlaceholder(/Vardagsrum/).fill('Kök');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();
  const box = await page.evaluate(() => {
    const px = window.__rfEditorDebug!.getScale().pixelsPerMm || 0.1;
    const walls = window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall') as unknown as { id: string; coordinates: { x1: number; y1: number; y2: number } }[];
    const xs = walls.map((w) => w.coordinates.x1 / px), ys = walls.map((w) => w.coordinates.y1 / px);
    const south = walls.reduce((a, b) => (b.coordinates.y1 + b.coordinates.y2 > a.coordinates.y1 + a.coordinates.y2 ? b : a));
    return { x: (Math.min(...xs) + Math.max(...xs)) / 2, z: (Math.min(...ys) + Math.max(...ys)) / 2, minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...ys), maxZ: Math.max(...ys), south: south.id };
  });
  return { c, room: box };
}

async function open3d(page: Page, objects: number) {
  await page.keyboard.press('Escape');
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect.poll(() => call(page, 'counts'), { timeout: 60000 }).toMatchObject({ walls: 4, objects });
  await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 30000 });
}

test('3D: ett klick på ytterväggen hänger överskåpet på insidan, i rummet', async ({ page }) => {
  const { room: r } = await room(page);
  await open3d(page, 0);
  // Standing in the room, looking at the south wall.
  await page.evaluate((m) => (window as unknown as { __rf3d: Look }).__rf3d.look([m.x, 1600, m.z - 800], [m.x, 1600, m.maxZ]), r);
  await page.waitForTimeout(500);
  const canvas = page.locator('canvas').last();
  const box = (await canvas.boundingBox())!;

  await page.getByTestId('tool-objects').click();
  await page.getByPlaceholder(/Sök objekt/).fill('Överskåp');
  await page.getByTitle('Överskåp', { exact: true }).first().click();
  await expect(page.getByTestId('3d-place-hint')).toContainText('Överskåp');
  await expect(page.getByPlaceholder(/Sök objekt/)).toBeHidden();
  // On the wall's inner face, 1.8 m up: the ray would meet the floor outside the house.
  const onWall = (await call<P2>(page, 'screenAt', r.x + 300, 1800, r.maxZ - 60))!;
  await page.mouse.move(box.x + onWall.x, box.y + onWall.y);
  await page.mouse.click(box.x + onWall.x, box.y + onWall.y);
  await expect.poll(async () => ((await call<Obj[]>(page, 'objects')) ?? []).length).toBe(1);
  const placed = (await call<Obj[]>(page, 'objects'))![0];
  expect(placed.wallId).toBe(r.south);
  // Its centre inside the room's outline, its back on the inner face (half its 370 depth in).
  expect(placed.z).toBeLessThan(r.maxZ - 60);
  expect(placed.z).toBeGreaterThan(r.minZ);
  expect(placed.x).toBeGreaterThan(r.minX);
  expect(placed.x).toBeLessThan(r.maxX);
  expect(Math.abs(placed.z - (r.maxZ - 60 - 185))).toBeLessThan(5);
  expect((await call<Size>(page, 'sizeOf', placed.id))!.bottom).toBe(1400);
  if (process.env.SHOT_PLACE) await page.screenshot({ path: process.env.SHOT_PLACE });

  // Again from the middle of the room, the wall standing whole (the click lands on the wall itself, not over its stub).
  await page.keyboard.press('Control+z');
  await expect.poll(async () => ((await call<Obj[]>(page, 'objects')) ?? []).length).toBe(0);
  await page.evaluate((m) => (window as unknown as { __rf3d: Look }).__rf3d.look([m.x, 1500, m.minZ + 400], [m.x, 1000, m.z]), r);
  await page.waitForTimeout(500);
  expect(await call<string[]>(page, 'cut')).not.toContain(r.south);
  await page.getByTestId('tool-objects').click();
  await page.getByPlaceholder(/Sök objekt/).fill('Överskåp');
  await page.getByTitle('Överskåp', { exact: true }).first().click();
  await expect(page.getByPlaceholder(/Sök objekt/)).toBeHidden();
  const whole = (await call<P2>(page, 'screenAt', r.x - 300, 1300, r.maxZ - 60))!;
  await page.mouse.move(box.x + whole.x, box.y + whole.y);
  await page.mouse.click(box.x + whole.x, box.y + whole.y);
  await expect.poll(async () => ((await call<Obj[]>(page, 'objects')) ?? []).length).toBe(1);
  const again = (await call<Obj[]>(page, 'objects'))![0];
  expect(again.wallId).toBe(r.south);
  expect(Math.abs(again.z - (r.maxZ - 60 - 185))).toBeLessThan(5);
});

test('3D: en fristående fåtölj som dras bredare stannar mot grannen; panelen ligger över scenen', async ({ page }) => {
  const { c } = await room(page);
  for (const dx of [-60, 60]) {
    await page.evaluate(([c, dx]) => {
      const v = window.__rfEditorDebug!.getView();
      const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
      const rect = container.getBoundingClientRect();
      const dt = new DataTransfer();
      dt.setData('application/x-renofine-object', 'furniture_armchair');
      const at = { clientX: rect.left + (c.x + dx) * v.zoom + v.panX, clientY: rect.top + c.y * v.zoom + v.panY };
      for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
    }, [c, dx] as const);
  }
  const ids = await page.evaluate(() =>
    (window.__rfEditorDebug!.getShapes() as unknown as { id: string; metadata?: { unifiedObjectId?: string; placementX?: number } }[])
      .filter((s) => s.metadata?.unifiedObjectId === 'furniture_armchair')
      .sort((a, b) => a.metadata!.placementX! - b.metadata!.placementX!)
      .map((s) => s.id),
  );
  expect(ids).toHaveLength(2);
  await open3d(page, 2);
  const [left, right] = ids;
  const a = (await call<Size>(page, 'sizeOf', left))!, b = (await call<Size>(page, 'sizeOf', right))!;
  await page.evaluate((m) => (window as unknown as { __rf3d: Look }).__rf3d.look([m.x, 2600, m.z - 2600], [m.x, 300, m.z]), { x: (a.x + b.x) / 2, z: a.z });
  await page.waitForTimeout(500);
  const canvas = page.locator('canvas').last();
  const before = (await canvas.boundingBox())!;

  // Select the left one; its right grip pulled two metres out stops where the other begins.
  await expect(async () => {
    const box = (await canvas.boundingBox())!;
    const front = (await call<P2>(page, 'frontOf', left))!;
    await page.mouse.click(box.x + front.x, box.y + front.y);
    await expect.poll(() => call(page, 'selectedIds'), { timeout: 2000 }).toEqual([left]);
  }).toPass({ timeout: 30000 });
  const grips = (await call<Grip[]>(page, 'gripsOf', left))!;
  const gl = grips.find((g) => g.edge === 'left')!.at, gr = grips.find((g) => g.edge === 'right')!.at;
  const ux = (gr[0] - gl[0]) / a.width, uz = (gr[2] - gl[2]) / a.width;
  const grip = page.getByTestId('3d-grip-right');
  const from = (await grip.boundingBox())!;
  const target = (await call<P2>(page, 'screenAt', gr[0] + ux * 2000, gr[1], gr[2] + uz * 2000))!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(before.x + target.x, before.y + target.y, { steps: 12 });
  await page.mouse.up();
  const gap = Math.hypot(b.x - a.x, b.z - a.z) - a.width / 2 - b.width / 2;
  expect(gap).toBeGreaterThan(50);
  await expect.poll(async () => (await call<Size>(page, 'sizeOf', left))!.width).toBe(Math.round(a.width + gap));
  // The other one has not moved.
  expect(await call<Size>(page, 'sizeOf', right)).toEqual(b);

  // A double-click opens the details over the scene: the canvas is as wide as before.
  const front = (await call<P2>(page, 'frontOf', left))!;
  await page.mouse.dblclick(before.x + front.x, before.y + front.y);
  await expect(page.getByTestId('object-details-panel')).toBeVisible();
  expect((await canvas.boundingBox())!.width).toBe(before.width);
});
