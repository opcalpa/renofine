/**
 * T-möten (wall-tool-t-snap-and-stems-follow): the wall tool snaps onto the
 * side of a wall and stores the end on its centre line, so a wall drawn
 * across a room makes two rooms. Moving the host wall across itself takes the
 * T along; Ångra undoes each step.
 */
import { test, expect, type Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const SHOTS = process.env.RF_SHOTS;

const toScreen = (page: Page, wx: number, wy: number) =>
  page.evaluate(({ wx, wy }) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + wx * v.zoom + v.panX, y: r.top + wy * v.zoom + v.panY };
  }, { wx, wy });

test('T-möte: en vägg ritad mot sidan av en annan fäster på mittlinjen, delar rummet och följer med när värdväggen flyttas', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - 250, y: c.y - 200 }, { x: c.x + 250, y: c.y - 200 }, { x: c.x + 250, y: c.y + 200 }, { x: c.x - 250, y: c.y + 200 }, { x: c.x - 250, y: c.y - 200 }],
      thicknessMM: 120,
    });
  }, c);
  const naming = page.getByRole('dialog');
  const dismiss = async () => {
    for (let i = 0; i < 3 && (await naming.isVisible()); i++) await naming.getByRole('button', { name: /Hoppa över|Behåll/ }).click();
  };
  await expect.poll(async () => { await dismiss(); return naming.isVisible(); }).toBe(false);
  const rooms = () => page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'room' && !s.metadata?.detached).length);
  await expect.poll(rooms).toBe(1);

  // W, then click at the inner face of the top wall and of the bottom wall (off the centre line, off the grid).
  await page.keyboard.press('w');
  const a = await toScreen(page, c.x + 13, c.y - 196);
  const b = await toScreen(page, c.x + 13, c.y + 196);
  await page.mouse.move(a.x, a.y);
  await page.mouse.move(a.x + 1, a.y);
  await page.mouse.click(a.x + 1, a.y);
  await page.mouse.move(b.x, b.y, { steps: 6 });
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/wall-tee-glyph.png` });
  await page.mouse.click(b.x, b.y);
  await page.keyboard.press('Enter');

  const stem = await page.evaluate((c) => {
    const w = window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall') as unknown as { id: string; coordinates: { x1: number; y1: number; x2: number; y2: number } }[];
    return w.find((s) => Math.abs(s.coordinates.x1 - s.coordinates.x2) < 2 && Math.abs(s.coordinates.x1 - c.x) < 20)!;
  }, c);
  expect(stem).toBeTruthy();
  const ys = [stem.coordinates.y1, stem.coordinates.y2].sort((p, q) => p - q);
  expect(Math.abs(ys[0] - (c.y - 200))).toBeLessThan(0.5);
  expect(Math.abs(ys[1] - (c.y + 200))).toBeLessThan(0.5);
  await expect.poll(async () => { await dismiss(); return rooms(); }).toBe(2);
  await dismiss();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/wall-tee-two-rooms.png` });

  // The top wall moves up 200 mm: the T's end goes along, still two rooms.
  const top = await page.evaluate((c) => {
    const w = window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall') as unknown as { id: string; coordinates: { x1: number; y1: number; x2: number; y2: number } }[];
    return w.find((s) => Math.abs(s.coordinates.y1 - (c.y - 200)) < 0.5 && Math.abs(s.coordinates.y2 - (c.y - 200)) < 0.5)!.id;
  }, c);
  await page.evaluate((id) => window.__rfEditorDebug!.execute('shape.move', { ids: [id], dx: 0, dy: -20 }), top);
  const moved = await page.evaluate((id) => window.__rfEditorDebug!.getShapes().find((s) => s.id === id)!.coordinates as { y1: number; y2: number }, stem.id);
  expect(Math.abs(Math.min(moved.y1, moved.y2) - (c.y - 220))).toBeLessThan(0.5);
  await expect.poll(async () => { await dismiss(); return rooms(); }).toBe(2);

  await page.keyboard.press('Escape');
  await page.keyboard.press('ControlOrMeta+z');
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(rooms).toBe(1);
});
