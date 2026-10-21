/**
 * C-F19 + CW-F19: Mängder counts the worktop and the splashback, and it is
 * reached from the room's own bar and its right-click menu, not only by
 * double-clicking the floor.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

type Shape = { id: string; type: string; wallRelative?: unknown };
const U = 0.1;
const W = 3200;
const D = 2400;
const O = 100;
const h = 60;

const shapes = (page: Page) => page.evaluate(() => window.__rfEditorDebug!.getShapes() as unknown as Shape[]);

async function kitchenWithRow(page: Page) {
  await openDemoPlanner(page, { blank: true });
  await page.evaluate(
    (pts) => window.__rfEditorDebug!.execute('wall.draw', { points: pts, thicknessMM: 120 }),
    [[-h, -h], [W + h, -h], [W + h, D + h], [-h, D + h], [-h, -h]].map(([x, y]) => ({ x: O + x * U, y: O + y * U }))
  );
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Kök');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden({ timeout: 15000 });
  for (const xMM of [300, 900, 1500]) {
    await page.evaluate(({ x, y }) => window.__rfEditorDebug!.placeObject!('base_cabinet', { x, y }), { x: O + xMM * U, y: O + 250 * U });
  }
  await expect.poll(async () => (await shapes(page)).filter((s) => s.wallRelative).length).toBe(3);
  await page.keyboard.press('Escape');
}

async function roomScreenPoint(page: Page) {
  return page.evaluate(
    ({ x, y }) => {
      const v = window.__rfEditorDebug!.getView();
      const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
      return { x: r.left + x * v.zoom + v.panX, y: r.top + y * v.zoom + v.panY };
    },
    { x: O + (W / 2) * U, y: O + (D * 0.7) * U }
  );
}

test('Mängder från rummets verktygsrad visar bänkskivan i meter och bitar', async ({ page }) => {
  test.setTimeout(90000);
  await kitchenWithRow(page);
  const at = await roomScreenPoint(page);
  await page.mouse.click(at.x, at.y);
  await page.getByTestId('room-takeoff-open').click();
  const lines = page.getByTestId('room-takeoff-lines');
  await expect(lines).toBeVisible();
  await expect(lines).toContainText('Bänkskiva');
  await expect(lines).toContainText(/1 bit/);
  await expect(lines).toContainText('Stänkskiva');
  await expect(lines).toContainText('Sockel under skåpen');
  await expect(lines).toBeInViewport();
  await page.waitForTimeout(500);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/A-3-mangder.png` });
});

test('Mängder från högerklick på rummet', async ({ page }) => {
  test.setTimeout(90000);
  await kitchenWithRow(page);
  const at = await roomScreenPoint(page);
  await page.mouse.click(at.x, at.y);
  await page.mouse.click(at.x, at.y, { button: 'right' });
  await page.getByTestId('context-room-takeoff').click();
  await expect(page.getByTestId('room-takeoff-lines')).toContainText('Bänkskiva');
});
