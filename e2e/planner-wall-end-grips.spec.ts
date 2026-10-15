/**
 * Ändgrepp (wall-end-grips-detach-to-t): a selected wall has a grip just
 * inside each end that moves only that end. Dropped on another wall it
 * stands there as a T — a wall across a room makes two rooms, one Ångra one;
 * pulled out of a corner, the other wall of the corner stays.
 */
import { test, expect, type Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const SHOTS = process.env.RF_SHOTS;

async function gripAt(page: Page, name: string) {
  return page.evaluate((name) => {
    type N = { attrs: { name?: string }; getClientRect: () => { x: number; y: number; width: number; height: number } };
    const st = (window as unknown as { Konva: { stages: { find: (f: (n: N) => boolean) => N[]; container: () => HTMLElement }[] } }).Konva.stages.find((s) => s.find((n) => n.attrs.name === name).length);
    if (!st) return null;
    const r = st.find((n) => n.attrs.name === name)[0].getClientRect();
    const b = st.container().getBoundingClientRect();
    return { x: b.left + r.x + r.width / 2, y: b.top + r.y + r.height / 2 };
  }, name);
}

const toScreen = (page: Page, wx: number, wy: number) =>
  page.evaluate(({ wx, wy }) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + wx * v.zoom + v.panX, y: r.top + wy * v.zoom + v.panY };
  }, { wx, wy });

async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(from.x + ((to.x - from.x) * i) / 8, from.y + ((to.y - from.y) * i) / 8);
  await page.mouse.up();
}

test('ändgrepp: en vägg dragen till motstående vägg blir ett T och delar rummet; ångra; ett hörn lossar utan grannen', async ({ page }) => {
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
  await expect(naming).toBeVisible();
  await naming.getByRole('button', { name: /Hoppa över|Behåll/ }).click();
  await expect(naming).toBeHidden();
  const rooms = () => page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'room' && !s.metadata?.detached).length);
  await expect.poll(rooms).toBe(1);

  // A stub from the top wall halfway down, then its free end's grip dragged onto the bottom wall.
  const stub = await page.evaluate((c) => {
    const made = window.__rfEditorDebug!.execute('wall.draw', { points: [{ x: c.x, y: c.y - 200 }, { x: c.x, y: c.y }], thicknessMM: 100 }) as { id: string }[];
    return made[0].id;
  }, c);
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), stub);
  const grip = await gripAt(page, `wallend:${stub}:end`);
  expect(grip).not.toBeNull();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/wall-end-grips.png` });
  const onBottom = await toScreen(page, c.x + 3, c.y + 205);
  await drag(page, grip!, onBottom);
  // Standing on the bottom wall's centre line, not just near it: the loop closes on both sides.
  const end = await page.evaluate((id) => (window.__rfEditorDebug!.getShapes().find((s) => s.id === id)!.coordinates as { x2: number; y2: number }), stub);
  expect(Math.abs(end.y2 - (c.y + 200))).toBeLessThan(0.5);
  const dismiss = async () => {
    for (let i = 0; i < 3 && (await naming.isVisible()); i++) await naming.getByRole('button', { name: /Hoppa över|Behåll/ }).click();
  };
  await expect.poll(async () => { await dismiss(); return rooms(); }).toBe(2);
  await dismiss();

  await page.keyboard.press('Escape');
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(rooms).toBe(1);

  // Out of a corner: the top wall's left end moves in; the left wall's top end stays where it was.
  const [top, left] = await page.evaluate((c) => {
    const walls = window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall') as unknown as { id: string; coordinates: { x1: number; y1: number; x2: number; y2: number } }[];
    const t = walls.find((w) => Math.abs(w.coordinates.y1 - (c.y - 200)) < 0.5 && Math.abs(w.coordinates.y2 - (c.y - 200)) < 0.5 && Math.abs(w.coordinates.x1 - w.coordinates.x2) > 400)!;
    const l = walls.find((w) => Math.abs(w.coordinates.x1 - (c.x - 250)) < 0.5 && Math.abs(w.coordinates.x2 - (c.x - 250)) < 0.5)!;
    return [t, l];
  }, c);
  const leftBefore = left.coordinates;
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), top.id);
  const startGrip = await gripAt(page, `wallend:${top.id}:${top.coordinates.x1 < top.coordinates.x2 ? 'start' : 'end'}`);
  const inward = await toScreen(page, c.x - 150, c.y - 160);
  await drag(page, startGrip!, inward);
  const after = await page.evaluate((ids) => ids.map((id) => window.__rfEditorDebug!.getShapes().find((s) => s.id === id)!.coordinates), [top.id, left.id]);
  expect(after[1]).toEqual(leftBefore);
  expect(after[0]).not.toEqual(top.coordinates);
});
