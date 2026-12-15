/**
 * Öppningen formas där man ser den (dom 3 dec, Carl: kör): a click at the edge of a bare hole in 3D takes the
 * opening, its row says Bredd and Höjd, the top grip goes "Till taket" and back, and the width is typed.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ locale: 'sv-SE' });
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.use({ viewport: { width: 1400, height: 900 } });
test.describe.configure({ timeout: 180_000 });

type Shape = { id: string; type: string; positionOnWall?: number; metadata?: { heightMM?: number; widthMM?: number; toCeiling?: boolean }; coordinates?: { x1: number; y1: number; x2: number; y2: number } };
type Scene = { screenAt: (x: number, y: number, z: number) => { x: number; y: number }; counts: () => { walls: number; openings: number } };

test('3D: ett klick i öppningens kant tar öppningen, den dras till taket och tillbaka, bredden skrivs, den dras längs väggen och avståndet skrivs', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - 300, y: c.y - 200 }, { x: c.x + 300, y: c.y - 200 }, { x: c.x + 300, y: c.y + 200 }, { x: c.x - 300, y: c.y + 200 }, { x: c.x - 300, y: c.y - 200 }],
      thicknessMM: 120,
      heightMM: 2400,
    });
  }, c);
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Hall');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();
  await page.keyboard.press('Escape');
  // A bare hole, 900 wide, in the far (north) wall.
  const id = await page.evaluate((c) => {
    const shapes = window.__rfEditorDebug!.getShapes() as unknown as Shape[];
    const north = shapes.find((s) => s.type === 'wall' && Math.abs(s.coordinates!.y1 - (c.y - 200)) < 1 && Math.abs(s.coordinates!.y2 - (c.y - 200)) < 1)!;
    window.__rfEditorDebug!.execute('opening.add', { wallId: north.id, t: 0.5, kind: 'passage', widthMM: 900 });
    return (window.__rfEditorDebug!.getShapes() as unknown as Shape[]).find((s) => s.type === 'opening')!.id;
  }, c);
  const stored = () => page.evaluate((id) => (window as unknown as { __rf3dScene: { shape: (id: string) => Shape } }).__rf3dScene.shape(id), id);

  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __rf3dScene?: Scene }).__rf3dScene?.counts().openings ?? 0), { timeout: 60000 }).toBe(1);
  await page.waitForTimeout(800);

  // The click lands in the hole's side band, near its left edge, at hand height.
  const canvas = (await page.locator('canvas').first().boundingBox())!;
  const p = await page.evaluate(({ x, z }) => (window as unknown as { __rf3dScene: Scene }).__rf3dScene.screenAt(x, 1000, z), { x: c.x / 0.1 - 450 + 60, z: (c.y - 200) / 0.1 });
  await page.mouse.click(canvas.x + p.x, canvas.y + p.y);
  const row = page.getByTestId('3d-opening-row');
  await expect(row).toBeVisible();
  await expect(row).toContainText('Öppning');
  await expect(page.getByTestId('3d-opening-width')).toContainText('900');
  await expect(page.getByTestId('3d-opening-height')).toContainText('2 100');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/oppning-rad.png` });

  // The top grip dragged up: it catches at the wall's top, Till taket.
  const top = (await page.getByTestId('3d-opening-grip-top').boundingBox())!;
  await page.mouse.move(top.x + top.width / 2, top.y + top.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 20; i++) await page.mouse.move(top.x + top.width / 2, top.y + top.height / 2 - i * 8);
  await page.mouse.up();
  await expect.poll(async () => (await stored()).metadata?.toCeiling).toBe(true);
  await expect(page.getByTestId('3d-opening-height')).toContainText('Till taket');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/oppning-till-taket.png` });

  // Still an opening.
  expect((await stored()).type).toBe('opening');

  // Typed lower: the lintel comes back.
  await page.getByTestId('3d-opening-height').dblclick();
  await page.getByTestId('3d-opening-height-input').fill('2000');
  await page.getByTestId('3d-opening-height-input').press('Enter');
  await expect.poll(async () => (await stored()).metadata?.heightMM).toBe(2000);
  expect((await stored()).metadata?.toCeiling).toBeUndefined();

  // The width typed in the row.
  await page.getByTestId('3d-opening-width').dblclick();
  await page.getByTestId('3d-opening-width-input').fill('1200');
  await page.getByTestId('3d-opening-width-input').press('Enter');
  await expect.poll(async () => (await stored()).metadata?.widthMM).toBe(1200);

  // The selected opening dragged along its wall: it slides, the camera stands still.
  const before = (await stored()).positionOnWall!;
  const q = await page.evaluate(({ x, z }) => (window as unknown as { __rf3dScene: Scene }).__rf3dScene.screenAt(x, 1500, z), { x: c.x / 0.1 - 600 + 60, z: (c.y - 200) / 0.1 });
  // The scene redraws the wider opening a frame after the store has it: the drag is tried again until it lands.
  await expect(async () => {
    await page.mouse.move(canvas.x + q.x, canvas.y + q.y);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(canvas.x + q.x + i * 10, canvas.y + q.y);
    await page.mouse.up();
    expect((await stored()).positionOnWall!).toBeGreaterThan(before + 0.01);
  }).toPass({ timeout: 10000 });

  // The gap to the wall's start, typed: 300 from the inside corner (dom 3 dec § 2.4), what a tape measure reads. The
  // walls are 120 thick, so the opening sits 360 from the centre line's end of the 6 000 wall.
  await page.getByTestId('3d-opening-gap-start').dblclick();
  await page.getByTestId('3d-opening-gap-start-input').fill('300');
  await page.getByTestId('3d-opening-gap-start-input').press('Enter');
  await expect.poll(async () => Math.round((await stored()).positionOnWall! * 6000 - 600)).toBe(360);
  await expect(page.getByTestId('3d-opening-gap-start')).toContainText('300');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/oppning-flyttad.png` });
  expect(errors).toEqual([]);
});
