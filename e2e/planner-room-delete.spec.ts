/**
 * Cowork CW-F12: Delete on a room took the floor and left four walls standing
 * as an empty box. A deleted room now takes the walls that are only its own;
 * a wall a neighbouring room also lies against stays. One undo brings all back.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const count = (page: Page, type: string) =>
  page.evaluate((type) => window.__rfEditorDebug!.getShapes().filter((s) => s.type === type).length, type);

async function drawRooms(page: Page, loops: number[][][]) {
  for (const pts of loops) {
    await page.evaluate((pts) => window.__rfEditorDebug!.execute('wall.draw', { points: pts.map(([x, y]) => ({ x, y })), thicknessMM: 120 }), pts);
    const card = page.getByRole('dialog');
    await expect(card).toBeVisible();
    await card.getByRole('button', { name: /behåll/i }).click();
    await expect(card).toBeHidden();
  }
}

const roomIds = (page: Page) =>
  page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'room').map((s) => s.id));

test('Delete on a lone room takes its walls too, and Ångra brings everything back', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  await drawRooms(page, [[[200, 200], [500, 200], [500, 400], [200, 400], [200, 200]]]);
  expect(await count(page, 'wall')).toBe(4);
  const [room] = await roomIds(page);
  await page.evaluate((id) => window.__rfEditorDebug!.execute('shape.delete', { ids: [id] }), room);
  await expect.poll(() => count(page, 'wall')).toBe(0);
  expect(await count(page, 'room')).toBe(0);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => count(page, 'wall')).toBe(4);
  expect(await count(page, 'room')).toBe(1);
});

test('a wall the neighbouring room also lies against stays', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  await drawRooms(page, [[[200, 200], [500, 200], [500, 400], [200, 400], [200, 200]]]);
  // The second room shares the right-hand wall at x = 500.
  await page.evaluate(() => window.__rfEditorDebug!.execute('wall.draw', { points: [{ x: 500, y: 200 }, { x: 750, y: 200 }, { x: 750, y: 400 }, { x: 500, y: 400 }], thicknessMM: 120 }));
  const card = page.getByRole('dialog');
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: /behåll/i }).click();
  await expect.poll(async () => (await roomIds(page)).length).toBe(2);
  const left = await page.evaluate(() => {
    const rooms = window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'room') as unknown as { id: string; coordinates: { points: { x: number }[] } }[];
    return rooms.sort((a, b) => Math.min(...a.coordinates.points.map((p) => p.x)) - Math.min(...b.coordinates.points.map((p) => p.x)))[0].id;
  });
  const wallsBefore = await count(page, 'wall');
  await page.evaluate((id) => window.__rfEditorDebug!.execute('shape.delete', { ids: [id] }), left);
  // Three walls were the left room's own; the shared one at x = 500 stays with the right room.
  await expect.poll(() => count(page, 'wall')).toBe(wallsBefore - 3);
  const sharedStays = await page.evaluate(() =>
    window.__rfEditorDebug!.getShapes().some((s) => {
      const c = s.coordinates as { x1: number; x2: number };
      return s.type === 'wall' && Math.abs(c.x1 - 500) < 1 && Math.abs(c.x2 - 500) < 1;
    })
  );
  expect(sharedStays).toBe(true);
  expect(await count(page, 'room')).toBe(1);
});
