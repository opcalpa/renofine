import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

/**
 * Stabilitetssprinten pass 1, löfte 1: ett klick gör exakt en sak, direkt.
 *
 * The naming dialog used to open 1.2 s after a room was drawn, modal, over
 * whatever the user had moved on to — so the next click hit its backdrop and
 * "the toolbar ignored the first click" (Cowork F10, Code C-F05). It is now
 * non-modal and asked once per room: a click outside keeps "Rum N" and still
 * reaches its target.
 */

const isActive = (page: Page, id: string) =>
  page.getByTestId(id).evaluate((el) => el.className.includes('bg-primary text-primary-foreground'));

/** One press-and-release, the way a hand does it, then the verdict. */
async function clickOnce(page: Page, id: string) {
  const b = (await page.getByTestId(id).boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(250);
  return isActive(page, id);
}

async function tap(page: Page, x: number, y: number) {
  await page.mouse.move(x - 5, y - 5);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(120);
}

const shapeCount = (page: Page) => page.evaluate(() => window.__rfEditorDebug!.getShapes().length);

test('the first click on a tool always lands, also while the naming card is up', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = (await page.getByTestId('editor-v2-canvas').boundingBox())!;
  const X = c.x + 300;
  const Y = c.y + 150;

  // A wall chain finished with Enter.
  expect(await clickOnce(page, 'tool-wall')).toBe(true);
  await tap(page, X, Y);
  await tap(page, X + 300, Y);
  await page.keyboard.press('Enter');
  expect(await clickOnce(page, 'tool-select')).toBe(true);

  // A rectangle room: the card asks, without a backdrop, beside the drawing.
  expect(await clickOnce(page, 'tool-room')).toBe(true);
  await page.mouse.move(X + 500, Y + 50);
  await page.mouse.down();
  await page.mouse.move(X + 700, Y + 250, { steps: 5 });
  await page.mouse.up();
  const card = page.getByRole('dialog');
  await expect(card).toBeVisible({ timeout: 2000 });
  await expect(page.locator('.fixed.inset-0.bg-black\\/40')).toHaveCount(0);

  // A click outside goes through: the tool switches, the room keeps its name.
  const before = await shapeCount(page);
  expect(await clickOnce(page, 'tool-select')).toBe(true);
  await expect(card).toBeHidden();
  expect(await shapeCount(page)).toBe(before);

  // Undo the room and redo it: the card is not asked again (Cowork F210).
  await page.keyboard.press('Meta+z');
  await page.keyboard.press('Meta+Shift+z');
  await page.waitForTimeout(900);
  await expect(card).toBeHidden();

  // A door placed: the tool lets go, the door is selected, a second click places nothing (CW-F21).
  await page.getByTestId('tool-opening').click();
  await page.getByRole('button', { name: 'Dörr', exact: true }).click();
  const beforeDoor = await shapeCount(page);
  await tap(page, X + 150, Y);
  await expect.poll(() => shapeCount(page)).toBe(beforeDoor + 1);
  expect(await isActive(page, 'tool-select')).toBe(true);
  await tap(page, X + 250, Y);
  expect(await shapeCount(page)).toBe(beforeDoor + 1);
  expect(await clickOnce(page, 'tool-wall')).toBe(true);
});

test('Escape ends a wall chain and keeps the segments already drawn (C-F28)', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = (await page.getByTestId('editor-v2-canvas').boundingBox())!;
  expect(await clickOnce(page, 'tool-wall')).toBe(true);
  await tap(page, c.x + 300, c.y + 200);
  await tap(page, c.x + 600, c.y + 200);
  await page.mouse.move(c.x + 600, c.y + 400);
  await page.keyboard.press('Escape');
  await expect.poll(() => shapeCount(page)).toBe(1);
  // The same Escape leaves the tool (F505, beslut 27 okt): one Escape is enough.
  await expect.poll(() => isActive(page, 'tool-select')).toBe(true);
});

test('Escape after a lone first point draws nothing and goes back to select (F505)', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = (await page.getByTestId('editor-v2-canvas').boundingBox())!;
  expect(await clickOnce(page, 'tool-wall')).toBe(true);
  await tap(page, c.x + 300, c.y + 200);
  await page.mouse.move(c.x + 500, c.y + 200);
  await page.keyboard.press('Escape');
  await expect.poll(() => isActive(page, 'tool-select')).toBe(true);
  expect(await shapeCount(page)).toBe(0);
});

test('a typed length is cleared by the first Escape, the chain stays (F505)', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = (await page.getByTestId('editor-v2-canvas').boundingBox())!;
  expect(await clickOnce(page, 'tool-wall')).toBe(true);
  await tap(page, c.x + 300, c.y + 200);
  await page.mouse.move(c.x + 500, c.y + 200);
  await page.keyboard.type('2400');
  await page.keyboard.press('Escape');
  expect(await isActive(page, 'tool-wall')).toBe(true);
  await page.keyboard.press('Escape');
  await expect.poll(() => isActive(page, 'tool-select')).toBe(true);
});

test('Escape after a drawn room keeps the room, closes the card and leaves the tool (Cowork F806)', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = (await page.getByTestId('editor-v2-canvas').boundingBox())!;
  expect(await clickOnce(page, 'tool-room')).toBe(true);
  await page.mouse.move(c.x + 300, c.y + 150);
  await page.mouse.down();
  await page.mouse.move(c.x + 500, c.y + 350, { steps: 5 });
  await page.mouse.up();
  const card = page.getByRole('dialog');
  await expect(card).toBeVisible({ timeout: 2000 });
  const rooms = await page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'room').length);
  await page.keyboard.press('Escape');
  await expect(card).toBeHidden();
  await expect.poll(() => isActive(page, 'tool-select')).toBe(true);
  expect(await page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'room').length)).toBe(rooms);
});

test('Tab and Enter mid-drawing stay in the drawing, never open the page menu (C-F02)', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = (await page.getByTestId('editor-v2-canvas').boundingBox())!;
  expect(await clickOnce(page, 'tool-wall')).toBe(true);
  await tap(page, c.x + 300, c.y + 200);
  await page.mouse.move(c.x + 500, c.y + 200);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('menu')).toHaveCount(0);
  const focused = await page.evaluate(() => document.activeElement?.tagName);
  expect(['BODY', 'DIV', 'CANVAS']).toContain(focused);
  await tap(page, c.x + 600, c.y + 200);
  await page.keyboard.press('Enter');
  await expect.poll(() => shapeCount(page)).toBe(1);
  await expect(page.getByRole('menu')).toHaveCount(0);
});
