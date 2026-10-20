import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

type Shape = { id: string; type: string; area?: number; thicknessMM?: number; heightMM?: number; parentWallId?: string; coordinates?: unknown; name?: string; roomId?: string; metadata?: Record<string, unknown> };
const shapes = (page: Page) => page.evaluate(() => (window.__rfEditorDebug!.getShapes() as unknown) as Shape[]);
const log = (label: string, v: unknown) => console.log(`AUDIT ${label} ${JSON.stringify(v)}`);

async function tap(page: Page, x: number, y: number) {
  await page.mouse.move(x - 5, y - 5);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(120);
}

test('claim 1: closed wall chain → auto room with net area; length change, move, delete, undo keep the model consistent', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const scale = await page.evaluate(() => (window.__rfEditorDebug as unknown as { getScale: () => { pixelsPerMm: number } }).getScale());
  log('scale', scale);
  const c = (await page.getByTestId('editor-v2-canvas').boundingBox())!;
  const X = c.x + 200, Y = c.y + 120;
  const W = 400, H = 300; // px at zoom 1 → W/pixelsPerMm mm

  // Draw with the mouse the way a user does: W, four corners, close on the first.
  await page.keyboard.press('w');
  await tap(page, X, Y);
  await tap(page, X + W, Y);
  await tap(page, X + W, Y + H);
  await tap(page, X, Y + H);
  await tap(page, X, Y);
  await page.waitForTimeout(600);
  let s = await shapes(page);
  log('after-draw', s.map((x) => ({ id: x.id, type: x.type, area: x.area, t: x.thicknessMM, h: x.heightMM, name: x.name, coords: x.coordinates })));
  const walls = s.filter((x) => x.type === 'wall');
  const rooms = s.filter((x) => x.type === 'room');
  expect(walls.length).toBe(4);
  const t = walls[0].thicknessMM ?? NaN;
  const wMm = W / scale.pixelsPerMm, hMm = H / scale.pixelsPerMm;
  const expectedNet = ((wMm - t) * (hMm - t)) / 1e6;
  const expectedGross = (wMm * hMm) / 1e6;
  log('expected', { wMm, hMm, t, expectedNet, expectedGross, roomsFound: rooms.length, roomArea: rooms[0]?.area });
  await page.screenshot({ path: 'results/01-after-draw.png' });
  if (rooms.length !== 1) return;

  // Change the top wall length to 5000 mm, anchor start: do connected walls follow, does area update?
  const top = walls.find((w) => { const cc = w.coordinates as { x1: number; y1: number; x2: number; y2: number }; return Math.abs(cc.y1 - cc.y2) < 1 && Math.min(cc.y1, cc.y2) < (Y - c.y) + 10; })!;
  await page.evaluate((id) => window.__rfEditorDebug!.execute('wall.setLength', { id, lengthMM: 5000, anchor: 'start' }), top.id);
  await page.waitForTimeout(400);
  s = await shapes(page);
  log('after-setLength', { walls: s.filter((x) => x.type === 'wall').map((w) => ({ id: w.id, coords: w.coordinates })), rooms: s.filter((x) => x.type === 'room').map((r) => ({ id: r.id, area: r.area, coords: r.coordinates })) });
  await page.screenshot({ path: 'results/01-after-setlength.png' });

  // Undo → area back; redo → forward again.
  await page.keyboard.press('Meta+z');
  await page.waitForTimeout(300);
  s = await shapes(page);
  log('after-undo', s.filter((x) => x.type === 'room').map((r) => ({ id: r.id, area: r.area })));
  await page.keyboard.press('Meta+Shift+z');
  await page.waitForTimeout(300);
  s = await shapes(page);
  log('after-redo', s.filter((x) => x.type === 'room').map((r) => ({ id: r.id, area: r.area })));

  // Move the right wall 50 px (= 500 mm) outward: connected walls should stretch, room area follow.
  const right = s.filter((x) => x.type === 'wall').find((w) => { const cc = w.coordinates as { x1: number; x2: number }; return Math.abs(cc.x1 - cc.x2) < 1 && Math.max(cc.x1, cc.x2) > (X - c.x) + W - 5; })!;
  await page.evaluate((id) => window.__rfEditorDebug!.execute('shape.move', { ids: [id], dx: 50, dy: 0 }), right.id);
  await page.waitForTimeout(400);
  s = await shapes(page);
  log('after-move', { walls: s.filter((x) => x.type === 'wall').map((w) => ({ id: w.id, coords: w.coordinates })), rooms: s.filter((x) => x.type === 'room').map((r) => ({ id: r.id, area: r.area })) });

  // Add a door on the top wall, then delete the wall: what happens to the door and the room? Then undo.
  const door = await page.evaluate((id) => window.__rfEditorDebug!.execute('opening.add', { wallId: id, t: 0.5, kind: 'door', widthMM: 900 }), top.id);
  await page.waitForTimeout(300);
  s = await shapes(page);
  log('after-door', { door, openings: s.filter((x) => x.type === 'opening').map((o) => ({ id: o.id, parent: o.parentWallId })) });
  const idsBefore = s.map((x) => x.id).sort();
  await page.evaluate((id) => window.__rfEditorDebug!.execute('shape.delete', { ids: [id], confirmed: true }), top.id);
  await page.waitForTimeout(400);
  s = await shapes(page);
  log('after-delete-wall', s.map((x) => ({ id: x.id, type: x.type, area: x.area, parent: x.parentWallId, meta: x.metadata })));
  await page.screenshot({ path: 'results/01-after-delete.png' });
  await page.keyboard.press('Meta+z');
  await page.waitForTimeout(400);
  s = await shapes(page);
  log('after-undo-delete', { sameIds: JSON.stringify(s.map((x) => x.id).sort()) === JSON.stringify(idsBefore), shapes: s.map((x) => ({ id: x.id, type: x.type, area: x.area, parent: x.parentWallId })) });
  await page.screenshot({ path: 'results/01-after-undo-delete.png' });
});
