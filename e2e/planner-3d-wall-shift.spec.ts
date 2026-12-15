/**
 * Flytta en vägg med ett grepp (dom 3 dec § 1.5) and väggar i följd (§ 1.4), in 3D: a selected wall's double arrow
 * moves it across itself in steps of 50, the room's inner measure stands at each end of the arrow and is typed, a free
 * end's "+" draws on from there. Ångra takes a move back in one step.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ locale: 'sv-SE' });
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.use({ viewport: { width: 1400, height: 900 } });
test.describe.configure({ timeout: 180_000 });

type Look = { look: (from: [number, number, number], at: [number, number, number]) => void };
type Wall = { id: string; type: string; coordinates: { x1: number; y1: number; x2: number; y2: number } };
type Scene = { select: (ids: string[]) => void; wallLines: () => Wall[] };
const walls = (page: Page) =>
  page.evaluate(() => {
    const scene = (window as unknown as { __rf3dScene?: Scene }).__rf3dScene;
    return scene ? scene.wallLines() : window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall');
  }) as Promise<Wall[]>;
const select = (page: Page, id: string) => page.evaluate((id) => (window as unknown as { __rf3dScene: Scene }).__rf3dScene.select([id]), id);
const wallX = async (page: Page, id: string) => (await walls(page)).find((w) => w.id === id)!.coordinates.x1;

test('3D: pilparet flyttar väggen i steg om 50, innermåttet skrivs, "+" ritar vidare', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: Math.round((r.width / 2 - v.panX) / v.zoom), y: Math.round((r.height / 2 - v.panY) / v.zoom) };
  });
  // A room 5 000 × 4 000 (centre lines), and a free wall standing out from its west wall.
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - 250, y: c.y - 200 }, { x: c.x + 250, y: c.y - 200 }, { x: c.x + 250, y: c.y + 200 }, { x: c.x - 250, y: c.y + 200 }, { x: c.x - 250, y: c.y - 200 }],
      thicknessMM: 100,
    });
  }, c);
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Rum');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();
  await page.keyboard.press('Escape');
  await page.evaluate((c) => window.__rfEditorDebug!.execute('wall.draw', { points: [{ x: c.x - 250, y: c.y + 100 }, { x: c.x - 130, y: c.y + 100 }], thicknessMM: 100 }), c);
  const east = (await walls(page)).find((w) => Math.abs(w.coordinates.x1 - (c.x + 250)) < 1 && Math.abs(w.coordinates.x2 - (c.x + 250)) < 1)!;
  expect(east).toBeTruthy();

  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __rf3dScene?: { counts: () => { walls: number } } }).__rf3dScene?.counts().walls ?? 0), { timeout: 60000 }).toBe(5);
  // From inside the room, looking at the east wall.
  await page.evaluate((c) => (window as unknown as { __rf3d: Look }).__rf3d.look([c.x * 10 - 1800, 1700, c.y * 10 + 400], [c.x * 10 + 2500, 900, c.y * 10]), c);
  await select(page, east.id);
  await expect(page.getByTestId('3d-wall-shift')).toBeVisible();

  // The room's inner measure on the inside: 5 000 − 100 = 4 900. The outside has no wall across.
  const gaps = page.locator('[data-testid^="3d-wall-gap-"]');
  await expect(gaps).toHaveCount(1);
  await expect(gaps.first()).toHaveText('4 900');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/vagg-pilpar.png` });

  // Dragged toward the inner measure: the wall comes in, in whole steps of 50.
  const grip = (await page.getByTestId('3d-wall-shift').boundingBox())!;
  const gap = (await gaps.first().boundingBox())!;
  const from = { x: grip.x + grip.width / 2, y: grip.y + grip.height / 2 };
  const dir = { x: gap.x + gap.width / 2 - from.x, y: gap.y + gap.height / 2 - from.y };
  const len = Math.hypot(dir.x, dir.y);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(from.x + (dir.x / len) * i * 8, from.y + (dir.y / len) * i * 8);
  await expect(page.getByTestId('3d-wall-shift-readout')).toBeVisible();
  await page.mouse.up();
  const moved = (await wallX(page, east.id)) - (c.x + 250);
  expect(moved).toBeLessThan(0);
  expect(Math.abs(Math.round(moved * 10) % 50)).toBe(0);
  // One Ångra takes the whole drag back.
  await page.keyboard.press('Control+z');
  await expect.poll(() => wallX(page, east.id)).toBe(c.x + 250);

  // Typed: 4 500 inside, so the wall comes in 400.
  await select(page, east.id);
  await gaps.first().dblclick();
  await page.locator('[data-testid^="3d-wall-gap-"][data-testid$="-input"]').fill('4500');
  await page.locator('[data-testid^="3d-wall-gap-"][data-testid$="-input"]').press('Enter');
  await expect.poll(() => wallX(page, east.id)).toBeCloseTo(c.x + 210, 3);
  await expect(gaps.first()).toHaveText('4 500');

  // A free wall: its end has the "+", and drawing on starts there.
  const stub = (await walls(page)).find((w) => Math.abs(w.coordinates.x2 - (c.x - 130)) < 1 || Math.abs(w.coordinates.x1 - (c.x - 130)) < 1)!;
  await select(page, stub.id);
  const plus = page.locator('[data-testid^="3d-wall-plus-"]');
  await expect(plus).toHaveCount(1);
  await plus.click();
  await expect(page.getByTestId('3d-wall-draw-hint')).toBeVisible();
  // The wall starts at the end: moved over the floor, the rubber band and its length are there without a first click.
  const canvasBox = (await page.locator('canvas').first().boundingBox())!;
  await expect(async () => {
    await page.mouse.move(canvasBox.x + canvasBox.width / 2 + 40, canvasBox.y + canvasBox.height - 120);
    await page.mouse.move(canvasBox.x + canvasBox.width / 2 + 44, canvasBox.y + canvasBox.height - 118);
    await expect(page.getByTestId('3d-wall-draw-length')).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15000 });
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/vagg-plus.png` });
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('3d-wall-draw-hint')).toBeHidden();

  expect(errors).toEqual([]);
});
