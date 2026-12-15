/**
 * Jossi's kitchen (Furusundsgatan 14, Kitchen AA) built on a blank plan: the
 * run, the oven in its base unit, a tall unit with a second oven, a fridge
 * and a freezer at full height, a microwave in a wall cabinet and six
 * downlights. Screenshots of plan, wall view and 3D go to SHOTS (with the
 * prefix SHOT_PREFIX) for the before/after comparison against her sheet.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

type Rel = { wallId: string; distanceFromWallStart: number; perpendicularOffset: number; width: number; depth: number; height: number; elevationBottom: number };
type Shape = {
  id: string;
  type: string;
  coordinates: { x1: number; y1: number; x2: number; y2: number };
  wallRelative?: Rel;
  metadata?: Record<string, unknown> & { host?: { id: string }; unifiedObjectId?: string; placementX: number; placementY: number };
};
test.use({ locale: 'sv-SE', viewport: { width: 1400, height: 900 } });
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });

const U = 0.1;
const W = 5400;
const D = 3600;
const O = 100;
const h = 60;
const SHOTS = process.env.SHOTS;
const PREFIX = process.env.SHOT_PREFIX ?? 'C';

const shapes = (page: Page) => page.evaluate(() => window.__rfEditorDebug!.getShapes() as unknown as Shape[]);
const get = async (page: Page, id: string) => (await shapes(page)).find((s) => s.id === id);

export async function drop(page: Page, defId: string, xMM: number, yMM: number): Promise<string> {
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

/** Put an object at an exact place on its wall: row + placement in one update. */
async function place(page: Page, id: string, start: number, bottom: number, extra: Record<string, unknown> = {}) {
  await page.evaluate(
    ({ id, start, bottom, U, extra }) => {
      const all = window.__rfEditorDebug!.getShapes() as unknown as Shape[];
      const s = all.find((x) => x.id === id)!;
      const width = typeof extra.customWidthMM === 'number' ? extra.customWidthMM : s.wallRelative!.width;
      const depth = typeof extra.customDepthMM === 'number' ? extra.customDepthMM : s.wallRelative!.depth;
      const height = typeof extra.elevationHeight === 'number' ? extra.elevationHeight : s.wallRelative!.height;
      const rel = { ...s.wallRelative!, width, depth, height, distanceFromWallStart: start, elevationBottom: bottom };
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
          metadata: { ...s.metadata, placementX: x, placementY: y, elevationBottom: bottom, ...extra },
        },
      });
    },
    { id, start, bottom, U, extra },
  );
}

/** Free (ceiling) objects: centre at plan mm. */
async function placeFree(page: Page, id: string, xMM: number, yMM: number) {
  await page.evaluate(
    ({ id, x, y }) => {
      const s = (window.__rfEditorDebug!.getShapes() as unknown as Shape[]).find((q) => q.id === id)!;
      window.__rfEditorDebug!.execute('shape.update', {
        id,
        updates: { coordinates: { points: [{ x, y }, { x: x + 1, y: y + 1 }] }, metadata: { ...s.metadata, placementX: x, placementY: y } },
      });
    },
    { id, x: O + xMM * U, y: O + yMM * U },
  );
}

const hasDef = (page: Page, id: string) =>
  page.evaluate(async (id) => {
    const lib = await import('/src/components/floormap/objectLibrary/index.ts');
    return !!lib.getUnifiedObjectById(id);
  }, id);

export async function buildJossiKitchen(page: Page) {
  await openDemoPlanner(page, { blank: true });
  await page.evaluate(
    (pts) => window.__rfEditorDebug!.execute('wall.draw', { points: pts, thicknessMM: 120 }),
    [[-h, -h], [W + h, -h], [W + h, D + h], [-h, D + h], [-h, -h]].map(([x, y]) => ({ x: O + x * U, y: O + y * U })),
  );
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Kök');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();

  // The run along the north wall, left to right, as Jossi's AA: 800 · 600 oven · 600 · 600 DM · 800 sink · tall 600 · fridge · freezer.
  const ids: Record<string, string> = {};
  let x = h + 13;
  const run: [string, string, number][] = [
    ['base1', 'base_cabinet', 800],
    ['ovenBase', 'base_cabinet', 600],
    ['base2', 'base_cabinet', 600],
    ['dw', 'dishwasher', 600],
    ['sinkBase', 'base_cabinet', 800],
  ];
  for (const [key, def, w] of run) {
    ids[key] = await drop(page, def, 2000, 250);
    await place(page, ids[key], x, 0, { customWidthMM: w });
    x += w;
  }
  const runEnd = x;
  ids.tall = await drop(page, 'tall_cabinet', 2000, 250);
  await place(page, ids.tall, x, 0);
  x += 600;
  ids.fridge = await drop(page, 'refrigerator', 2000, 250);
  // Jossi's RF and F: integrated, full height, 600 deep, the doors hung away from each other.
  await place(page, ids.fridge, x, 0, { integrated: true, customDepthMM: 600, elevationHeight: 1850, hinge: 'left' });
  x += 600;
  ids.freezer = await drop(page, 'freezer', 2000, 250);
  await place(page, ids.freezer, x, 0, { integrated: true, customDepthMM: 600, elevationHeight: 1850, hinge: 'right' });
  // Top cabinets over both, to the ceiling line.
  for (const [key, at] of [['top1', x - 600], ['top2', x]] as const) {
    ids[key] = await drop(page, 'wall_cabinet', 2000, 250);
    await place(page, ids[key], at, 1850, { elevationHeight: 350, customDepthMM: 600 });
  }

  // Oven in the base unit (top of its front), a second oven in the tall unit.
  ids.oven = await drop(page, 'oven', 2000, 250);
  await place(page, ids.oven, h + 13 + 800, 255);
  ids.oven2 = await drop(page, 'oven', 2000, 250);
  await place(page, ids.oven2, runEnd, 800);

  // Wall cabinets over the run, the microwave in the one over the base unit.
  let wx = h + 13;
  for (const key of ['wc1', 'wc2', 'wc3']) {
    ids[key] = await drop(page, 'wall_cabinet', 2000, 250);
    await place(page, ids[key], wx, 1400);
    wx += 600;
  }
  if (await hasDef(page, 'microwave')) {
    ids.micro = await drop(page, 'microwave', 2000, 250);
    await place(page, ids.micro, h + 13 + 600, 1500);
  }

  // Six downlights in two rows of three over the floor.
  for (let i = 0; i < 6; i++) {
    const id = await drop(page, 'downlight', 600 + (i % 3) * 1500, 1300 + Math.floor(i / 3) * 900);
    await placeFree(page, id, 600 + (i % 3) * 1500, 1300 + Math.floor(i / 3) * 900);
  }
  await page.keyboard.press('Escape');
  return ids;
}

async function openNorthElevation(page: Page) {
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
  await expect(page.locator('[data-elevation-objects]')).toBeVisible();
  await page.waitForTimeout(500);
}

test('Jossis kök: plan, väggvy och 3D', async ({ page }) => {
  test.setTimeout(120000);
  const ids = await buildJossiKitchen(page);
  await expect.poll(async () => (await get(page, ids.oven))!.metadata?.host?.id).toBe(ids.ovenBase);
  await expect.poll(async () => (await get(page, ids.oven2))!.metadata?.host?.id).toBe(ids.tall);

  await page.evaluate(() => window.__rfEditorDebug!.setView({ zoom: 1.6, panX: -40, panY: 40 }));
  await page.waitForTimeout(300);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${PREFIX}-plan.png` });
  // The plan sheet and the electrician's sheet: the fittings, then only the symbols.
  for (const sheet of ['plan', 'electrical'] as const) {
    await page.getByTestId('sheet-picker').click();
    await page.getByTestId(`sheet-${sheet}`).click();
    await page.waitForTimeout(300);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${PREFIX}-plan-${sheet}.png` });
  }
  await page.getByTestId('sheet-picker').click();
  await page.getByTestId('sheet-all').click();

  await openNorthElevation(page);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${PREFIX}-vaggvy.png` });

  await page.keyboard.press('Escape');
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect
    .poll(() => page.evaluate(() => ((window as unknown as { __rf3dScene?: { counts: () => { objects: number } } }).__rf3dScene?.counts().objects ?? 0)), { timeout: 20000 })
    .toBeGreaterThan(10);
  await page.evaluate(() => (window as unknown as { __rf3d: { look: (a: number[], b: number[]) => void } }).__rf3d.look([2800, 1500, 940 + 3300], [2800, 1100, 940]));
  await page.waitForTimeout(2500);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${PREFIX}-3d.png` });
  // Looking up at the ceiling: the six downlights.
  await page.evaluate(() => (window as unknown as { __rf3d: { look: (a: number[], b: number[]) => void } }).__rf3d.look([2800, 900, 940 + 3400], [2800, 2400, 940 + 1500]));
  await page.waitForTimeout(2000);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${PREFIX}-3d-tak.png` });
});

async function openDetails(page: Page, id: string) {
  // The first Escape closes the room's panel, the second lets go of the room.
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug!.getSelection!().length)).toBe(0);
  const at = await page.evaluate((id) => {
    const v = window.__rfEditorDebug!.getView();
    const s = (window.__rfEditorDebug!.getShapes() as unknown as Shape[]).find((x) => x.id === id)!;
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + s.metadata!.placementX * v.zoom + v.panX, y: r.top + s.metadata!.placementY * v.zoom + v.panY };
  }, id);
  // Select first and wait for it: a double-click right after a placement can land before the object listens.
  await page.mouse.click(at.x, at.y);
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug!.getSelection!().length)).toBeGreaterThan(0);
  await page.mouse.dblclick(at.x, at.y);
  const panel = page.getByTestId('object-details-panel');
  await expect(panel).toBeVisible();
  return panel;
}

async function blankKitchen(page: Page) {
  await openDemoPlanner(page, { blank: true });
  await page.evaluate(
    (pts) => window.__rfEditorDebug!.execute('wall.draw', { points: pts, thicknessMM: 120 }),
    [[-h, -h], [W + h, -h], [W + h, D + h], [-h, D + h], [-h, -h]].map(([x, y]) => ({ x: O + x * U, y: O + y * U })),
  );
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Kök');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden({ timeout: 15000 });
}

test('Objektdetaljer: kyl/frys hel 2 000 integrerad, gångjärn höger, täcksidan av', async ({ page }) => {
  test.setTimeout(90000);
  await blankKitchen(page);
  // Dropped by the wall as a user would (no scripted move): it lands on the wall, free at both ends.
  const fridge = await drop(page, 'refrigerator', 2000, 250);
  const panel = await openDetails(page, fridge);

  await panel.getByTestId('row-object-type-toggle').click();
  await panel.getByTestId('object-type-fridge_freezer').click();
  await expect.poll(async () => (await get(page, fridge))!.metadata?.unifiedObjectId).toBe('fridge_freezer');

  // The make is chosen, never typed: full 2 000, integrated 600 deep.
  await panel.getByTestId('row-object-cold-toggle').click();
  await panel.getByTestId('appliance-height-tall').click();
  await panel.getByTestId('appliance-mount-integrated').click();
  await expect.poll(async () => Math.round((await get(page, fridge))!.wallRelative!.height)).toBe(2000);
  const after = (await get(page, fridge))!;
  expect(Math.round(after.wallRelative!.depth)).toBe(600);
  expect(after.metadata?.integrated).toBe(true);
  await expect(panel.getByTestId('row-object-cold-value')).toContainText('Hel 2 000');

  // The hinge: unset first (the drawn side said), then right.
  await expect(panel.getByTestId('row-object-hinge-value')).toContainText('inte valt');
  await panel.getByTestId('row-object-hinge-toggle').click();
  await panel.getByTestId('appliance-hinge-right').click();
  await expect.poll(async () => (await get(page, fridge))!.metadata?.hinge).toBe('right');
  await expect(panel.getByTestId('row-object-hinge-value')).toHaveText('Höger');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${PREFIX}-detaljer-kyl.png` });

  // Integrated, it is a carcass: its free right end is suggested a cover panel, switched off here.
  await panel.getByTestId('row-object-end-panels-toggle').click();
  const right = panel.getByTestId('end-panel-right');
  await expect(right).toHaveAttribute('aria-pressed', 'true');
  await right.click();
  await expect(right).toHaveAttribute('aria-pressed', 'false');
  expect((await get(page, fridge))!.metadata?.endPanels).toEqual({ right: false });
});

test('ugnen i högskåpet: "450 från golvet" skrivs i Avstånd', async ({ page }) => {
  test.setTimeout(90000);
  await blankKitchen(page);
  const tall = await drop(page, 'tall_cabinet', 2000, 250);
  const tallStart = Math.round((await get(page, tall))!.wallRelative!.distanceFromWallStart);
  const oven = await drop(page, 'oven', 3500, 250);
  await place(page, oven, tallStart, 800);
  await expect.poll(async () => (await get(page, oven))!.metadata?.host?.id).toBe(tall);

  // The oven and its unit share the spot in the plan: whichever opens, the host row leads to the oven.
  const panel = await openDetails(page, tall);
  const opened = await page.evaluate(() => window.__rfEditorDebug!.getSelection!());
  if (!opened.includes(oven)) {
    await panel.getByTestId('row-object-host-toggle').click();
    await panel.getByTestId('object-host-link').first().click();
  }
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug!.getSelection!())).toEqual([oven]);
  await expect(panel.getByTestId('row-object-gaps-value')).toContainText('800 från golv');
  await panel.getByTestId('row-object-gaps-toggle').click();
  const floor = panel.getByTestId('object-gap-floor');
  await floor.fill('450');
  await floor.press('Enter');
  await expect.poll(async () => Math.round((await get(page, oven))!.wallRelative!.elevationBottom)).toBe(450);
  expect((await get(page, oven))!.metadata?.host?.id).toBe(tall);
  await expect(panel.getByTestId('row-object-gaps-value')).toContainText('450 från golv');
});
