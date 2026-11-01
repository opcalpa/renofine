/**
 * room-follows-walls-over-gaps-and-manual-release: a room bound to its walls
 * keeps following when a corner is pulled 300 mm apart (no stale floor), the
 * bar offers to close the gap, and "Forma golvytan för hand" gives corners to
 * drag until "Låt golvytan följa väggarna" takes them back.
 */
import { test, expect, type Page } from '@playwright/test';
import { openDemoPlanner, openSelectionMore } from './lib/demoPlanner';

const SHOTS = process.env.RF_SHOTS;

type Shape = { id: string; type: string; area?: number; metadata?: Record<string, unknown>; coordinates: Record<string, number> & { points?: { x: number; y: number }[] } };
const shapes = (page: Page) => page.evaluate(() => window.__rfEditorDebug!.getShapes() as unknown as Shape[]);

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

test('ett rum följer väggarna över ett glapp, glappet stängs, och ytan kan formas för hand och lämnas tillbaka', async ({ page }) => {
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
  const room = (await shapes(page)).find((s) => s.type === 'room')!;
  const areaBefore = room.area!;

  // Pull the left wall's top end 300 mm down and move the right wall 300 mm out: the room must still grow with it.
  await page.evaluate((c) => {
    const d = window.__rfEditorDebug!;
    const walls = d.getShapes().filter((s) => s.type === 'wall') as unknown as { id: string; coordinates: { x1: number; y1: number; x2: number; y2: number } }[];
    const left = walls.find((w) => Math.abs(w.coordinates.x1 - (c.x - 250)) < 0.5 && Math.abs(w.coordinates.x2 - (c.x - 250)) < 0.5)!;
    const lc = left.coordinates;
    const top = lc.y1 < lc.y2 ? 'start' : 'end';
    d.execute('shapes.update', { label: 'test', changes: [{ id: left.id, updates: { coordinates: top === 'start' ? { ...lc, y1: lc.y1 + 30 } : { ...lc, y2: lc.y2 + 30 } } }] });
    const right = walls.find((w) => Math.abs(w.coordinates.x1 - (c.x + 250)) < 0.5 && Math.abs(w.coordinates.x2 - (c.x + 250)) < 0.5)!;
    d.execute('shape.move', { ids: [right.id], dx: 30, dy: 0 });
  }, c);
  const bridged = (await shapes(page)).find((s) => s.id === room.id)!;
  expect(bridged.metadata?.boundToWalls).toBe(true);
  expect(bridged.metadata?.gapBridged).toBe(true);
  expect(bridged.area!).toBeGreaterThan(areaBefore + 1);

  // Selected: the bar offers to close the 300 mm gap; closing it clears the mark.
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), room.id);
  const close = page.getByTestId('room-gap-close');
  await expect(close).toBeVisible();
  await expect(close).toContainText('300');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/room-gap-bridged.png` });
  await close.click();
  await expect(page.getByText('Rummet följer nu väggarna')).toBeVisible();
  const closed = (await shapes(page)).find((s) => s.id === room.id)!;
  expect(closed.metadata?.gapBridged).toBeUndefined();

  // Shape by hand: corner grips appear, a dragged corner changes the area; following again takes the walls' shape back.
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), room.id);
  await openSelectionMore(page);
  await page.getByTestId('room-release-shape').click();
  await expect.poll(async () => (await gripAt(page, `roomvertex:${room.id}:0`)) !== null).toBe(true);
  const grip = (await gripAt(page, `roomvertex:${room.id}:0`))!;
  await page.mouse.move(grip.x, grip.y);
  await page.mouse.down();
  for (let i = 1; i <= 6; i++) await page.mouse.move(grip.x + i * 8, grip.y + i * 8);
  await page.mouse.up();
  const manual = (await shapes(page)).find((s) => s.id === room.id)!;
  expect(manual.metadata?.manualShape).toBe(true);
  expect(manual.area!).not.toBe(closed.area);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/room-manual.png` });
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), room.id);
  await openSelectionMore(page);
  await page.getByTestId('room-follow-walls').click();
  const back = (await shapes(page)).find((s) => s.id === room.id)!;
  expect(back.metadata?.manualShape).toBeUndefined();
  expect(back.metadata?.boundToWalls).toBe(true);
  expect(Math.abs(back.area! - closed.area!)).toBeLessThan(0.05);
  expect((await shapes(page)).filter((s) => s.type === 'room' && !s.metadata?.detached).length).toBe(1);
});

test('ett klick på den streckade glapplinjen stänger glappet, som knappen', async ({ page }) => {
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
  for (let i = 0; i < 3 && (await naming.isVisible().catch(() => false)); i++) await naming.getByRole('button', { name: /Hoppa över|Behåll/ }).click();
  await expect.poll(() => naming.isVisible()).toBe(false);
  const room = (await shapes(page)).find((s) => s.type === 'room')!;
  await page.evaluate((c) => {
    const d = window.__rfEditorDebug!;
    const walls = d.getShapes().filter((s) => s.type === 'wall') as unknown as { id: string; coordinates: { x1: number; y1: number; x2: number; y2: number } }[];
    const left = walls.find((w) => Math.abs(w.coordinates.x1 - (c.x - 250)) < 0.5 && Math.abs(w.coordinates.x2 - (c.x - 250)) < 0.5)!;
    const lc = left.coordinates;
    d.execute('shapes.update', { label: 'test', changes: [{ id: left.id, updates: { coordinates: lc.y1 < lc.y2 ? { ...lc, y1: lc.y1 + 30 } : { ...lc, y2: lc.y2 + 30 } } }] });
  }, c);
  expect((await shapes(page)).find((s) => s.id === room.id)!.metadata?.gapBridged).toBe(true);
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), room.id);
  const mid = await page.evaluate((c) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + (c.x - 250) * v.zoom + v.panX, y: r.top + (c.y - 185) * v.zoom + v.panY };
  }, c);
  await page.mouse.click(mid.x, mid.y);
  await expect.poll(async () => (await shapes(page)).find((s) => s.id === room.id)!.metadata?.gapBridged).toBeUndefined();
});
