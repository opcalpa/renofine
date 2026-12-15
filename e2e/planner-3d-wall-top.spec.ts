/**
 * Väggen formas där man ser den (omdömesmodellen 3 dec, Carl: kör): a half wall with a rounded corner is drawn,
 * lowered and rounded in 3D, with grips on the selected wall and the row at the click. One drag is one Ångra.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ locale: 'sv-SE' });
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.use({ viewport: { width: 1400, height: 900 } });
test.describe.configure({ timeout: 180_000 });

type Wall = { id: string; type: string; heightMM?: number; wallTop?: { startMM?: number; endMM?: number; startRadiusMM?: number; endRadiusMM?: number } };
/** The wall as stored, read through 3D's debug hook (the plan's is gone while 3D shows). */
const wallOf = (page: Page, id: string) =>
  page.evaluate((id) => (window as unknown as { __rf3dScene: { wallTop: (id: string) => Wall } }).__rf3dScene.wallTop(id), id);

test('3D: halvväggen sänks, hörnet rundas och lutas, ett drag är ett Ångra', async ({ page }) => {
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
  // The half wall: from the west wall's face into the room, 1 200 mm.
  const before = await page.evaluate(() => window.__rfEditorDebug!.getShapes().map((s) => s.id));
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', { points: [{ x: c.x - 294, y: c.y }, { x: c.x - 174, y: c.y }], thicknessMM: 120, heightMM: 2400 });
  }, c);
  await page.keyboard.press('Escape');
  const stub = await page.evaluate((before) =>
    (window.__rfEditorDebug!.getShapes() as unknown as Wall[]).find((s) => s.type === 'wall' && !before.includes(s.id))!.id, before);

  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), stub);
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect(page.getByTestId('3d-wall-grip-height')).toBeVisible({ timeout: 60000 });
  const row = page.getByTestId('3d-wall-row');
  // The wall's measures, as the plan's row has them: length, thickness, height.
  await expect(row).toContainText('Höjd 2 400');
  await expect(page.getByTestId('3d-wall-length')).toContainText('Längd');
  await page.getByTestId('3d-wall-thickness').dblclick();
  await page.getByTestId('3d-wall-thickness-input').fill('100');
  await page.getByTestId('3d-wall-thickness-input').press('Enter');
  await expect(page.getByTestId('3d-wall-thickness')).toContainText('100');
  if (process.env.SHOTS) await page.getByTestId('3d-wall-row').screenshot({ path: `${process.env.SHOTS}/vagg-rad.png` });

  // The height, typed: a double-click on it.
  await page.getByTestId('3d-wall-height').dblclick();
  await page.getByTestId('3d-wall-height-input').fill('1200');
  await page.getByTestId('3d-wall-height-input').press('Enter');
  await expect.poll(async () => (await wallOf(page, stub)).heightMM).toBe(1200);
  await expect(row).toContainText('Höjd 1 200');

  // A click on a top corner goes in to it; Rundat rounds it.
  await page.getByTestId('3d-wall-grip-end').click();
  await expect(row).toContainText('Hörnet');
  await page.getByTestId('3d-wall-corner-round').click();
  await expect.poll(async () => (await wallOf(page, stub)).wallTop?.endRadiusMM).toBe(400);
  await expect(page.getByTestId('3d-wall-grip-radius')).toBeVisible();

  // The other corner dragged down: the top slopes to it, in steps of 50, and one Ångra takes the drag back.
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/vagg-rundad.png` });
  const grip = (await page.getByTestId('3d-wall-grip-start').boundingBox())!;
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 6; i++) await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2 + i * 10);
  await page.mouse.up();
  const sloped = (await wallOf(page, stub)).wallTop!;
  expect(sloped.startMM).toBeLessThan(1200);
  expect(sloped.startMM! % 50).toBe(0);
  expect(sloped.endRadiusMM).toBe(400);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/vagg-lutad.png` });
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z');
  await expect.poll(async () => (await wallOf(page, stub)).wallTop?.startMM ?? 1200).toBe(1200);
  expect((await wallOf(page, stub)).wallTop?.endRadiusMM).toBe(400);

  // The radius typed in the row: a double-click on it.
  await page.getByTestId('3d-wall-radius').dblclick();
  await page.getByTestId('3d-wall-radius-input').fill('250');
  await page.getByTestId('3d-wall-radius-input').press('Enter');
  await expect.poll(async () => (await wallOf(page, stub)).wallTop?.endRadiusMM).toBe(250);

  // Spetsigt takes the corner back to sharp: a straight wall stores no top.
  await expect(row).toContainText('Hörnet');
  await page.getByTestId('3d-wall-corner-sharp').click();
  await expect.poll(async () => (await wallOf(page, stub)).wallTop).toBeUndefined();
  expect(errors).toEqual([]);
});

test('3D: Vägg ritar på golvet från väggens sida, längden i steg om 50, och den nya väggen står markerad', async ({ page }) => {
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
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __rf3dScene?: { counts: () => { walls: number } } }).__rf3dScene?.counts().walls ?? 0), { timeout: 60000 }).toBe(4);
  await page.waitForTimeout(800);

  await page.getByTestId('tool-wall').click();
  await expect(page.getByTestId('3d-wall-draw-hint')).toBeVisible();
  // West wall's inner face, in scene mm (plan units / 0.1).
  const face = (c.x - 300) / 0.1 + 60;
  const midZ = c.y / 0.1;
  type S = { screenAt: (x: number, y: number, z: number) => { x: number; y: number } };
  const screen = (x: number, z: number) => page.evaluate(({ x, z }) => (window as unknown as { __rf3dScene: S }).__rf3dScene.screenAt(x, 0, z), { x, z });
  const canvas = (await page.locator('canvas').first().boundingBox())!;
  const a = await screen(face + 40, midZ + 30);
  const b = await screen(face + 1215, midZ + 120);
  // The tool is in hand in the scene once its target follows the pointer.
  await page.mouse.move(canvas.x + a.x, canvas.y + a.y);
  await page.mouse.move(canvas.x + a.x + 2, canvas.y + a.y);
  await expect(page.getByTestId('3d-wall-draw-target')).toBeVisible();
  await page.mouse.click(canvas.x + a.x, canvas.y + a.y);
  await page.mouse.move(canvas.x + b.x, canvas.y + b.y);
  await expect(page.getByTestId('3d-wall-draw-length')).toHaveText('1 200');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/vagg-ritas.png` });
  await page.mouse.click(canvas.x + b.x, canvas.y + b.y);

  // Walls in a row (dom 3 dec § 1.4): the next one starts at its end, until Esc.
  await expect(page.getByTestId('3d-wall-draw-hint')).toBeVisible();
  const d = await screen(face + 1215, midZ + 900);
  await page.mouse.move(canvas.x + d.x, canvas.y + d.y);
  await expect(page.getByTestId('3d-wall-draw-length')).toBeVisible();
  await page.mouse.click(canvas.x + d.x, canvas.y + d.y);
  await expect.poll(() => page.evaluate(() => (window as unknown as { __rf3dScene: { counts: () => { walls: number } } }).__rf3dScene.counts().walls)).toBe(6);
  // Esc keeps both and goes back to Markera. The last one stands selected: the room's height, its height grip ready.
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('3d-wall-draw-hint')).toBeHidden();
  await expect(page.getByTestId('3d-wall-grip-height')).toBeVisible({ timeout: 10000 });
  const made = await page.evaluate(() => {
    const st = (window as unknown as { __rf3dScene: { selected: () => string | null; wallTop: (id: string) => { heightMM?: number } | null } }).__rf3dScene;
    const id = st.selected();
    return id ? st.wallTop(id) : null;
  });
  expect(made?.heightMM).toBe(2400);
  await expect(page.getByTestId('3d-wall-row')).toContainText('Höjd 2 400');
  const walls = await page.evaluate(() => (window as unknown as { __rf3dScene: { counts: () => { walls: number } } }).__rf3dScene.counts().walls);
  expect(walls).toBe(6);
  expect(errors).toEqual([]);
});
