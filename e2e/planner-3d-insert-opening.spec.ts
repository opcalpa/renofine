/**
 * Dörr och fönster sätts in i 3D (dom 3 dec § 1.1): the rail's Öppning stays in 3D, the door stands in the wall under
 * the pointer with the gaps to the ends, a click sets it there and it stands selected. The wall's own menu sets a
 * window where it was right-clicked.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ locale: 'sv-SE' });
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.use({ viewport: { width: 1400, height: 900 } });
test.describe.configure({ timeout: 180_000 });

type Shape = { id: string; type: string; openingKind?: string; parentWallId?: string; coordinates?: { x1: number; y1: number; x2: number; y2: number } };
type Scene = { screenAt: (x: number, y: number, z: number) => { x: number; y: number }; counts: () => { walls: number; openings: number } };

test('3D: Öppning → Dörr i raden, dörren syns på väggen med avstånden, ett klick sätter den; väggens meny sätter in ett fönster', async ({ page }) => {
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
  const north = await page.evaluate((c) => {
    const shapes = window.__rfEditorDebug!.getShapes() as unknown as Shape[];
    return shapes.find((s) => s.type === 'wall' && Math.abs(s.coordinates!.y1 - (c.y - 200)) < 1 && Math.abs(s.coordinates!.y2 - (c.y - 200)) < 1)!.id;
  }, c);
  const openings = () => page.evaluate(() => (window as unknown as { __rf3dScene: { openings: () => Shape[] } }).__rf3dScene.openings());

  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __rf3dScene?: Scene }).__rf3dScene?.counts().walls ?? 0), { timeout: 60000 }).toBeGreaterThan(0);
  await page.waitForTimeout(800);

  // The rail's Öppning opens its kinds here, and Dörr stays in 3D.
  await page.getByTestId('tool-opening').click();
  await page.getByTestId('tool-opening-door').click();
  await expect(page.getByTestId('plan-return-bar')).toHaveCount(0);
  await expect(page.getByTestId('3d-opening-place-hint')).toBeVisible();

  // Over the far wall's inside face, left of its middle, at hand height: the door shows with its gaps.
  const canvas = (await page.locator('canvas').first().boundingBox())!;
  const p = await page.evaluate(({ x, z }) => (window as unknown as { __rf3dScene: Scene }).__rf3dScene.screenAt(x, 1000, z), { x: c.x / 0.1 - 1500, z: (c.y - 200) / 0.1 + 70 });
  await page.mouse.move(canvas.x + p.x - 20, canvas.y + p.y);
  await page.mouse.move(canvas.x + p.x, canvas.y + p.y);
  const gaps = page.getByTestId('3d-opening-place-gaps');
  await expect(gaps).toBeVisible();
  await expect(gaps).toContainText('890');
  // The three numbers add up to the wall's inside (6 000 between centre lines, less two half walls of 60): the door is
  // measured on the plan's wall, not the scene's copy, and from the inside corners (dom 3 dec § 2.4).
  const parts = ((await gaps.textContent()) ?? '').replace(/\s/g, '').match(/\d+/g)!.map(Number);
  expect(parts.reduce((a, b) => a + b, 0)).toBe(5880);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/dorr-pa-vaggen.png` });

  await page.mouse.click(canvas.x + p.x, canvas.y + p.y);
  await expect.poll(async () => (await openings()).length).toBe(1);
  const door = (await openings())[0];
  expect(door.openingKind).toBe('door');
  expect(door.parentWallId).toBe(north);
  await expect(page.getByTestId('3d-opening-row')).toBeVisible();
  await expect(page.getByTestId('3d-opening-place-hint')).toHaveCount(0);

  // The wall's menu: a window where it was right-clicked.
  const q = await page.evaluate(({ x, z }) => (window as unknown as { __rf3dScene: Scene }).__rf3dScene.screenAt(x, 1400, z), { x: c.x / 0.1 + 1500, z: (c.y - 200) / 0.1 + 70 });
  await page.mouse.click(canvas.x + q.x, canvas.y + q.y, { button: 'right' });
  await page.getByTestId('3d-fold-insert').click();
  await page.getByTestId('3d-wall-insert-window').click();
  await expect.poll(async () => (await openings()).filter((o) => o.openingKind === 'window').length).toBe(1);
  await expect(page.getByTestId('3d-opening-row')).toContainText('Fönster');

  // The plan's keys (dom 3 dec § 1.2): Esc lets go of the selection first, D puts a door in hand, Esc lets go of it,
  // Shift-click adds the wall to the window, Delete takes both, ⌘A selects everything the view shows.
  await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate(() => (window as unknown as { __rf3dScene: { selectedIds: () => string[] } }).__rf3dScene.selectedIds())).toEqual([]);
  await page.keyboard.press('d');
  await expect(page.getByTestId('3d-opening-place-hint')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('3d-opening-place-hint')).toHaveCount(0);

  const win = (await openings()).find((o) => o.openingKind === 'window')!;
  const w = await page.evaluate(({ x, z }) => (window as unknown as { __rf3dScene: Scene }).__rf3dScene.screenAt(x, 1400, z), { x: c.x / 0.1 + 1500, z: (c.y - 200) / 0.1 + 70 });
  await page.mouse.click(canvas.x + w.x, canvas.y + w.y);
  const side = await page.evaluate(({ x, z }) => (window as unknown as { __rf3dScene: Scene }).__rf3dScene.screenAt(x, 1000, z), { x: c.x / 0.1 + 3000 - 70, z: c.y / 0.1 });
  // Shift on the wall behind a selected thing keeps the selection (Carl 9 dec, 54d420eb): Shift adds walls to walls only.
  await page.keyboard.down('Shift');
  await page.mouse.click(canvas.x + side.x, canvas.y + side.y);
  await page.keyboard.up('Shift');
  const selected = () => page.evaluate(() => (window as unknown as { __rf3dScene: { selectedIds: () => string[] } }).__rf3dScene.selectedIds());
  await expect.poll(async () => await selected()).toEqual([win.id]);
  await page.keyboard.press('Delete');
  await expect.poll(async () => (await openings()).some((o) => o.id === win.id)).toBe(false);
  // The wall on its own: a plain click, then Delete.
  await page.mouse.click(canvas.x + side.x, canvas.y + side.y);
  await expect.poll(async () => (await selected()).length).toBe(1);
  await page.keyboard.press('Delete');
  await expect.poll(() => page.evaluate(() => (window as unknown as { __rf3dScene: Scene }).__rf3dScene.counts().walls)).toBe(3);

  await page.keyboard.press('Meta+a');
  await expect.poll(async () => (await selected()).length).toBe(4);

  expect(errors).toEqual([]);
});
