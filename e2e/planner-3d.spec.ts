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
// Software GL draws every frame on the CPU: a scene and a drag take seconds, not milliseconds.
test.describe.configure({ timeout: 120_000 });

type Look = { look: (from: [number, number, number], at: [number, number, number]) => void };
/** Call a method on the dev-only 3D scene handle; null until the scene is up. */
const scene = <T,>(page: Page, method: 'counts' | 'cut' | 'camera' | 'target' | 'selected' | 'screenOf' | 'frontOf' | 'worktops' | 'objects', arg?: string) =>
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

  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect.poll(() => scene(page, 'counts'), { timeout: 60000 }).toEqual({ walls: 4, rooms: 1, openings: 0, objects: 1, worktops: 1 });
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
  // The open panel took width from the canvas: measure it again once the scene has its new size
  // (software GL can take a few frames, so measure and click until the click lands).
  await expect(async () => {
    const box2 = (await canvas.boundingBox())!;
    const front = await scene<{ x: number; y: number }>(page, 'frontOf', ids.cab);
    await page.mouse.click(box2.x + front!.x, box2.y + front!.y);
    await expect.poll(() => scene(page, 'selected'), { timeout: 2000 }).toBe(ids.cab);
  }).toPass({ timeout: 30000 });
  await expect(page.getByTestId('worktop-details-panel')).toBeHidden();
  if (process.env.SHOT_WORKTOP) {
    await page.waitForTimeout(800);
    await page.screenshot({ path: process.env.SHOT_WORKTOP });
  }
});

/** A point of the scene (mm, y up) on the canvas, px. */
const screenAt = (page: Page, p: [number, number, number]) =>
  page.evaluate((q) => (window as unknown as { __rf3dScene: { screenAt: (x: number, y: number, z: number) => { x: number; y: number } } }).__rf3dScene.screenAt(...q), p);
type Obj = { id: string; x: number; z: number; wallId: string | null };
const objects3d = (page: Page) => scene<Obj[]>(page, 'objects');

test('3D: ställ in ett objekt ur biblioteket på golvet, dra det till andra väggen, ångra båda', async ({ page }) => {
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
  const room = await page.evaluate(() => {
    const px = window.__rfEditorDebug!.getScale().pixelsPerMm || 0.1;
    const walls = window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall') as unknown as { id: string; coordinates: { x1: number; y1: number; y2: number } }[];
    const xs = walls.map((w) => w.coordinates.x1 / px), ys = walls.map((w) => w.coordinates.y1 / px);
    const north = walls.reduce((a, b) => (b.coordinates.y1 + b.coordinates.y2 < a.coordinates.y1 + a.coordinates.y2 ? b : a));
    const south = walls.reduce((a, b) => (b.coordinates.y1 + b.coordinates.y2 > a.coordinates.y1 + a.coordinates.y2 ? b : a));
    return { x: (Math.min(...xs) + Math.max(...xs)) / 2, z: (Math.min(...ys) + Math.max(...ys)) / 2, minZ: Math.min(...ys), maxZ: Math.max(...ys), north: north.id, south: south.id };
  });
  await page.keyboard.press('Escape');

  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  // "Bygger 3D-vyn…" stands until the scene is up, then goes.
  await expect.poll(() => scene(page, 'counts'), { timeout: 60000 }).toMatchObject({ walls: 4, objects: 0 });
  await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 20000 });
  await page.evaluate((m) => (window as unknown as { __rf3d: Look }).__rf3d.look([m.x, 9000, m.z + 1], [m.x, 0, m.z]), room);
  await page.waitForTimeout(300);
  const canvas = page.locator('canvas').last();
  const box = (await canvas.boundingBox())!;

  // The library opens in 3D; a pick says where to click, a click on the floor sets it down.
  await page.getByTestId('tool-objects').click();
  await page.getByPlaceholder(/Sök objekt/).fill('Underskåp');
  await page.getByTitle('Underskåp', { exact: true }).first().click();
  await expect(page.getByTestId('3d-place-hint')).toContainText('Underskåp');
  // The library closes on the pick; under software GL its fade-out takes a while and would catch the click.
  await expect(page.getByPlaceholder(/Sök objekt/)).toBeHidden();
  const nearSouth = await screenAt(page, [room.x, 0, room.maxZ - 400]);
  await page.mouse.move(box.x + nearSouth.x, box.y + nearSouth.y);
  await page.mouse.click(box.x + nearSouth.x, box.y + nearSouth.y);
  await expect.poll(async () => (await objects3d(page))?.length).toBe(1);
  await expect(page.getByTestId('3d-place-hint')).toBeHidden();
  const placed = (await objects3d(page))![0];
  // The same wall snap as the plan: its back on the south wall, and it is the selection.
  expect(placed.wallId).toBe(room.south);
  expect(await scene(page, 'selected')).toBe(placed.id);

  // A drag moves it to the north wall; the camera stands still meanwhile.
  const camBefore = await scene<number[]>(page, 'camera');
  const from = await scene<{ x: number; y: number }>(page, 'screenOf', placed.id);
  const to = await screenAt(page, [room.x, 870, room.minZ + 400]);
  await page.mouse.move(box.x + from!.x, box.y + from!.y);
  await page.mouse.down();
  await page.mouse.move(box.x + to.x, box.y + to.y, { steps: 12 });
  await page.mouse.up();
  // A move never turns (dom 8 dec, L2): its back faces south, so at the north wall it stands free, front to the wall,
  // without turning half round onto it.
  await expect.poll(async () => (await objects3d(page))![0].z).toBeLessThan(placed.z - 1000);
  const moved = (await objects3d(page))![0];
  expect(moved.wallId).not.toBe(room.north);
  expect(await scene<number[]>(page, 'camera')).toEqual(camBefore);
  expect(await scene(page, 'selected')).toBe(placed.id);

  // One Ångra per step, in the history the plan shares: the move, then the placing.
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await objects3d(page))![0]).toEqual(placed);
  await page.getByTestId('tool-undo').click();
  await expect.poll(async () => (await objects3d(page))?.length).toBe(0);
  if (process.env.SHOT_EDIT) await page.screenshot({ path: process.env.SHOT_EDIT });
});

type Ui = { setFocusRoomId: (id: string | null) => void; setWalkRoomId: (id: string | null) => void };
/** The demo's largest room: its id and its box (mm). */
const largestRoom = (page: Page) =>
  page.evaluate(() => {
    const px = (window.__rfEditorDebug as unknown as { getScale: () => { pixelsPerMm: number } }).getScale().pixelsPerMm || 0.1;
    const rooms = window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'room') as unknown as { id: string; coordinates: { points: { x: number; y: number }[] } }[];
    const box = (r: (typeof rooms)[number]) => {
      const xs = r.coordinates.points.map((p) => p.x / px), ys = r.coordinates.points.map((p) => p.y / px);
      return { id: r.id, minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...ys), maxZ: Math.max(...ys) };
    };
    return rooms.map(box).reduce((a, b) => ((b.maxX - b.minX) * (b.maxZ - b.minZ) > (a.maxX - a.minX) * (a.maxZ - a.minZ) ? b : a));
  });

test('3D från rummets meny: inramat mot rummet, eller gå runt inne i det i ögonhöjd', async ({ page }) => {
  await openDemoPlanner(page);
  const room = await largestRoom(page);
  const inside = (x: number, z: number) => x > room.minX && x < room.maxX && z > room.minZ && z < room.maxZ;

  // "Gå runt": walk mode, standing inside the room at eye height.
  await page.evaluate((id) => (window.__rfEditorDebug as unknown as { getUi: () => Ui }).getUi().setWalkRoomId(id), room.id);
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  // The 3D chunk loads first (no loading line yet), then the scene: wait for the bar, then the line to go.
  // Gå runt is the fourth view in the switcher (dom 14 dec § 5): it is the one pressed.
  await expect(page.getByTestId('view-switch')).toHaveAttribute('data-view', 'walk', { timeout: 60000 });
  await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 60000 });
  await expect(page.getByTestId('3d-mode-toggle')).toHaveCount(0);
  await expect.poll(async () => Math.round((await scene<number[]>(page, 'camera'))?.[1] ?? 0), { timeout: 60000 }).toBe(1600);
  const eye = (await scene<number[]>(page, 'camera'))!;
  expect(inside(eye[0], eye[2])).toBe(true);

  // Back on the plan, "3D" on the room: the orbit view framed on that room, not the whole flat.
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-plan').click();
  await page.evaluate((id) => (window.__rfEditorDebug as unknown as { getUi: () => Ui }).getUi().setFocusRoomId(id), room.id);
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 60000 });
  await expect.poll(async () => {
    const t = await scene<number[]>(page, 'target');
    return t ? inside(t[0], t[2]) : false;
  }, { timeout: 60000 }).toBe(true);
  const focused = (await scene<number[]>(page, 'camera'))!;
  const focusedTarget = (await scene<number[]>(page, 'target'))!;
  const focusedDistance = Math.hypot(focused[0] - focusedTarget[0], focused[1] - focusedTarget[1], focused[2] - focusedTarget[2]);

  // A sofa clicked mid-floor stands where it was clicked, not on a wall metres away (blind review 21 okt).
  const mid: [number, number, number] = [(room.minX + room.maxX) / 2, 0, (room.minZ + room.maxZ) / 2];
  const before = ((await objects3d(page)) ?? []).map((o) => o.id);
  await page.getByTestId('tool-objects').click();
  await page.getByPlaceholder(/Sök objekt/).fill('3-sits soffa');
  await page.getByTitle('3-sits soffa', { exact: true }).first().click();
  await expect(page.getByPlaceholder(/Sök objekt/)).toBeHidden();
  const canvasBox = (await page.locator('canvas').last().boundingBox())!;
  const p = await screenAt(page, mid);
  await page.mouse.move(canvasBox.x + p.x, canvasBox.y + p.y);
  await page.mouse.click(canvasBox.x + p.x, canvasBox.y + p.y);
  await expect.poll(async () => ((await objects3d(page)) ?? []).length).toBe(before.length + 1);
  const sofa = (await objects3d(page))!.find((o) => !before.includes(o.id))!;
  expect(sofa.wallId).toBeNull();
  expect(Math.hypot(sofa.x - mid[0], sofa.z - mid[2])).toBeLessThan(50);

  // Återställ vy shows the whole plan again: further out than the room's framing.
  await page.getByRole('button', { name: 'Återställ vy' }).click();
  await expect.poll(async () => {
    const c = (await scene<number[]>(page, 'camera'))!, t = (await scene<number[]>(page, 'target'))!;
    return Math.hypot(c[0] - t[0], c[1] - t[1], c[2] - t[2]);
  }).toBeGreaterThan(focusedDistance * 1.2);

  // Gå runt in the switcher stands you inside at eye height, and 3D takes you back out.
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-walk').click();
  await expect.poll(async () => Math.round((await scene<number[]>(page, 'camera'))?.[1] ?? 0), { timeout: 30000 }).toBe(1600);
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect(page.getByTestId('view-switch')).toHaveAttribute('data-view', '3d');
  await expect.poll(async () => Math.round((await scene<number[]>(page, 'camera'))?.[1] ?? 0), { timeout: 30000 }).not.toBe(1600);
});
