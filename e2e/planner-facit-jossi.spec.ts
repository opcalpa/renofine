/**
 * Facit: Jossi's kitchen and bathroom drawn in the planner (2026-10-13).
 * Each step below failed when the sheets were redrawn from scratch:
 * - typing "0" in Avstånd jumped a cabinet PAST a neighbour it overlapped by 3 mm
 * - a site-built shelf's 20 mm boards could not be typed (minimum was 50)
 * - a box dropped against the long wall in a corner landed on the side wall
 * - a wall-hung bathroom kommod could not have drawers
 * - opening Golvdetaljer looped React forever (an unstable store selector)
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

type Rel = { wallId: string; distanceFromWallStart: number; width: number };
type Shape = { id: string; type: string; rotation?: number; coordinates: { x1: number; y1: number; x2: number; y2: number }; wallRelative?: Rel };
const U = 0.1; // world units per mm in the demo
const W = 5200;
const D = 3600;
const O = 100; // world offset of the room's inner corner

const shape = (page: Page, id: string) =>
  page.evaluate((id) => window.__rfEditorDebug!.getShapes().find((s) => s.id === id) as unknown as Shape, id);

async function drop(page: Page, defId: string, xMM: number, yMM: number): Promise<string> {
  const before = await page.evaluate(() => window.__rfEditorDebug!.getShapes().map((s) => s.id));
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
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug!.getShapes().length)).toBe(before.length + 1);
  const after = await page.evaluate(() => window.__rfEditorDebug!.getShapes().map((s) => s.id));
  return after.find((id) => !before.includes(id))!;
}

async function openDetails(page: Page, id: string) {
  await page.keyboard.press('Escape');
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), id);
  await page.getByTestId('open-object-details').click();
  await expect(page.getByTestId('object-details-panel')).toBeVisible();
}

async function type(page: Page, testId: string, mm: number) {
  const f = page.getByTestId(testId);
  await f.fill(String(mm));
  await f.press('Enter');
}

async function openRow(page: Page, row: string) {
  // The panel can re-render between reading the state and the click (a new
  // selection settling), which left the row shut and the next fill waiting
  // 30 s: open until it IS open.
  const t = page.getByTestId(`row-${row}-toggle`);
  await expect(async () => {
    if ((await t.getAttribute('aria-expanded')) !== 'true') await t.click();
    await expect(t).toHaveAttribute('aria-expanded', 'true', { timeout: 500 });
  }).toPass({ timeout: 5000 });
}

test('facit Jossi: Avstånd, tunna skivor, hörnsläpp, hängd kommod, Golvdetaljer utan loop', async ({ page }) => {
  const loops: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' && /Maximum update depth|getSnapshot should be cached/.test(m.text())) loops.push(m.text().slice(0, 120));
  });
  await openDemoPlanner(page, { blank: true });
  const h = 60;
  await page.evaluate(
    (pts) => window.__rfEditorDebug!.execute('wall.draw', { points: pts, thicknessMM: 120 }),
    [[-h, -h], [W + h, -h], [W + h, D + h], [-h, D + h], [-h, -h]].map(([x, y]) => ({ x: O + x * U, y: O + y * U })),
  );
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Kök');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();
  const topWall = await page.evaluate(() => {
    const walls = window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall') as unknown as Shape[];
    return walls.sort((a, b) => a.coordinates.y1 + a.coordinates.y2 - b.coordinates.y1 - b.coordinates.y2)[0].id;
  });

  // 1. Two units on the long wall, the second 3 mm into the first: "0" closes up to it.
  const a = await drop(page, 'base_cabinet', 400, 300);
  await openDetails(page, a);
  await openRow(page, 'object-gaps');
  await type(page, 'object-gap-left', 0);
  const relA = (await shape(page, a)).wallRelative!;
  const b = await drop(page, 'base_cabinet', 1300, 300);
  await page.evaluate(
    ({ b, start }) => {
      const s = window.__rfEditorDebug!.getShapes().find((x) => x.id === b) as unknown as { wallRelative: Rel };
      window.__rfEditorDebug!.execute('shape.update', { id: b, updates: { wallRelative: { ...s.wallRelative, distanceFromWallStart: start } } });
    },
    { b, start: relA.distanceFromWallStart + relA.width - 3 },
  );
  await openDetails(page, b);
  await openRow(page, 'object-gaps');
  await expect(page.getByTestId('object-gap-left')).toHaveValue('-3');
  await type(page, 'object-gap-left', 0);
  await expect.poll(async () => Math.round((await shape(page, b)).wallRelative!.distanceFromWallStart)).toBe(Math.round(relA.distanceFromWallStart + relA.width));
  // A gap bigger than the wall stops at the corner, never through it.
  await type(page, 'object-gap-left', 99999);
  await expect(page.getByTestId('object-gap-right')).toHaveValue('0');

  // 2. A box dropped against the long wall in the corner stays on the long wall; a 20 mm board can be typed.
  const board = await drop(page, 'custom_box', W - 300, 60);
  const placed = await shape(page, board);
  expect(placed.wallRelative?.wallId).toBe(topWall);
  await openDetails(page, board);
  await openRow(page, 'object-size');
  await type(page, 'object-details-width', 20);
  await expect.poll(async () => (await shape(page, board)).wallRelative!.width).toBe(20);

  // 3. A wall-hung kommod (400 mm up) offers drawers.
  const kommod = await drop(page, 'base_cabinet', 2500, 300);
  await openDetails(page, kommod);
  await openRow(page, 'object-size');
  await type(page, 'object-details-bottom', 400);
  await openRow(page, 'object-front');
  await page.getByTestId('object-front-drawers2').click();
  await expect(page.getByTestId('object-front-drawers2')).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('object-details-close').click();

  // 4. Golvdetaljer renders once, not forever (the zone layer read a fresh object from the store).
  await page.keyboard.press('Escape');
  const floor = await page.evaluate(({ x, y }) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + x * v.zoom + v.panX, y: r.top + y * v.zoom + v.panY };
  }, { x: O + 2600 * U, y: O + 2400 * U });
  await page.mouse.dblclick(floor.x, floor.y);
  await expect(page.getByTestId('room-floor-panel')).toBeVisible();
  await page.waitForTimeout(500);
  expect(loops).toEqual([]);
});
