/**
 * planner-cad-basics-polish: what someone from AutoCAD or SketchUp reaches for
 * first. The middle button pans in any tool, + − zoom and 0 shows the whole
 * plan, ? lists the keys.
 */
import { test, expect, type Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const view = (page: Page) => page.evaluate(() => window.__rfEditorDebug!.getView());

test('mittknappen flyttar planen också med väggverktyget, och inget ritas', async ({ page }) => {
  await openDemoPlanner(page);
  await page.keyboard.press('w');
  const before = await view(page);
  const walls = await page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall').length);
  const box = (await page.getByTestId('editor-v2-canvas').boundingBox())!;
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down({ button: 'middle' });
  await page.mouse.move(x + 120, y + 60, { steps: 6 });
  await page.mouse.up({ button: 'middle' });
  const after = await view(page);
  expect(Math.round(after.panX - before.panX)).toBe(120);
  expect(Math.round(after.panY - before.panY)).toBe(60);
  expect(await page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall').length)).toBe(walls);
  expect(await page.evaluate(() => window.__rfEditorDebug!.getTool())).toBe('wall');
});

test('+ och − zoomar, 0 visar hela planen, ? visar kortkommandona', async ({ page }) => {
  await openDemoPlanner(page);
  const start = (await view(page)).zoom;
  await page.keyboard.press('+');
  const zin = (await view(page)).zoom;
  expect(zin).toBeGreaterThan(start);
  await page.keyboard.press('-');
  await page.keyboard.press('-');
  expect((await view(page)).zoom).toBeLessThan(zin);
  await page.keyboard.press('+');
  await page.keyboard.press('+');
  await page.keyboard.press('+');
  await page.keyboard.press('0');
  const fitted = (await view(page)).zoom;
  expect(fitted).toBeLessThan(zin * 1.25 * 1.25);
  await page.keyboard.press('?');
  const dialog = page.getByTestId('shortcuts-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Mittknappen + dra');
  await expect(dialog).toContainText('Visa hela planen');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  // Blind review 19 okt: findable without knowing the key, and the wheel row tells the truth.
  await page.getByTestId('view-settings-trigger').click();
  await page.getByTestId('view-settings-shortcuts').click();
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Flytta planen');
});

test('ett hack på mushjulet med Ctrl zoomar ett lagom steg, inte till max', async ({ page }) => {
  await openDemoPlanner(page);
  const box = (await page.getByTestId('editor-v2-canvas').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  const start = (await view(page)).zoom;
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -100);
  await page.keyboard.up('Control');
  await expect.poll(async () => (await view(page)).zoom).not.toBe(start);
  const ratio = (await view(page)).zoom / start;
  expect(ratio).toBeGreaterThan(1.1);
  expect(ratio).toBeLessThan(1.3);
});
