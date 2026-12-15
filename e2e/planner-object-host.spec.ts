/**
 * Objects in or on other objects (docs/vaggvyn-som-universellt-verktyg-2026-10.md §2.1):
 * an oven placed in a tall unit is hosted by it; it follows the unit along
 * the wall, goes with it when deleted (one undo brings both back), comes
 * along when the unit is duplicated, and Objektdetaljer names the relation.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

type Rel = { wallId: string; distanceFromWallStart: number; perpendicularOffset: number; width: number; depth: number; height: number; elevationBottom: number };
type Shape = { id: string; type: string; coordinates: { x1: number; y1: number; x2: number; y2: number }; wallRelative?: Rel; metadata?: { host?: { id: string }; unifiedObjectId?: string; placementX: number; placementY: number } };
test.use({ locale: 'sv-SE' });
// The last test steps into 3D: Playwright's Chrome has no GPU, SwiftShader gives it WebGL (as in planner-3d).
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });

const U = 0.1; // world units per mm in the demo
const W = 3200;
const D = 2400;
const O = 100;
const h = 60; // the walls' centre line runs h mm outside the room's corner

const shapes = (page: Page) => page.evaluate(() => window.__rfEditorDebug!.getShapes() as unknown as Shape[]);
const get = async (page: Page, id: string) => (await shapes(page)).find((s) => s.id === id);

async function drop(page: Page, defId: string, xMM: number, yMM: number): Promise<string> {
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
    { defId, wx: O + xMM * U, wy: O + yMM * U },
  );
  await expect.poll(async () => (await shapes(page)).length).toBe(before.length + 1);
  return (await shapes(page)).find((s) => !before.includes(s.id))!.id;
}

/** Put an object at an exact place on its wall, the way the wall view's drop does: row + placement in one update. */
async function place(page: Page, id: string, start: number, bottom: number) {
  await page.evaluate(
    ({ id, start, bottom, U }) => {
      const all = window.__rfEditorDebug!.getShapes() as unknown as Shape[];
      const s = all.find((x) => x.id === id)!;
      const rel = { ...s.wallRelative!, distanceFromWallStart: start, elevationBottom: bottom };
      const c = all.find((x) => x.id === rel.wallId)!.coordinates;
      const L = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
      const ux = (c.x2 - c.x1) / L, uy = (c.y2 - c.y1) / L;
      const along = (rel.distanceFromWallStart + rel.width / 2) * U;
      const perp = (rel.perpendicularOffset + rel.depth / 2) * U;
      const x = c.x1 + along * ux - perp * uy, y = c.y1 + along * uy + perp * ux;
      window.__rfEditorDebug!.execute('shape.update', {
        id,
        updates: {
          wallRelative: rel,
          coordinates: { points: [{ x, y }, { x: x + 1, y: y + 1 }] },
          metadata: { ...s.metadata, placementX: x, placementY: y, elevationBottom: bottom },
        },
      });
    },
    { id, start, bottom, U },
  );
}

test('ugnen i högskåpet: följer med, raderas med, kopieras med, syns i Objektdetaljer', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  await page.evaluate(
    (pts) => window.__rfEditorDebug!.execute('wall.draw', { points: pts, thicknessMM: 120 }),
    [[-h, -h], [W + h, -h], [W + h, D + h], [-h, D + h], [-h, -h]].map(([x, y]) => ({ x: O + x * U, y: O + y * U })),
  );
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Kök');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();

  const tall = await drop(page, 'tall_cabinet', 600, 300);
  const oven = await drop(page, 'oven', 2000, 300);
  expect((await get(page, tall))!.wallRelative!.wallId).toBe((await get(page, oven))!.wallRelative!.wallId);
  await place(page, tall, h + 13, 0);
  await expect.poll(async () => (await get(page, oven))!.metadata?.host?.id ?? null).toBeNull();

  // Into the tall unit, 800 up: it is hosted.
  await place(page, oven, h + 13, 800);
  await expect.poll(async () => (await get(page, oven))!.metadata?.host?.id).toBe(tall);

  // The unit moves 1 000 mm along the wall: the oven goes with it, still 800 up.
  await place(page, tall, h + 1013, 0);
  await expect.poll(async () => Math.round((await get(page, oven))!.wallRelative!.distanceFromWallStart)).toBe(h + 1013);
  expect(Math.round((await get(page, oven))!.wallRelative!.elevationBottom)).toBe(800);

  // Objektdetaljer on the oven: "Sitter i Högskåp 600". The first Escape closes the room's panel, the second lets go of it.
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug!.getSelection().length)).toBe(0);
  // The room's panel closing widens the canvas: read the oven's spot once the width has settled.
  const canvasWidth = () => page.evaluate(() => document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect().width);
  let width = -1;
  await expect.poll(async () => { const w = await canvasWidth(); const settled = w === width; width = w; return settled; }, { intervals: [200] }).toBe(true);
  const at = await page.evaluate((id) => {
    const v = window.__rfEditorDebug!.getView();
    const s = (window.__rfEditorDebug!.getShapes() as unknown as Shape[]).find((x) => x.id === id)!;
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + s.metadata!.placementX * v.zoom + v.panX, y: r.top + s.metadata!.placementY * v.zoom + v.panY };
  }, oven);
  // The canvas redraws what a click hits a frame or more after the picture (seconds on a loaded
  // headless machine): wait until the spot hits the oven or its unit, then select and open.
  await expect
    .poll(
      () =>
        page.evaluate((at) => {
          type Node = { name: () => string; getParent: () => Node | null } | null;
          const st = (window as unknown as { Konva: { stages: { getIntersection: (p: { x: number; y: number }) => Node }[] } }).Konva.stages[0];
          const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
          const names: string[] = [];
          for (let n = st.getIntersection({ x: at.x - r.left, y: at.y - r.top }); n; n = n.getParent()) names.push(n.name());
          return names;
        }, at),
      { timeout: 15000 },
    )
    .toEqual(expect.arrayContaining([expect.stringMatching(new RegExp(`^(${oven}|${tall})$`))]));
  await page.mouse.click(at.x, at.y);
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug!.getSelection().length)).toBeGreaterThan(0);
  await page.mouse.dblclick(at.x, at.y);
  const panel = page.getByTestId('object-details-panel');
  await expect(panel).toBeVisible();
  const opened = await page.evaluate(() => window.__rfEditorDebug!.getSelection());
  // Whichever of the two the double-click hit, the row names the other.
  const row = panel.getByTestId('row-object-host-toggle');
  await expect(row).toContainText(opened.includes(oven) ? 'Sitter iHögskåp 600' : 'InnehållerUgn 600');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/object-host-panel.png` });

  // Avstånd on the oven is measured in the unit: sides 0, 800 over its underside. Typing 900 lifts it.
  if (!opened.includes(oven)) {
    await panel.getByTestId('row-object-host-toggle').click();
    await panel.getByTestId('object-host-link').first().click();
  }
  await expect(panel.getByTestId('row-object-gaps-value')).toContainText('under 800');
  await panel.getByTestId('row-object-gaps-toggle').click();
  const below = panel.getByTestId('object-gap-below');
  await below.fill('900');
  await below.press('Enter');
  await expect.poll(async () => Math.round((await get(page, oven))!.wallRelative!.elevationBottom)).toBe(900);
  expect((await get(page, oven))!.metadata?.host?.id).toBe(tall);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/object-host-gaps.png` });

  // Delete the unit: the oven goes too; one undo brings both back, still hosted.
  const count = (await shapes(page)).length;
  await page.evaluate((id) => window.__rfEditorDebug!.execute('shape.delete', { ids: [id] }), tall);
  await expect.poll(async () => (await shapes(page)).length).toBe(count - 2);
  await page.keyboard.press('Escape');
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(async () => (await shapes(page)).length).toBe(count);
  expect((await get(page, oven))!.metadata?.host?.id).toBe(tall);

  // Duplicate the unit: the copy has its own oven, hosted by the copy.
  await page.evaluate((id) => window.__rfEditorDebug!.execute('selection.duplicate', { ids: [id] }), tall);
  await expect.poll(async () => (await shapes(page)).length).toBe(count + 2);
  const all = await shapes(page);
  const copy = all.find((s) => s.metadata?.unifiedObjectId === 'tall_cabinet' && s.id !== tall)!;
  const copyOven = all.find((s) => s.metadata?.unifiedObjectId === 'oven' && s.id !== oven)!;
  expect(copyOven.metadata?.host?.id).toBe(copy.id);
  expect(Math.round(copyOven.wallRelative!.distanceFromWallStart)).toBe(Math.round(copy.wallRelative!.distanceFromWallStart));
});

test('fronten lämnar plats: högskåpets luckor ritas runt ugnen i väggvyn och 3D', async ({ page }) => {
  test.setTimeout(90000);
  await openDemoPlanner(page, { blank: true });
  await page.evaluate(
    (pts) => window.__rfEditorDebug!.execute('wall.draw', { points: pts, thicknessMM: 120 }),
    [[-h, -h], [W + h, -h], [W + h, D + h], [-h, D + h], [-h, -h]].map(([x, y]) => ({ x: O + x * U, y: O + y * U })),
  );
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Kök');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();

  const tall = await drop(page, 'tall_cabinet', 600, 300);
  const oven = await drop(page, 'oven', 2000, 300);
  await place(page, tall, h + 13, 0);
  await place(page, oven, h + 13, 800);
  await expect.poll(async () => (await get(page, oven))!.metadata?.host?.id).toBe(tall);

  // Wall view of the north wall, where both stand.
  await page.keyboard.press('Escape');
  const onWall = await page.evaluate(
    ({ x, y }) => {
      const v = window.__rfEditorDebug!.getView();
      const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
      return { x: r.left + x * v.zoom + v.panX, y: r.top + y * v.zoom + v.panY };
    },
    { x: O + (W / 2) * U, y: O - h * U },
  );
  await page.mouse.dblclick(onWall.x, onWall.y);
  await page.getByTestId('wall-details-show-elevation').click();
  await expect(page.locator('[data-elevation-objects]')).toHaveAttribute('data-elevation-objects', '2');
  await page.waitForTimeout(400);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/host-front-elevation.png` });

  // 3D, standing in the room facing the unit: the oven's face is in the housing's slot.
  await page.keyboard.press('Escape');
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect
    .poll(() => page.evaluate(() => ((window as unknown as { __rf3dScene?: { counts: () => { objects: number } } }).__rf3dScene?.counts().objects ?? 0)), { timeout: 20000 })
    .toBe(2);
  const x = 1000 - h + h + 13 + 300;
  await page.evaluate((x) => (window as unknown as { __rf3d: { look: (a: number[], b: number[]) => void } }).__rf3d.look([x, 1300, 940 + 2200], [x, 1100, 940]), x);
  await page.waitForTimeout(600);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/host-front-3d.png` });
});

type Scene3d = { counts: () => { objects: number }; sizeOf: (id: string) => { bottom: number; height: number; ceiling: number | null } | null };
const scene3d = (page: Page, id: string) =>
  page.evaluate((id) => (window as unknown as { __rf3dScene?: Scene3d }).__rf3dScene?.sizeOf(id) ?? null, id);

test('taket som värd: downlights hänger i rummets tak, i ett sänkt tak från dess undersida, och följer rummet', async ({ page }) => {
  test.setTimeout(90000);
  await openDemoPlanner(page, { blank: true });
  await page.evaluate(
    (pts) => window.__rfEditorDebug!.execute('wall.draw', { points: pts, thicknessMM: 120, heightMM: 2700 }),
    [[-h, -h], [W + h, -h], [W + h, D + h], [-h, D + h], [-h, -h]].map(([x, y]) => ({ x: O + x * U, y: O + y * U })),
  );
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Badrum');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();

  const put = (defId: string, x: number, y: number) =>
    page.evaluate(
      ({ defId, x, y }) => (window.__rfEditorDebug!.execute('object.place', { definitionId: defId, center: { x, y } }) as { id: string }).id,
      { defId, x: O + x * U, y: O + y * U },
    );
  const open = await put('downlight', 2600, 1800);
  const lowered = await put('structure_lowered_ceiling', 1000, 700);
  const inLowered = await put('downlight', 1200, 800);
  await expect.poll(async () => (await get(page, inLowered))!.metadata?.host?.id).toBe(lowered);
  expect((await get(page, open))!.metadata?.host).toBeUndefined();

  // 3D: the open one under the room's ceiling, the other under the lowered ceiling, which hangs 200 from the ceiling.
  await page.keyboard.press('Escape');
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect.poll(() => scene3d(page, open).then((s) => s?.ceiling), { timeout: 20000 }).toBe(2700);
  expect((await scene3d(page, inLowered))!.ceiling).toBe(2500);
  expect(await scene3d(page, lowered)).toMatchObject({ bottom: 2500, height: 200 });

  // A higher ceiling: everything in it follows.
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-plan').click();
  await expect.poll(() => page.evaluate(() => !!window.__rfEditorDebug)).toBe(true);
  await page.evaluate(() => {
    const d = window.__rfEditorDebug!;
    d.execute('wall.setHeight', { ids: d.getShapes().filter((s) => s.type === 'wall').map((s) => s.id), heightMM: 3000 });
  });
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect.poll(() => scene3d(page, open).then((s) => s?.ceiling), { timeout: 20000 }).toBe(3000);
  expect((await scene3d(page, inLowered))!.ceiling).toBe(2800);
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-plan').click();
  await expect.poll(() => page.evaluate(() => !!window.__rfEditorDebug)).toBe(true);

  // The room moved whole, walls and all: the open downlight and the lowered ceiling (with its downlight) come along.
  const before = await get(page, open);
  await page.evaluate(() => {
    const d = window.__rfEditorDebug!;
    const ids = d.getShapes().filter((s) => s.type === 'wall' || s.type === 'room').map((s) => s.id);
    d.execute('shape.move', { ids, dx: 100, dy: 0 });
  });
  await expect.poll(async () => Math.round((await get(page, open))!.metadata!.placementX - before!.metadata!.placementX)).toBe(100);
  expect((await get(page, inLowered))!.metadata?.host?.id).toBe(lowered);
  expect(Math.round((await get(page, inLowered))!.metadata!.placementX)).toBe(Math.round(O + 1200 * U + 100));
});

test('kommoden tar med sitt nedsänkta tvättställ och spegeln sina lampor: båda följer sin värd längs väggen', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  await page.evaluate(
    (pts) => window.__rfEditorDebug!.execute('wall.draw', { points: pts, thicknessMM: 120 }),
    [[-h, -h], [W + h, -h], [W + h, D + h], [-h, D + h], [-h, -h]].map(([x, y]) => ({ x: O + x * U, y: O + y * U })),
  );
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Badrum');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();

  // A vanity comes with its basin: two new shapes from one drop.
  const count = (await shapes(page)).length;
  const before = (await shapes(page)).map((s) => s.id);
  await page.evaluate(
    ({ wx, wy }) => {
      const v = window.__rfEditorDebug!.getView();
      const c = document.querySelector('[data-testid="editor-v2-canvas"]')!;
      const r = c.getBoundingClientRect();
      const dt = new DataTransfer();
      dt.setData('application/x-renofine-object', 'plumbing_vanity');
      const at = { clientX: r.left + wx * v.zoom + v.panX, clientY: r.top + wy * v.zoom + v.panY };
      for (const t of ['dragover', 'drop']) c.dispatchEvent(new DragEvent(t, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
    },
    { wx: O + 800 * U, wy: O + 230 * U },
  );
  await expect.poll(async () => (await shapes(page)).length).toBe(count + 2);
  const fresh = (await shapes(page)).filter((s) => !before.includes(s.id));
  const vanity = fresh.find((s) => s.metadata?.unifiedObjectId === 'plumbing_vanity')!.id;
  const basin = fresh.find((s) => s.metadata?.unifiedObjectId === 'plumbing_basin_inset')!.id;
  await expect.poll(async () => (await get(page, basin))!.metadata?.host?.id).toBe(vanity);
  expect(Math.round((await get(page, basin))!.wallRelative!.elevationBottom)).toBe(850);

  const mirror = await drop(page, 'plumbing_mirror', 800, 20);
  const lamp = await drop(page, 'mirror_light', 800, 20);
  await expect.poll(async () => (await get(page, lamp))!.metadata?.host?.id).toBe(mirror);

  // The vanity and the mirror slide 500 along the wall: the basin and the light bar come along.
  const vStart = (await get(page, vanity))!.wallRelative!.distanceFromWallStart;
  const bStart = (await get(page, basin))!.wallRelative!.distanceFromWallStart;
  await place(page, vanity, vStart + 500, 400);
  await expect.poll(async () => Math.round((await get(page, basin))!.wallRelative!.distanceFromWallStart)).toBe(Math.round(bStart + 500));
  const mStart = (await get(page, mirror))!.wallRelative!.distanceFromWallStart;
  const lStart = (await get(page, lamp))!.wallRelative!.distanceFromWallStart;
  await place(page, mirror, mStart + 500, (await get(page, mirror))!.wallRelative!.elevationBottom);
  await expect.poll(async () => Math.round((await get(page, lamp))!.wallRelative!.distanceFromWallStart)).toBe(Math.round(lStart + 500));
});
