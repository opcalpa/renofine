/**
 * Paint the walls from 3D (Carl 30 nov: "måla väggarna i 3D, supersnabbt för alla väggar i rummet"):
 * a click on a wall from inside a room brings up the room's strip, and one colour paints every wall
 * in that room. One undo step takes it back.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ locale: 'sv-SE' });
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.use({ viewport: { width: 1400, height: 900 } });

const U = 0.1;
const O = 100;
const W = 5000;
const D = 4000;
const h = 60;

type Look = { look: (from: [number, number, number], at: [number, number, number]) => void };
type Scene = { counts: () => { walls: number }; screenAt: (x: number, y: number, z: number) => { x: number; y: number } };
const look = (page: Page, from: [number, number, number], at: [number, number, number]) =>
  page.evaluate(({ from, at }) => (window as unknown as { __rf3d: Look }).__rf3d.look(from, at), { from, at });
const roomColor = (page: Page) =>
  page.evaluate(() => {
    const s = (window as unknown as { __rfEditorDebug?: { getShapes: () => { type: string; wallSurfaceColor?: string | null }[] } }).__rfEditorDebug;
    return s ? s.getShapes().find((x) => x.type === 'room')?.wallSurfaceColor ?? null : 'no-debug';
  });

test('en vägg klickad i 3D visar bara väggens rad; golvet ger rummets rad, som målar alla väggar med ett val', async ({ page }) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openDemoPlanner(page, { blank: true });
  await page.evaluate(
    (pts) => window.__rfEditorDebug!.execute('wall.draw', { points: pts, thicknessMM: 120, heightMM: 2500 }),
    [[-h, -h], [W + h, -h], [W + h, D + h], [-h, D + h], [-h, -h]].map(([x, y]) => ({ x: O + x * U, y: O + y * U })),
  );
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Vardagsrum');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();
  await page.keyboard.press('Escape');
  const roomBefore = await roomColor(page);

  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __rf3dScene?: Scene }).__rf3dScene?.counts().walls ?? 0), { timeout: 20000 })
    .toBe(4);
  const c = O / U;
  await look(page, [c + W / 2, 1600, c + D - 300], [c + W / 2, 1500, c]);
  await page.waitForTimeout(800);
  const box = (await page.locator('canvas').last().boundingBox())!;
  const at = await page.evaluate(
    (p) => (window as unknown as { __rf3dScene: Scene }).__rf3dScene.screenAt(p[0], p[1], p[2]),
    [c + W / 2 + 400, 1500, c] as [number, number, number],
  );
  await page.mouse.click(box.x + at.x, box.y + at.y);

  // One row at a time (dom 6 dec): the wall clicked shows the wall's row, never the room's beside it.
  const strip = page.getByTestId('3d-surface-inspector');
  await expect(page.getByTestId('3d-wall-row')).toBeVisible();
  await expect(strip).toHaveCount(0);

  // The floor selects the room: its row paints every wall in it.
  const floor = await page.evaluate(
    (p) => (window as unknown as { __rf3dScene: Scene }).__rf3dScene.screenAt(p[0], p[1], p[2]),
    // Beside the wall's row, which sits over the middle of the floor at the bottom of the view.
    [c + 600, 0, c + 300] as [number, number, number],
  );
  await page.mouse.click(box.x + floor.x, box.y + floor.y);
  await expect(strip).toBeVisible();
  await expect(strip).toContainText('Vardagsrum');
  await strip.getByTestId('room-wall-finish').click();
  await page.getByTestId('wall-paint-salvia').click();
  await expect(strip.getByTestId('room-wall-finish-chip')).toBeVisible();
  if (process.env.SHOTS) {
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${process.env.SHOTS}/vaggfarg-3d.png` });
  }

  // The room's colour is set: every wall in it reads it in 3D and in the plan.
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-plan').click();
  await expect.poll(() => roomColor(page)).toBe('#a8b59b');
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => roomColor(page)).toBe(roomBefore);
  expect(errors).toEqual([]);
});

/** The colours wall faces carry of their own: only the clicked wall's inside should get one. */
const ownColours = (page: Page) =>
  page.evaluate(() => (window as unknown as { __rf3dScene: { wallFaceColours: () => string[] } }).__rf3dScene.wallFaceColours());

test('högerklick på en vägg i 3D: kulör på den sidan, Väggdetaljer och Titta närmare', async ({ page }) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openDemoPlanner(page, { blank: true });
  await page.evaluate(
    (pts) => window.__rfEditorDebug!.execute('wall.draw', { points: pts, thicknessMM: 120, heightMM: 2500 }),
    [[-h, -h], [W + h, -h], [W + h, D + h], [-h, D + h], [-h, -h]].map(([x, y]) => ({ x: O + x * U, y: O + y * U })),
  );
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Vardagsrum');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();
  await page.keyboard.press('Escape');
  const roomBefore = await roomColor(page);

  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __rf3dScene?: Scene }).__rf3dScene?.counts().walls ?? 0), { timeout: 20000 })
    .toBe(4);
  const c = O / U;
  await look(page, [c + W / 2, 1600, c + D - 300], [c + W / 2, 1500, c]);
  await page.waitForTimeout(800);
  const box = (await page.locator('canvas').last().boundingBox())!;
  const at = await page.evaluate(
    (p) => (window as unknown as { __rf3dScene: Scene }).__rf3dScene.screenAt(p[0], p[1], p[2]),
    [c + W / 2 + 400, 1500, c] as [number, number, number],
  );
  await page.mouse.click(box.x + at.x, box.y + at.y, { button: 'right' });

  const menu = page.getByTestId('3d-wall-menu');
  await expect(menu).toBeVisible();
  await expect(menu).toContainText('Väggen mot Vardagsrum');
  // The colour is one row: at most six chips and "⋯" for the rest (dom 6 dec), light ones only on a wall.
  expect(await menu.getByTestId('wall-side-swatch').count()).toBeLessThanOrEqual(6);
  await expect(menu.getByTestId('wall-side-swatch-more')).toBeVisible();
  await expect(menu.getByRole('button', { name: 'Terrakotta' })).toHaveCount(0);
  await menu.getByTestId('3d-fold-more').click();
  await expect(menu.getByTestId('3d-wall-look-closer')).toBeVisible();
  await menu.getByRole('button', { name: 'Greige' }).click();
  // The menu stays to try another; only this wall's inside face got the colour, the room's own is untouched.
  await expect(menu).toBeVisible();
  await expect.poll(() => ownColours(page)).toEqual(['#c8bead']);
  await expect(menu.getByTestId('wall-side-room-colour')).toBeVisible();
  if (process.env.SHOTS) {
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${process.env.SHOTS}/vaggmeny-3d.png` });
  }
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => ownColours(page)).toEqual([]);

  // Väggdetaljer from the menu, at the face clicked.
  await page.mouse.click(box.x + at.x, box.y + at.y, { button: 'right' });
  await menu.getByTestId('3d-wall-details').click();
  await expect(page.getByTestId('wall-details-panel')).toBeVisible();
  // The room's own colour was never touched.
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-plan').click();
  expect(await roomColor(page)).toBe(roomBefore);
  expect(errors).toEqual([]);
});
