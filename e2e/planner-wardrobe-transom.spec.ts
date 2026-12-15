/**
 * Carl 15 dec, a real flat: "sovrummet har 3 identiska garderober med överskåp" and "dörrposten in till köket har en
 * ovanpåliggande mindre glasfönsterruta i stället för vägg ovanför dörrkarmen". Three wardrobes get Överskåp: Upp
 * till taket, a door gets Ovanför dörren: Glas, both from their Detaljer, both saved on the thing; the wall view and
 * 3D draw them. SHOTS=<dir> keeps screenshots of both views.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ locale: 'sv-SE', launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ timeout: 180_000 });

type Shape = { id: string; type: string; coordinates?: { x1?: number; y1?: number }; wallRelative?: { height: number }; metadata?: Record<string, unknown>; heightMM?: number };
const U = 0.1;
const W = 3200;
const D = 2400;
const O = 100;
const h = 60;

const shapes = (page: Page) => page.evaluate(() => window.__rfEditorDebug!.getShapes() as unknown as Shape[]);
const get = async (page: Page, id: string) => (await shapes(page)).find((s) => s.id === id)!;
const shot = (page: Page, name: string) => (process.env.SHOTS ? page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }) : Promise.resolve());

async function blankBedroom(page: Page) {
  await openDemoPlanner(page, { blank: true });
  await page.evaluate(
    (pts) => window.__rfEditorDebug!.execute('wall.draw', { points: pts, thicknessMM: 120 }),
    [[-h, -h], [W + h, -h], [W + h, D + h], [-h, D + h], [-h, -h]].map(([x, y]) => ({ x: O + x * U, y: O + y * U })),
  );
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Sovrum');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden({ timeout: 15000 });
}

async function drop(page: Page, defId: string, xMM: number): Promise<string> {
  const before = (await shapes(page)).map((s) => s.id);
  await page.evaluate(
    ({ defId, wx, wy }) => {
      const v = window.__rfEditorDebug!.getView();
      const c = document.querySelector('[data-testid="editor-v2-canvas"]')!;
      const r = c.getBoundingClientRect();
      const dt = new DataTransfer();
      dt.setData('application/x-renofine-object', defId);
      const at = { clientX: r.left + wx * v.zoom + v.panX, clientY: r.top + wy * v.zoom + v.panY };
      for (const t of ['dragover', 'drop']) c.dispatchEvent(new DragEvent(t, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
    },
    { defId, wx: O + xMM * U, wy: O + 350 * U },
  );
  await expect.poll(async () => (await shapes(page)).length).toBeGreaterThan(before.length);
  await page.keyboard.press('Escape');
  return (await shapes(page)).find((s) => !before.includes(s.id) && s.metadata?.unifiedObjectId === defId)!.id;
}

/** The wall whose centre line runs along y (mm, room frame). */
const wallAt = async (page: Page, yMM: number) =>
  (await shapes(page)).find((s) => s.type === 'wall' && Math.abs((s.coordinates?.y1 ?? -1e9) - (O + yMM * U)) < 1 && Math.abs((s.coordinates as { y2?: number }).y2! - (O + yMM * U)) < 1)!;

async function openWallView(page: Page, yMM: number) {
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  const at = await page.evaluate(
    ({ x, y }) => {
      const v = window.__rfEditorDebug!.getView();
      const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
      return { x: r.left + x * v.zoom + v.panX, y: r.top + y * v.zoom + v.panY };
    },
    // A quarter along: the middle may be a door, and a double-click there opens the door's details.
    { x: O + (W / 4) * U, y: O + yMM * U },
  );
  await page.mouse.dblclick(at.x, at.y);
  await page.getByTestId('wall-details-show-elevation').click();
  await expect(page.locator('[data-elevation-objects]')).toBeVisible();
  await page.waitForTimeout(800);
}

async function toPlan(page: Page) {
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-plan').click();
  await expect.poll(() => page.evaluate(() => !!window.__rfEditorDebug)).toBe(true);
}

async function to3d(page: Page, from: [number, number, number], at: [number, number, number]) {
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 60000 });
  await expect.poll(() => page.evaluate(() => !!(window as unknown as { __rf3dScene?: unknown }).__rf3dScene), { timeout: 30000 }).toBe(true);
  await page.evaluate(({ from, at }) => (window as unknown as { __rf3dScene: { lookFrom: (f: number[], a: number[]) => void } }).__rf3dScene.lookFrom(from, at), { from, at });
  await page.waitForTimeout(1500);
}

test('tre garderober med överskåp upp till taket, en dörr med glas ovanför', async ({ page }) => {
  await blankBedroom(page);
  const north = await wallAt(page, -h);
  const south = await wallAt(page, D + h);
  const ceiling = north.heightMM ?? 2400;

  // Three wardrobes side by side along the north wall.
  const ids: string[] = [];
  for (const x of [500, 1500, 2500]) ids.push(await drop(page, 'furniture_wardrobe', x));

  // Överskåp: Upp till taket, from each wardrobe's Detaljer.
  for (const id of ids) {
    await page.evaluate((id) => window.__rfEditorDebug!.getUi().setObjectDetailsId(id), id);
    const panel = page.getByTestId('object-details-panel');
    await expect(panel).toBeVisible();
    await expect(page.getByTestId('row-object-top-cabinet-value')).toHaveText('Inget');
    await page.getByTestId('row-object-top-cabinet-toggle').click();
    await page.getByTestId('top-cabinet-ceiling').click();
    await expect(page.getByTestId('row-object-top-cabinet-value')).toContainText('Upp till taket');
    await page.evaluate(() => window.__rfEditorDebug!.getUi().setObjectDetailsId(null));
  }
  for (const id of ids) {
    const s = await get(page, id);
    expect(s.metadata?.topCabinet).toBe('ceiling');
    expect(s.metadata?.bodyMM).toBe(2100);
    expect(s.metadata?.elevationHeight).toBe(ceiling);
    expect(s.wallRelative?.height).toBe(ceiling);
  }

  // A door in the south wall, Ovanför dörren: Glas.
  const door = await page.evaluate((wallId) => {
    const d = window.__rfEditorDebug!;
    return (d.execute('opening.add', { wallId, t: 0.5, kind: 'door' }) as { id: string }).id;
  }, south.id);
  await page.evaluate((id) => (window.__rfEditorDebug!.getUi() as unknown as { setOpeningDetailsId: (i: string | null) => void }).setOpeningDetailsId(id), door);
  await expect(page.getByTestId('opening-details-panel')).toBeVisible();
  await expect(page.getByTestId('row-opening-above-value')).toHaveText('Vägg');
  await page.getByTestId('row-opening-above-toggle').click();
  await page.getByTestId('opening-above-glass').click();
  await expect(page.getByTestId('row-opening-above-value')).toHaveText('Glas');
  const d = await get(page, door);
  expect(d.metadata?.aboveDoor).toBe('glass');
  expect(d.metadata?.heightMM ?? 2100).toBe(2100);
  await page.evaluate(() => (window.__rfEditorDebug!.getUi() as unknown as { setOpeningDetailsId: (i: string | null) => void }).setOpeningDetailsId(null));

  // The ceiling goes up: the wardrobes follow it, the door stays as it is.
  await page.evaluate((ids) => window.__rfEditorDebug!.execute('wall.setHeight', { ids, heightMM: 2600 }), [north.id, south.id]);
  for (const id of ids) await expect.poll(async () => (await get(page, id)).metadata?.elevationHeight).toBe(2600);
  expect((await get(page, door)).metadata?.heightMM ?? 2100).toBe(2100);

  // The wall views.
  await openWallView(page, -h);
  await expect.poll(() => page.evaluate(() => {
    const stages = (window as unknown as { Konva: { stages: { find: (sel: string) => unknown[] }[] } }).Konva.stages;
    return stages.reduce((n, s) => n + s.find('.elevation-door').length, 0);
  })).toBe(0);
  await shot(page, 'wardrobes-wall-view');
  await toPlan(page);
  await openWallView(page, D + h);
  await expect.poll(() => page.evaluate(() => {
    const stages = (window as unknown as { Konva: { stages: { find: (sel: string) => unknown[] }[] } }).Konva.stages;
    return stages.reduce((n, s) => n + s.find('.elevation-transom').length, 0);
  })).toBe(1);
  await shot(page, 'door-transom-wall-view');
  await toPlan(page);

  // 3D: the wardrobes from the middle of the room, the door from inside it.
  // 3D runs in plan millimetres: the room starts O / U mm in.
  const M = O / U;
  await to3d(page, [M + W - 100, 1500, M + D - 100], [M + W / 2 - 300, 1300, M]);
  const sizes = await page.evaluate((ids) => ids.map((id) => (window as unknown as { __rf3dScene: { sizeOf: (i: string) => { height: number } } }).__rf3dScene.sizeOf(id).height), ids);
  expect(sizes).toEqual([2600, 2600, 2600]);
  await shot(page, 'wardrobes-3d');
  const opening3d = await page.evaluate((id) => (window as unknown as { __rf3dScene: { openingOf: (i: string) => { top: number; transomTop: number | null } | null } }).__rf3dScene.openingOf(id), door);
  expect(opening3d).toEqual({ bottom: 0, top: 2100, transomTop: 2600 });
  await page.evaluate(({ from, at }) => (window as unknown as { __rf3dScene: { lookFrom: (f: number[], a: number[]) => void } }).__rf3dScene.lookFrom(from, at), { from: [M + 300, 1400, M + 200], at: [M + W / 2, 1500, M + D + h] });
  await page.waitForTimeout(1500);
  await shot(page, 'door-transom-3d');
});
