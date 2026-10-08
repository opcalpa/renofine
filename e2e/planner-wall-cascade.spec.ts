import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

/**
 * What hangs on a wall goes with it, and the object panel opens on the
 * shelf the person is most likely to want.
 *
 * Runs against the guest demo, which never persists (demo-planner-save.spec.ts).
 */

const SCREENSHOT_DIR = process.env.PLANNER_SCREENSHOT_DIR;

test.describe('Planner: wall cascade + role-ordered library', () => {
  test('deleting a wall removes its door in the same undo step', async ({ page }) => {
    await openDemoPlanner(page, { blank: true });
    const canvas = page.getByTestId('editor-v2-canvas');
    const box = (await canvas.boundingBox())!;

    await page.keyboard.press('w');
    await page.mouse.move(box.x + 300, box.y + 350);
    await page.mouse.down();
    await page.mouse.up();
    await page.mouse.move(box.x + 800, box.y + 350);
    await page.mouse.down();
    await page.mouse.up();
    await page.keyboard.press('Enter');

    await page.keyboard.press('d');
    await page.mouse.move(box.x + 550, box.y + 352);
    await page.waitForTimeout(100);
    await page.mouse.down();
    await page.mouse.up();
    await page.keyboard.press('Escape');

    const counts = () =>
      page.evaluate(() => {
        const shapes = window.__rfEditorDebug!.getShapes();
        return {
          walls: shapes.filter((s) => s.type === 'wall').length,
          openings: shapes.filter((s) => s.type === 'opening').length,
        };
      });
    expect(await counts()).toEqual({ walls: 1, openings: 1 });

    await page.evaluate(() => {
      const dbg = window.__rfEditorDebug!;
      const wall = dbg.getShapes().find((s) => s.type === 'wall')!;
      dbg.execute('shape.delete', { ids: [wall.id], confirmed: true });
    });
    expect(await counts()).toEqual({ walls: 0, openings: 0 });

    await page.keyboard.press('ControlOrMeta+z');
    expect(await counts()).toEqual({ walls: 1, openings: 1 });
  });

  test('a guest (homeowner) sees furniture first, with the search focused', async ({ page }) => {
    await openDemoPlanner(page);
    await page.getByTestId('tool-objects').click();

    const search = page.getByPlaceholder(/Sök objekt|Search objects/);
    await expect(search).toBeFocused();

    const headers = page.locator('button:has(> span.ml-auto)');
    await expect(headers.first()).toBeVisible();
    const order = await headers.allTextContents();
    expect(order[0]).toMatch(/Möbler|Furniture/);
    expect(order[1]).toMatch(/Kök|Kitchen/);

    if (SCREENSHOT_DIR) {
      await page.waitForTimeout(600); // let the popover finish fading in
      await page.screenshot({ path: `${SCREENSHOT_DIR}/02-objektpanel-hemagare-demo.png` });
    }
  });
});
