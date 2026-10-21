/**
 * F215: a cabinet placed in the wall view by a click near the corner lands
 * flush in the corner and wholly on the wall, as in the plan; it never hangs
 * past the wall's end. The width row of the selected cabinet gives the module
 * widths (40 / 60 / 80), and the chain over the cabinets reads the new width.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

type Rel = { wallId: string; distanceFromWallStart: number; width: number; elevationBottom?: number };
type Shape = { id: string; type: string; name?: string; wallRelative?: Rel };

const U = 0.1; // world units per mm in the demo
const W = 1560; // Cowork's short kitchen wall (F215)
const D = 2400;
const O = 100;
const h = 60; // the walls' centre line runs h mm outside the room's corner

const dbg = (page: Page) =>
  page.evaluate(() =>
    (((window as unknown as { __keepDbg?: typeof window.__rfEditorDebug }).__keepDbg ?? window.__rfEditorDebug)!.getShapes() as unknown as Shape[])
  );

async function blankKitchen(page: Page) {
  await openDemoPlanner(page, { blank: true });
  await page.evaluate(
    (pts) => window.__rfEditorDebug!.execute('wall.draw', { points: pts, thicknessMM: 120 }),
    [[-h, -h], [W + h, -h], [W + h, D + h], [-h, D + h], [-h, -h]].map(([x, y]) => ({ x: O + x * U, y: O + y * U }))
  );
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Kök');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden({ timeout: 15000 });
}

async function openNorthElevation(page: Page) {
  await page.keyboard.press('Escape');
  await page.evaluate(() => {
    (window as unknown as { __keepDbg: unknown }).__keepDbg = window.__rfEditorDebug;
  });
  const onWall = await page.evaluate(
    ({ x, y }) => {
      const v = window.__rfEditorDebug!.getView();
      const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
      return { x: r.left + x * v.zoom + v.panX, y: r.top + y * v.zoom + v.panY };
    },
    { x: O + (W / 2) * U, y: O - h * U }
  );
  await page.mouse.dblclick(onWall.x, onWall.y);
  await page.getByTestId('wall-details-show-elevation').click();
  await expect(page.locator('[data-elevation-objects]')).toBeVisible();
}

/** The wall face on screen, once the view has stopped laying itself out. */
async function wallFace(page: Page) {
  const read = () =>
    page.evaluate(() => {
      type N = { getClientRect: () => { x: number; y: number; width: number; height: number }; getStage: () => { container: () => HTMLElement } };
      const stages = (window as unknown as { Konva: { stages: { findOne: (sel: string) => N | undefined }[] } }).Konva.stages;
      for (const st of stages) {
        const n = st.findOne('.elevation-wall-face');
        if (n) {
          const r = n.getClientRect();
          const c = n.getStage().container().getBoundingClientRect();
          return { x: c.left + r.x, y: c.top + r.y, w: r.width, h: r.height };
        }
      }
      return null;
    });
  await expect.poll(async () => {
    const a = JSON.stringify(await read());
    await page.waitForTimeout(200);
    return a !== 'null' && a === JSON.stringify(await read());
  }).toBe(true);
  return (await read())!;
}

test('väggvyn: ett underskåp klickat vid hörnet hamnar kant i kant i hörnet, aldrig utanför väggen; 40/60/80 i raden', async ({ page }) => {
  test.setTimeout(120000);
  await blankKitchen(page);
  await openNorthElevation(page);
  const face = await wallFace(page);

  await page.getByTitle('Objekt', { exact: true }).click();
  await page.getByPlaceholder(/Sök objekt/).fill('Underskåp');
  await page.getByTitle('Underskåp', { exact: true }).first().click();
  // A click 100 mm in from the left corner: the 600 cabinet centred there would hang 200 mm past the wall.
  const mmPx = face.w / W;
  await page.mouse.click(face.x + 100 * mmPx, face.y + face.h - 300 * mmPx);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/A-1-placering-horn.png` });

  await expect.poll(async () => (await dbg(page)).filter((s) => s.wallRelative && s.name === 'Underskåp').length).toBe(1);
  const cab = (await dbg(page)).find((s) => s.wallRelative && s.name === 'Underskåp')!;
  const wall = (await dbg(page)).find((s) => s.id === cab.wallRelative!.wallId)!;
  expect(wall.type).toBe('wall');
  const rel = cab.wallRelative!;
  // Flush with one corner's wall face, the whole cabinet on the room's 1 560.
  const insideStart = h; // the corner's inside face, mm from the wall's start
  const insideEnd = W + h;
  const atStart = Math.abs(rel.distanceFromWallStart - insideStart) < 1;
  const atEnd = Math.abs(rel.distanceFromWallStart + rel.width - insideEnd) < 1;
  expect(atStart || atEnd).toBe(true);
  expect(rel.distanceFromWallStart).toBeGreaterThanOrEqual(insideStart - 1);
  expect(rel.distanceFromWallStart + rel.width).toBeLessThanOrEqual(insideEnd + 1);
  // A base unit clicked a little above the floor stands on it.
  expect(rel.elevationBottom ?? 0).toBe(0);

  // Module widths from the cabinet's row in the wall view: disarm, click the cabinet.
  const hint = page.getByText(/Klicka på väggen för att placera/);
  for (let i = 0; i < 3 && (await hint.count()); i++) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
  }
  await expect(hint).toHaveCount(0);
  const box = await page.evaluate((id) => {
    type N = { getClientRect: () => { x: number; y: number; width: number; height: number }; getStage: () => { container: () => HTMLElement } };
    const stages = (window as unknown as { Konva: { stages: { findOne: (sel: string) => N | undefined }[] } }).Konva.stages;
    const n = stages.map((s) => s.findOne(`.elev-obj-${id}`)).find(Boolean)!;
    const r = n.getClientRect();
    const c = n.getStage().container().getBoundingClientRect();
    return { x: c.left + r.x + r.width / 2, y: c.top + r.y + r.height / 2 };
  }, cab.id);
  await page.mouse.click(box.x, box.y);
  const row = page.getByTestId('elevation-object-row');
  await expect(row).toBeVisible();
  await row.getByTestId('elevation-module-800').click();
  await expect.poll(async () => (await dbg(page)).find((s) => s.id === cab.id)!.wallRelative!.width).toBe(800);
  const after = (await dbg(page)).find((s) => s.id === cab.id)!.wallRelative!;
  // Grown from the corner it stood in: still on the wall.
  expect(after.distanceFromWallStart).toBeGreaterThanOrEqual(insideStart - 1);
  expect(after.distanceFromWallStart + after.width).toBeLessThanOrEqual(insideEnd + 1);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/A-1-modulbredd.png` });
});

test('väggvyn: på en full vägg läggs inget skåp över ett annat, rutan säger att det inte får plats', async ({ page }) => {
  test.setTimeout(120000);
  await blankKitchen(page);
  for (const xMM of [300, 900]) {
    await page.evaluate(({ x, y }) => window.__rfEditorDebug!.placeObject!('base_cabinet', { x, y }), { x: O + xMM * U, y: O + 250 * U });
  }
  await expect.poll(async () => (await dbg(page)).filter((s) => s.wallRelative && s.name === 'Underskåp').length).toBe(2);
  await openNorthElevation(page);
  const face = await wallFace(page);
  await page.getByTitle('Objekt', { exact: true }).click();
  await page.getByPlaceholder(/Sök objekt/).fill('Underskåp');
  await page.getByTitle('Underskåp', { exact: true }).first().click();
  // 1 560 − 2 × 600 leaves 360: a 600 does not fit anywhere.
  await page.mouse.click(face.x + face.w * 0.85, face.y + face.h - 300 * (face.w / W));
  await expect(page.getByText(/Det finns ingen plats för 60 cm här/)).toBeVisible();
  expect((await dbg(page)).filter((s) => s.wallRelative && s.name === 'Underskåp').length).toBe(2);
});

const chainShown = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { Konva: { stages: { findOne: (sel: string) => unknown }[] } }).Konva.stages.some((st) => !!st.findOne('.object-chains'))
  );

test('F217: "skåpmått" i paletten öppnar väggvyn där skåpen står, och verktygsraden säger vad måttkedjan är', async ({ page }) => {
  test.setTimeout(120000);
  await blankKitchen(page);
  // A cabinet against the north wall, dropped in the plan.
  await page.evaluate(
    ({ wx, wy }) => {
      const v = window.__rfEditorDebug!.getView();
      const c = document.querySelector('[data-testid="editor-v2-canvas"]')!;
      const r = c.getBoundingClientRect();
      const dt = new DataTransfer();
      dt.setData('application/x-renofine-object', 'base_cabinet');
      const at = { clientX: r.left + wx * v.zoom + v.panX, clientY: r.top + wy * v.zoom + v.panY };
      for (const t of ['dragover', 'drop']) c.dispatchEvent(new DragEvent(t, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
    },
    { wx: O + 700 * U, wy: O + 250 * U }
  );
  await expect.poll(async () => (await dbg(page)).filter((s) => s.wallRelative).length).toBe(1);
  await page.keyboard.press('Escape');
  await page.evaluate(() => {
    (window as unknown as { __keepDbg: unknown }).__keepDbg = window.__rfEditorDebug;
  });

  await page.getByTestId('tool-objects').click();
  await page.getByPlaceholder(/Sök objekt/).fill('skåpmått');
  await page.getByTestId('feature-cabinetChain').click();
  await expect(page.locator('[data-elevation-objects]')).toHaveAttribute('data-elevation-objects', '1');
  await expect.poll(() => chainShown(page)).toBe(true);

  const toggle = page.getByTestId('elevation-chain-toggle');
  await expect(toggle).toHaveAttribute('title', /Måttkedja över skåpen/);
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await toggle.click();
  await expect.poll(() => chainShown(page)).toBe(false);
  await toggle.click();
  await expect.poll(() => chainShown(page)).toBe(true);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/A-2-mattkedja.png` });
});
