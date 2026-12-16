/**
 * A copy draws, it never touches the project (Carl 16 dec, Gotlandsgatan). Option-drag of the whole home took the
 * original's walls along; a copy dragged across the original cut its rooms into "Rum 1" to "Rum 21" and asked again
 * and again whether to delete a room. Unit laws: tests/unit/sketchCopy.test.ts.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

type S = { id: string; type: string; area?: number; roomId?: string; coordinates: Record<string, unknown>; metadata?: Record<string, unknown> };
const shapes = (page: Page) => page.evaluate(() => window.__rfEditorDebug!.getShapes() as unknown as S[]);
// Openings carry derived world coordinates that a sync fills in; where they sit is their wall and positionOnWall.
const key = (list: S[]) =>
  JSON.stringify(list.filter((s) => s.type !== 'opening').map((s) => [s.id, s.coordinates, s.area ?? null]).sort());

/** Screen point at 30 % along the longest wall among `ids`. */
const onWall = (page: Page, ids: string[]) =>
  page.evaluate((ids) => {
    const d = window.__rfEditorDebug!;
    const v = (d as unknown as { getView: () => { zoom: number; panX: number; panY: number } }).getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    const len = (c: { x1: number; y1: number; x2: number; y2: number }) => Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
    const w = (d.getShapes() as unknown as { id: string; type: string; coordinates: { x1: number; y1: number; x2: number; y2: number } }[])
      .filter((s) => s.type === 'wall' && ids.includes(s.id))
      .sort((a, b) => len(b.coordinates) - len(a.coordinates))[0].coordinates;
    return { x: r.left + (w.x1 + (w.x2 - w.x1) * 0.3) * v.zoom + v.panX, y: r.top + (w.y1 + (w.y2 - w.y1) * 0.3) * v.zoom + v.panY };
  }, ids);

async function drag(page: Page, from: { x: number; y: number }, by: { x: number; y: number }, alt = false) {
  if (alt) await page.keyboard.down('Alt');
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) {
    await page.mouse.move(from.x + (by.x * i) / 12, from.y + (by.y * i) / 12);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
  await page.mouse.up();
  if (alt) await page.keyboard.up('Alt');
}

async function selectAll(page: Page) {
  await page.keyboard.press('Meta+a');
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug!.getSelection!().length)).toBeGreaterThan(20);
}

test('Option-drag of the whole home leaves the original where it was, and one Ångra takes the copy back', async ({ page }) => {
  await openDemoPlanner(page);
  const before = await shapes(page);
  const rooms = before.filter((s) => s.type === 'room').length;
  await selectAll(page);
  await drag(page, await onWall(page, before.map((s) => s.id)), { x: 140, y: -200 }, true);
  const after = await shapes(page);
  expect(key(after.filter((s) => before.some((b) => b.id === s.id && s.type !== 'freehand')))).toBe(key(before.filter((s) => s.type !== 'freehand')));
  expect(after.filter((s) => s.type === 'room')).toHaveLength(rooms * 2);
  const copies = after.filter((s) => s.type === 'room' && !before.some((b) => b.id === s.id));
  expect(copies.every((r) => !r.roomId && typeof r.metadata?.copiedFrom === 'string')).toBe(true);
  await page.keyboard.press('Meta+z');
  await expect.poll(async () => (await shapes(page)).length).toBe(before.length);
});

test('a copy dragged across the original stops beside it, and asks nothing on the way', async ({ page }) => {
  await openDemoPlanner(page);
  const before = await shapes(page);
  const rooms = before.filter((s) => s.type === 'room');
  await selectAll(page);
  await page.keyboard.press('Meta+d');
  await expect.poll(async () => (await shapes(page)).filter((s) => s.type === 'room').length).toBe(rooms.length * 2);
  const copyIds = (await shapes(page)).filter((s) => !before.some((b) => b.id === s.id)).map((s) => s.id);
  const from = await onWall(page, copyIds);
  const home = await page.evaluate(() => document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect().width);
  // Back over the middle of the original.
  await drag(page, from, { x: -Math.min(260, home / 4), y: 0 });
  await expect(page.getByText('Lagd bredvid de andra rummen')).toBeVisible();
  const after = await shapes(page);
  expect(after.filter((s) => s.type === 'room')).toHaveLength(rooms.length * 2);
  for (const r of rooms) expect(after.find((s) => s.id === r.id)?.area).toBe(r.area);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
