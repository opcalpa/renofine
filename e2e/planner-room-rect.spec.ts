import { test, expect, type Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

/**
 * The room tool (user test 14 Oct, F01/F02): a nearly square bathroom stays
 * the size it was drawn, Shift makes a square, and the measure can be typed
 * mid-drag — width, Tab, depth, Enter.
 */

/** Outer size (mm) of the walls drawn by the last rectangle. */
const lastRect = (page: Page) =>
  page.evaluate(() => {
    const walls = (window.__rfEditorDebug!.getShapes() as Array<{ type: string; thicknessMM?: number; coordinates: { x1: number; y1: number; x2: number; y2: number } }>)
      .filter((s) => s.type === 'wall')
      .slice(-4);
    const xs = walls.flatMap((w) => [w.coordinates.x1, w.coordinates.x2]);
    const ys = walls.flatMap((w) => [w.coordinates.y1, w.coordinates.y2]);
    const w = Math.round((Math.max(...xs) - Math.min(...xs)) * 10);
    const d = Math.round((Math.max(...ys) - Math.min(...ys)) * 10);
    // C-F03: the inside lies half a wall in from each centre line.
    const t = walls[0]?.thicknessMM ?? 0;
    return { walls: walls.length, w, d, insideW: w - t, insideD: d - t };
  });

test('a nearly square drag stays the size it was drawn, its inside on the grid', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const box = (await page.getByTestId('editor-v2-canvas').boundingBox())!;
  await page.keyboard.press('r');
  await page.mouse.move(box.x + 300, box.y + 150);
  await page.mouse.down();
  await page.mouse.move(box.x + 400, box.y + 270, { steps: 5 });
  await page.mouse.move(box.x + 510, box.y + 390, { steps: 5 });
  await page.mouse.up();
  const r = await lastRect(page);
  expect(r.walls).toBe(4);
  // Blind review 21 Oct: the grid rounds the INSIDE (2 400, never 2 350 with 150 mm walls).
  expect(r.insideW % 100).toBe(0);
  expect(r.insideD % 100).toBe(0);
  // Drawn 2 100 × 2 400 between centre lines: about that, and not made square.
  expect(Math.abs(r.w - 2100)).toBeLessThanOrEqual(100);
  expect(Math.abs(r.d - 2400)).toBeLessThanOrEqual(100);
  expect(r.insideW).not.toBe(r.insideD);
});

test('a click fixes the first corner: then type 2400, Tab, 3100, Enter', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const box = (await page.getByTestId('editor-v2-canvas').boundingBox())!;
  await page.keyboard.press('r');
  await page.mouse.click(box.x + 300, box.y + 150);
  await page.mouse.move(box.x + 420, box.y + 300, { steps: 5 });
  await page.keyboard.type('2400');
  await page.keyboard.press('Tab');
  await page.keyboard.type('3100');
  await page.keyboard.press('Enter');
  expect(await lastRect(page)).toMatchObject({ walls: 4, insideW: 2400, insideD: 3100 });
});

test('a click, then a second click, draws the room', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const box = (await page.getByTestId('editor-v2-canvas').boundingBox())!;
  await page.keyboard.press('r');
  await page.mouse.click(box.x + 300, box.y + 150);
  await page.mouse.move(box.x + 450, box.y + 330, { steps: 5 });
  await page.mouse.click(box.x + 450, box.y + 330);
  const r = await lastRect(page);
  expect(r.walls).toBe(4);
  expect(r.insideW % 100).toBe(0);
});

test('typed mid-drag: 2100, Tab, 2400, Enter gives a room 2100 × 2400 inside', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const box = (await page.getByTestId('editor-v2-canvas').boundingBox())!;
  await page.keyboard.press('r');
  await page.mouse.move(box.x + 300, box.y + 150);
  await page.mouse.down();
  await page.mouse.move(box.x + 450, box.y + 300, { steps: 5 });
  await page.keyboard.type('2100');
  await page.keyboard.press('Tab');
  await page.keyboard.type('2400');
  await page.keyboard.press('Enter');
  await page.mouse.up();
  // The typed measure is the room's inside (C-F03): what was measured with a folding rule.
  expect(await lastRect(page)).toMatchObject({ walls: 4, insideW: 2100, insideD: 2400 });
  // Enter did its job on the canvas, not on a menu behind it.
  await expect(page.getByRole('menu')).toHaveCount(0);
});

test('a comma between the measures works like Tab: 4000,3000 is 4 000 × 3 000, not 400 030 (3D-ronden 8 dec, b-06)', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const box = (await page.getByTestId('editor-v2-canvas').boundingBox())!;
  await page.keyboard.press('r');
  await page.mouse.move(box.x + 300, box.y + 150);
  await page.mouse.down();
  await page.mouse.move(box.x + 450, box.y + 300, { steps: 5 });
  await page.keyboard.type('4000,3000');
  await page.keyboard.press('Enter');
  await page.mouse.up();
  expect(await lastRect(page)).toMatchObject({ walls: 4, insideW: 4000, insideD: 3000 });
});
