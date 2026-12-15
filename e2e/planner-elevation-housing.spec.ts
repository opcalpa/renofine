/**
 * Built-in appliances in the wall view, the way a first-time user goes about it
 * (blind review 2026-10-21, goal b): pick the oven in the wall view's library and
 * click on the tall unit, it goes into the unit; the microwave clicked onto a wall
 * cabinet goes in under it; an oven dragged along the wall slides into the tall
 * unit instead of stopping at its edge; and "Högskåp för inbyggd ugn" from the
 * library comes with its oven.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

type Rel = { wallId: string; distanceFromWallStart: number; width: number; height: number; elevationBottom: number };
type Shape = { id: string; wallRelative?: Rel; metadata?: { host?: { id: string }; unifiedObjectId?: string } };
test.use({ locale: 'sv-SE' });

const U = 0.1; // world units per mm in the demo
const W = 3200;
const D = 2400;
const O = 100;
const h = 60; // the walls' centre line runs h mm outside the room's corner

const shapes = (page: Page) => page.evaluate(() => window.__rfEditorDebug!.getShapes() as unknown as Shape[]);
const get = async (page: Page, id: string) => (await shapes(page)).find((s) => s.id === id);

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

/** Drop a library object by the north wall, as from the plan's object panel. */
async function drop(page: Page, defId: string, xMM: number): Promise<string[]> {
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
    { defId, wx: O + xMM * U, wy: O + 250 * U },
  );
  await expect.poll(async () => (await shapes(page)).length).toBeGreaterThan(before.length);
  return (await shapes(page)).filter((s) => !before.includes(s.id)).map((s) => s.id);
}

async function openNorthElevation(page: Page) {
  await page.keyboard.press('Escape');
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
  await expect(page.locator('[data-elevation-objects]')).toBeVisible();
  await page.waitForTimeout(500);
}

/** An object's box in the wall view, on screen, and its centre across. */
async function inView(page: Page, id: string) {
  return page.evaluate((id) => {
    type Node = { getClientRect: () => { x: number; y: number; width: number; height: number }; getStage: () => { container: () => HTMLElement } };
    const stages = (window as unknown as { Konva: { stages: { findOne: (sel: string) => Node | undefined }[] } }).Konva.stages;
    const node = stages.map((s) => s.findOne(`.elev-obj-${id}`)).find(Boolean)!;
    const box = node.getClientRect();
    const r = node.getStage().container().getBoundingClientRect();
    return { x: r.left + box.x + box.width / 2, box: { x: r.left + box.x, y: r.top + box.y, width: box.width, height: box.height } };
  }, id);
}

/** Back to the plan, where the drawing can be read. */
async function backToPlan(page: Page) {
  // An armed placement goes first (its hint says so); Escape with nothing armed would close the view itself.
  // (The first press lets go of what was just placed, the next disarms.)
  const hint = page.getByText(/Klicka på väggen för att placera/);
  for (let i = 0; i < 3 && (await hint.count()); i++) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
  }
  await expect(hint).toHaveCount(0);
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-plan').click();
  await expect(page.locator('[data-elevation-objects]')).toBeHidden();
  await expect.poll(() => page.evaluate(() => !!window.__rfEditorDebug)).toBe(true);
}

async function pickInWallView(page: Page, name: string) {
  await page.getByTestId('tool-objects').click();
  await page.getByPlaceholder(/Sök objekt/).fill(name);
  await page.getByTitle(name, { exact: true }).first().click();
}

test('väggvyn: ugnen klickad på högskåpet hamnar i det; mikron klickad på överskåpet under det', async ({ page }) => {
  test.setTimeout(150000);
  await blankKitchen(page);
  const [tall] = await drop(page, 'tall_cabinet', 600);
  const [upper] = await drop(page, 'wall_cabinet', 1800);
  const before = (await shapes(page)).map((s) => s.id);

  // The oven: a click on the tall unit, a little over half way down.
  await openNorthElevation(page);
  await pickInWallView(page, 'Ugn');
  const t = await inView(page, tall);
  await page.mouse.click(t.x, t.box.y + t.box.height * 0.55);
  await backToPlan(page);
  await expect.poll(async () => (await shapes(page)).length).toBe(before.length + 1);
  const oven = (await shapes(page)).find((s) => !before.includes(s.id))!.id;
  await expect.poll(async () => (await get(page, oven))!.metadata?.host?.id).toBe(tall);
  const [o, tl] = [(await get(page, oven))!, (await get(page, tall))!];
  expect(Math.round(o.wallRelative!.distanceFromWallStart)).toBe(Math.round(tl.wallRelative!.distanceFromWallStart));
  expect(o.wallRelative!.elevationBottom).toBeGreaterThanOrEqual(150);
  expect(o.wallRelative!.elevationBottom + o.wallRelative!.height).toBeLessThanOrEqual(2200);

  // The microwave: a click just above the wall cabinet's underside.
  const before2 = (await shapes(page)).map((s) => s.id);
  await openNorthElevation(page);
  await pickInWallView(page, 'Mikrovågsugn');
  const u = await inView(page, upper);
  await page.mouse.click(u.x, u.box.y + u.box.height * 0.8);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/elevation-housing-click.png` });
  await backToPlan(page);
  await expect.poll(async () => (await shapes(page)).length).toBe(before2.length + 1);
  const micro = (await shapes(page)).find((s) => !before2.includes(s.id))!.id;
  await expect.poll(async () => (await get(page, micro))!.metadata?.host?.id).toBe(upper);
  const [m, up] = [(await get(page, micro))!, (await get(page, upper))!];
  expect(Math.round(m.wallRelative!.elevationBottom)).toBe(Math.round(up.wallRelative!.elevationBottom));
});

test('väggvyn: en ugn som dras längs väggen glider in i högskåpet bredvid', async ({ page }) => {
  test.setTimeout(120000);
  await blankKitchen(page);
  const [tall] = await drop(page, 'tall_cabinet', 1200);
  const [oven] = await drop(page, 'oven', 300);
  await expect.poll(async () => (await get(page, oven))!.metadata?.host?.id ?? null).toBeNull();
  await openNorthElevation(page);

  const from = await inView(page, oven);
  const to = await inView(page, tall);
  const sx = from.x;
  const sy = from.box.y + from.box.height / 2;
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(sx + ((to.x - sx) * i) / 12, sy + ((to.box.y + to.box.height * 0.5 - sy) * i) / 12);
  await page.mouse.up();
  await backToPlan(page);
  await expect.poll(async () => (await get(page, oven))!.metadata?.host?.id).toBe(tall);
  const [o, tl] = [(await get(page, oven))!, (await get(page, tall))!];
  expect(Math.round(o.wallRelative!.distanceFromWallStart)).toBe(Math.round(tl.wallRelative!.distanceFromWallStart));
});

test('biblioteket: "Högskåp för inbyggd ugn" kommer med sin ugn, 800 från golvet', async ({ page }) => {
  test.setTimeout(90000);
  await blankKitchen(page);
  const added = await drop(page, 'tall_cabinet_oven', 1200);
  expect(added).toHaveLength(2);
  const all = await shapes(page);
  const unit = all.find((s) => added.includes(s.id) && s.metadata?.unifiedObjectId === 'tall_cabinet_oven')!;
  const oven = all.find((s) => added.includes(s.id) && s.metadata?.unifiedObjectId === 'oven')!;
  await expect.poll(async () => (await get(page, oven.id))!.metadata?.host?.id).toBe(unit.id);
  expect(Math.round((await get(page, oven.id))!.wallRelative!.elevationBottom)).toBe(800);
  // One undo takes both away.
  await page.keyboard.press('Meta+z');
  await expect.poll(async () => (await shapes(page)).filter((s) => added.includes(s.id)).length).toBe(0);
});

test('väggvyn: mikron först och överskåpet sedan, eller Överskåp för mikro: mikron hamnar i skåpet', async ({ page }) => {
  test.setTimeout(150000);
  await blankKitchen(page);
  const before = (await shapes(page)).map((s) => s.id);

  // The microwave on the wall first, then a wall cabinet hung over it.
  await openNorthElevation(page);
  await pickInWallView(page, 'Mikrovågsugn');
  const wallBox = await page.evaluate(() => {
    const el = document.querySelector('[data-elevation-objects] canvas')!.getBoundingClientRect();
    return { x: el.left, y: el.top, w: el.width, h: el.height };
  });
  const at = { x: wallBox.x + wallBox.w * 0.4, y: wallBox.y + wallBox.h * 0.4 };
  await page.mouse.click(at.x, at.y);
  await backToPlan(page);
  await expect.poll(async () => (await shapes(page)).length).toBe(before.length + 1);
  const micro = (await shapes(page)).find((s) => !before.includes(s.id))!.id;

  await openNorthElevation(page);
  await pickInWallView(page, 'Överskåp');
  const m = await inView(page, micro);
  await page.mouse.click(m.x, m.box.y + m.box.height / 2);
  await backToPlan(page);
  const all = await shapes(page);
  const cab = all.find((s) => !before.includes(s.id) && s.id !== micro)!.id;
  await expect.poll(async () => (await get(page, micro))!.metadata?.host?.id).toBe(cab);
  const [mi, cb] = [(await get(page, micro))!, (await get(page, cab))!];
  expect(Math.round(mi.wallRelative!.distanceFromWallStart)).toBe(Math.round(cb.wallRelative!.distanceFromWallStart));

  // "Överskåp för mikro" from the wall view's library: one click, the microwave comes with it.
  const before2 = (await shapes(page)).map((s) => s.id);
  await openNorthElevation(page);
  await pickInWallView(page, 'Överskåp för mikro');
  await page.mouse.click(wallBox.x + wallBox.w * 0.75, wallBox.y + wallBox.h * 0.35);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/elevation-micro-cabinet.png` });
  await backToPlan(page);
  await expect.poll(async () => (await shapes(page)).length).toBe(before2.length + 2);
  const added = (await shapes(page)).filter((s) => !before2.includes(s.id));
  const unit = added.find((s) => s.metadata?.unifiedObjectId === 'wall_cabinet_microwave')!;
  const own = added.find((s) => s.metadata?.unifiedObjectId === 'microwave')!;
  await expect.poll(async () => (await get(page, own.id))!.metadata?.host?.id).toBe(unit.id);
});
