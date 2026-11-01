/**
 * Slå ihop rum (planner-merge-rooms-2026-10-20): two rooms side by side, selected together, become one with a
 * click; the button says whether a wall goes; one Ångra makes them two again.
 */
import { test, expect, type Page } from '@playwright/test';
import { openDemoPlanner, openSelectionMore, answerNaming } from './lib/demoPlanner';

const SHOTS = process.env.RF_SHOTS;

const center = (page: Page) =>
  page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
const rooms = (page: Page) =>
  page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'room' && !s.metadata?.detached).map((s) => ({ id: s.id, name: s.name ?? '', area: s.area ?? 0 })));

async function twoRooms(page: Page, wallKind?: 'boundary') {
  await openDemoPlanner(page, { blank: true });
  const c = await center(page);
  await page.evaluate(({ c, wallKind }) => {
    const d = window.__rfEditorDebug!;
    d.execute('wall.draw', {
      points: [{ x: c.x - 250, y: c.y - 150 }, { x: c.x + 250, y: c.y - 150 }, { x: c.x + 250, y: c.y + 150 }, { x: c.x - 250, y: c.y + 150 }, { x: c.x - 250, y: c.y - 150 }],
      thicknessMM: 120,
    });
    d.execute('wall.draw', { points: [{ x: c.x + 50, y: c.y - 150 }, { x: c.x + 50, y: c.y + 150 }], thicknessMM: 100, ...(wallKind ? { wallKind } : {}) });
  }, { c, wallKind });
  // Each new room asks for its name; under load the question comes late, so wait for it before going on.
  const naming = page.getByRole('dialog');
  await naming.waitFor({ timeout: 3000 }).catch(() => {});
  for (let i = 0; i < 4; i++) {
    if (!(await naming.isVisible())) break;
    await naming.getByRole('button', { name: /Hoppa över|Behåll|Spara/ }).first().click();
    await page.waitForTimeout(400);
  }
  await expect.poll(async () => (await rooms(page)).length).toBe(2);
  await answerNaming(page);
  const ids = (await rooms(page)).map((r) => r.id);
  await page.evaluate((ids) => window.__rfEditorDebug!.select(ids), ids);
}

test('två rum med en rumsgräns emellan blir ett med ett klick, och ångra gör dem två', async ({ page }) => {
  await twoRooms(page, 'boundary');
  const before = (await rooms(page)).reduce((s, r) => s + r.area, 0);
  const button = page.getByTestId('merge-rooms');
  await expect(button).toHaveText(/^Slå ihop rummen$/);
  await button.click();
  await expect.poll(async () => (await rooms(page)).length).toBe(1);
  // The floor is the whole: the boundary had no thickness, so nothing is gained or lost.
  expect(Math.abs((await rooms(page))[0].area - before)).toBeLessThan(0.1);
  await expect(page.getByText(/Ett rum nu: /)).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/merge-rooms.png` });
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(async () => (await rooms(page)).length).toBe(2);
});

test('med en riktig vägg emellan frågar knappen: ta bort väggen, och rummet växer med väggens yta', async ({ page }) => {
  await twoRooms(page);
  const before = (await rooms(page)).reduce((s, r) => s + r.area, 0);
  const button = page.getByTestId('merge-rooms');
  await button.click();
  // Behåll väggen comes first: a wall between two rooms is usually built (planner-merge-rooms beslut 21 okt).
  await expect(page.getByRole('menuitem').first()).toContainText('Behåll väggen');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/merge-rooms-wall.png` });
  await page.getByTestId('merge-rooms-remove').click();
  await expect.poll(async () => (await rooms(page)).length).toBe(1);
  expect((await rooms(page))[0].area).toBeGreaterThan(before);
  expect(await page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall').length)).toBe(4);
});

test('högerklick på två markerade rum har Slå ihop rummen, samma som knappen', async ({ page }) => {
  await twoRooms(page, 'boundary');
  const box = await page.getByTestId('editor-v2-canvas').boundingBox();
  await page.mouse.click(box!.x + box!.width / 2 - 40, box!.y + box!.height / 2, { button: 'right' });
  await page.getByTestId('context-merge-rooms').click();
  await expect.poll(async () => (await rooms(page)).length).toBe(1);
});

test('en vägg som görs till skiljevägg (duschvägg) delar inte rummet: två rum blir ett, väggen står kvar', async ({ page }) => {
  await twoRooms(page);
  const mid = await page.evaluate(() => {
    const walls = window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall');
    return walls[walls.length - 1].id;
  });
  // Where the blind review looked for it: the wall's type menu in the bar over a selected wall.
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), mid);
  // Selecting asks the second room's name; answered first, or its field takes the focus from ⋯.
  await page.waitForTimeout(600);
  await answerNaming(page);
  await openSelectionMore(page);
  await page.getByTestId('wall-preset').click();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/wall-type-menu.png` });
  await page.getByTestId('wall-type-partition').click();
  await expect.poll(async () => (await rooms(page)).length).toBe(1);
  expect(await page.evaluate((id) => window.__rfEditorDebug!.getShapes().some((s) => s.id === id), mid)).toBe(true);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/partition.png` });
});

test('Behåll väggen: rummen blir ett, väggen står kvar som skiljevägg, ett ångra gör dem två', async ({ page }) => {
  await twoRooms(page);
  const mid = await page.evaluate(() => {
    const walls = window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall');
    return walls[walls.length - 1].id;
  });
  await page.getByTestId('merge-rooms').click();
  await page.getByTestId('merge-rooms-keep').click();
  await expect.poll(async () => (await rooms(page)).length).toBe(1);
  const kind = await page.evaluate((id) => (window.__rfEditorDebug!.getShapes().find((s) => s.id === id) as { metadata?: { wallKind?: string } } | undefined)?.metadata?.wallKind, mid);
  expect(kind).toBe('partition');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/merge-rooms-keep.png` });
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(async () => (await rooms(page)).length).toBe(2);
});
