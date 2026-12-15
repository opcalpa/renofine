/**
 * Manusets steg 11 (Code varv 4, F410/F412): a room drawn, named, given a door,
 * a window and three cabinets, then Ångra ×10 and Gör om ×10. Ångra and Gör om
 * never open the naming card, Gör om never goes grey half-way, and the drawing
 * after the round trip is the drawing before it. A look at the wall view in
 * between unmounts the plan, which used to forget which rooms had been asked.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

type Snap = { id: string; type: string; name?: string; area?: number; metadata?: { unifiedObjectId?: string; openingType?: string } };

const snapshot = (page: Page) =>
  page.evaluate(() =>
    (window.__rfEditorDebug!.getShapes() as unknown as Snap[])
      .map((s) => ({ id: s.id, type: s.type, name: s.name ?? null }))
      .sort((a, b) => a.id.localeCompare(b.id))
  );

const canRedo = (page: Page) =>
  page.evaluate(() => (window.__rfEditorDebug as unknown as { getUi: () => { canRedo: boolean } }).getUi().canRedo);
const canUndo = (page: Page) =>
  page.evaluate(() => (window.__rfEditorDebug as unknown as { getUi: () => { canUndo: boolean } }).getUi().canUndo);

async function tap(page: Page, x: number, y: number) {
  await page.mouse.move(x - 5, y - 5);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(150);
}

/** World point → screen point on the canvas. */
const toScreen = (page: Page, wx: number, wy: number) =>
  page.evaluate(({ wx, wy }) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: r.left + wx * v.zoom + v.panX, y: r.top + wy * v.zoom + v.panY };
  }, { wx, wy });

const dropCabinet = (page: Page, wx: number, wy: number) =>
  page.evaluate(({ wx, wy }) => {
    const v = window.__rfEditorDebug!.getView();
    const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
    const rect = container.getBoundingClientRect();
    const dt = new DataTransfer();
    dt.setData('application/x-renofine-object', 'base_cabinet');
    const at = { clientX: rect.left + wx * v.zoom + v.panX, clientY: rect.top + wy * v.zoom + v.panY };
    for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
  }, { wx, wy });

test('Ångra ×10 and Gör om ×10 bring back the same drawing, and never ask for the room’s name', async ({ page }) => {
  // Twenty presses with a 650 ms wait each are 13 s of the budget alone; opening the demo takes 8 s on a busy machine.
  test.setTimeout(60_000);
  await openDemoPlanner(page, { blank: true });
  // The room, with the room tool, the way a hand draws it: 3 000 × 2 000.
  const a = await toScreen(page, 300, 200);
  const b = await toScreen(page, 600, 400);
  await page.getByTestId('tool-room').click();
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 6 });
  await page.mouse.up();
  const card = page.getByRole('dialog');
  await expect(card).toBeVisible({ timeout: 3000 });
  // Nothing anyone chose is filled in (F411).
  await expect(card.getByRole('textbox')).toHaveValue('');
  await card.getByRole('textbox').fill('Kök');
  await card.getByRole('textbox').press('Enter');
  await expect(card).toBeHidden();

  // A door on the top wall, a window on the right one.
  await page.getByTestId('tool-opening').click();
  await page.getByRole('button', { name: 'Dörr', exact: true }).click();
  const door = await toScreen(page, 450, 200);
  await tap(page, door.x, door.y);
  await page.getByTestId('tool-opening').click();
  await page.getByRole('button', { name: 'Fönster', exact: true }).click();
  const win = await toScreen(page, 600, 300);
  await tap(page, win.x, win.y);
  await page.keyboard.press('Escape');

  // Three cabinets along the bottom wall.
  for (const x of [340, 400, 460]) await dropCabinet(page, x, 380);

  const before = await snapshot(page);
  expect(before.filter((s) => s.type === 'room')).toHaveLength(1);
  expect(before.filter((s) => s.type === 'opening')).toHaveLength(2);
  expect(before.filter((s) => s.name === 'Underskåp')).toHaveLength(3);

  // A look at the wall view and back: the plan is unmounted and mounted again.
  const wall = before.find((s) => s.type === 'wall')!;
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), wall.id);
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-wall').click();
  await expect(page.getByTestId('editor-v2-canvas')).toBeHidden({ timeout: 5000 });
  // The wall view's own way back (its header lies over the planner's view switch).
  await page.locator('[data-elevation-objects]').getByRole('button', { name: 'Planritning', exact: true }).click();
  await expect(page.getByTestId('editor-v2-canvas')).toBeVisible({ timeout: 5000 });
  await page.waitForFunction(() => !!window.__rfEditorDebug);
  await page.keyboard.press('Escape');

  // Ten presses; the drawing has fewer steps than that (the name went with the room), so the last ones do nothing.
  let undone = 0;
  for (let i = 0; i < 10; i++) {
    if (await canUndo(page)) undone++;
    await page.keyboard.press('ControlOrMeta+z');
    await page.waitForTimeout(650); // longer than the card's stability window
    await expect(card).toBeHidden();
    expect(await canRedo(page)).toBe(true);
  }
  // Back past the drawing (and the test's own clearing of the demo): the room is gone.
  const drawnRoomId = before.find((s) => s.type === 'room')!.id;
  expect(await page.evaluate((id) => window.__rfEditorDebug!.getShapes().some((s) => s.id === id), drawnRoomId)).toBe(false);
  for (let i = 0; i < 10; i++) {
    if (i < undone) expect(await canRedo(page), `Gör om grå efter ${i} av ${undone} steg`).toBe(true);
    await page.keyboard.press('ControlOrMeta+Shift+z');
    await page.waitForTimeout(650);
    await expect(card).toBeHidden();
  }
  expect(await snapshot(page)).toEqual(before);
  const room = (await page.evaluate(() => window.__rfEditorDebug!.getShapes().find((s) => s.type === 'room'))) as Snap;
  expect(room.name).toBe('Kök');
});

test('a room whose name card is closed with X goes with one Ångra (F412)', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const a = await toScreen(page, 300, 200);
  const b = await toScreen(page, 600, 400);
  await page.getByTestId('tool-room').click();
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 6 });
  await page.mouse.up();
  const card = page.getByRole('dialog');
  await expect(card).toBeVisible({ timeout: 3000 });
  await card.getByRole('button', { name: /stäng|close/i }).click();
  await expect(card).toBeHidden();
  const rooms = () => page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'room').length);
  expect(await rooms()).toBe(1);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(rooms).toBe(0);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expect.poll(rooms).toBe(1);
  await page.waitForTimeout(800);
  await expect(card).toBeHidden();
});
