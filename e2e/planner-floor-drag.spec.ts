/**
 * A finished plan is almost all floor. A drag that starts on a room's floor
 * draws a marquee and never moves the room; a click still selects it, and the
 * room's name is the grip that moves it (Carl 2026-10-12).
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const roomOf = (page: Page) =>
  page.evaluate(() => {
    const r = window.__rfEditorDebug!.getShapes().find((s) => s.type === 'room') as { id: string; coordinates: { points: { x: number; y: number }[] } } | undefined;
    return r ? { id: r.id, x: r.coordinates.points[0].x, y: r.coordinates.points[0].y } : null;
  });
const selection = (page: Page) => page.evaluate(() => window.__rfEditorDebug!.getSelection());
const marquee = (page: Page) => page.evaluate(() => !!window.__rfEditorDebug!.getUi().marquee);

test('ett drag på golvet ritar en markeringsruta, namnet flyttar rummet', async ({ page }) => {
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
  await expect.poll(() => roomOf(page)).not.toBeNull();
  const naming = page.getByRole('dialog');
  await expect(naming).toBeVisible();
  await naming.getByPlaceholder(/Vardagsrum/).fill('Kök');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();

  const toPage = (wx: number, wy: number) =>
    page.evaluate(({ wx, wy }) => {
      const v = window.__rfEditorDebug!.getView();
      const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
      return { x: r.left + wx * v.zoom + v.panX, y: r.top + wy * v.zoom + v.panY };
    }, { wx, wy });
  const before = (await roomOf(page))!;

  // 1. A drag across the floor: a marquee, the room stays put.
  const a = await toPage(c.x - 150, c.y + 60);
  const b = await toPage(c.x + 100, c.y + 150);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 });
  expect(await marquee(page)).toBe(true);
  await page.mouse.move(b.x, b.y, { steps: 4 });
  await page.mouse.up();
  expect(await roomOf(page)).toEqual(before);
  // The box held nothing whole: the room is not taken along.
  expect(await selection(page)).not.toContain(before.id);

  // A click on the floor (no drag) still selects the room.
  await page.mouse.click(a.x, a.y);
  await expect.poll(() => selection(page)).toEqual([before.id]);

  // 2. The name is the grip: dragging it moves the room, one undo step.
  const label = await toPage(c.x, c.y);
  await page.mouse.move(label.x, label.y + 6);
  await page.mouse.down();
  await page.mouse.move(label.x + 40, label.y + 6, { steps: 4 });
  await page.mouse.move(label.x + 80, label.y + 6, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => (await roomOf(page))!.x).toBeGreaterThan(before.x);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(async () => (await roomOf(page))!.x).toBe(before.x);
});
