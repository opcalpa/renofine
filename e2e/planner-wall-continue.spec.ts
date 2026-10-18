/**
 * wall-continue-from-free-end: a selected wall shows a plus beyond each free
 * end. A click on it starts the wall tool there; the new walls start exactly
 * at the old end, take its thickness, and Enter hands back to select. One
 * Ångra takes the chain away. A corner has no plus.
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

type Wall = { id: string; thicknessMM?: number; coordinates: { x1: number; y1: number; x2: number; y2: number } };
const walls = (page: Page) => page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall') as unknown as Wall[]);

test('plus vid en fri väggände ritar vidare därifrån, tar väggens tjocklek, och ett Ångra tar bort kedjan', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  const wallId = await page.evaluate((c) => {
    const made = window.__rfEditorDebug!.execute('wall.draw', { points: [{ x: c.x - 200, y: c.y }, { x: c.x + 100, y: c.y }], thicknessMM: 150 }) as { id: string }[];
    return made[0].id;
  }, c);
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), wallId);
  const plus = await gripAt(page, `wallplus:${wallId}:end`);
  expect(plus).not.toBeNull();
  expect(await gripAt(page, `wallplus:${wallId}:start`)).not.toBeNull();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/wall-plus.png` });

  await page.mouse.click(plus!.x, plus!.y);
  const p1 = await toScreen(page, c.x + 100, c.y + 200);
  const p2 = await toScreen(page, c.x - 100, c.y + 200);
  await page.mouse.move(p1.x, p1.y, { steps: 5 });
  await page.mouse.click(p1.x, p1.y);
  await page.mouse.move(p2.x, p2.y, { steps: 5 });
  await page.mouse.click(p2.x, p2.y);
  await page.keyboard.press('Enter');

  const after = await walls(page);
  expect(after.length).toBe(3);
  const next = after.find((w) => w.id !== wallId && Math.abs(w.coordinates.x1 - (c.x + 100)) < 0.01 && Math.abs(w.coordinates.y1 - c.y) < 0.01);
  expect(next, 'the new wall starts exactly at the old end').toBeTruthy();
  expect(next!.thicknessMM).toBe(150);
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug!.getTool())).toBe('select');

  // A corner has no plus: the old wall's end is now joined.
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), wallId);
  expect(await gripAt(page, `wallplus:${wallId}:end`)).toBeNull();
  expect(await gripAt(page, `wallplus:${wallId}:start`)).not.toBeNull();

  await page.keyboard.press('Escape');
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(async () => (await walls(page)).length).toBe(1);
});

test('plusset syns redan när man håller musen över en vägg som inte är markerad', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  const wallId = await page.evaluate((c) => (window.__rfEditorDebug!.execute('wall.draw', { points: [{ x: c.x - 200, y: c.y }, { x: c.x + 100, y: c.y }], thicknessMM: 150 }) as { id: string }[])[0].id, c);
  await page.evaluate(() => window.__rfEditorDebug!.select([]));
  expect(await gripAt(page, `wallplus:${wallId}:end`)).toBeNull();
  const onWall = await toScreen(page, c.x, c.y);
  await page.mouse.move(onWall.x, onWall.y, { steps: 4 });
  await expect.poll(() => gripAt(page, `wallplus:${wallId}:end`)).not.toBeNull();
  // Moving on to the plus keeps it; a click on it draws on from the end.
  const plus = (await gripAt(page, `wallplus:${wallId}:end`))!;
  await page.mouse.move(plus.x, plus.y, { steps: 8 });
  expect(await gripAt(page, `wallplus:${wallId}:end`)).not.toBeNull();
  await page.mouse.click(plus.x, plus.y);
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug!.getTool())).toBe('wall');
  await page.keyboard.press('Escape');
});
