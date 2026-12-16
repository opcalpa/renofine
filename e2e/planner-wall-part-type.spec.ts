/**
 * The wall that is longer than it looks (beslut 1 nov § 2, blind review 1 nov: Lättvägg in the kitchen
 * changed the bathroom too). A wall along several rooms asks which stretch when its type is picked, and
 * a typed thickness lands on the whole wall with "Bara mot Kök" in the toast. Either way the kitchen's
 * piece becomes its own wall and the rest keeps its thickness.
 */
import { test, expect, type Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

type W = { id: string; type: string; thicknessMM?: number };
const walls = (page: Page) => page.evaluate(() => (window.__rfEditorDebug!.getShapes() as unknown as W[]).filter((s) => s.type === 'wall').map((w) => ({ id: w.id, t: w.thicknessMM ?? 150 })));

/** The long wall along the living room, the hall and the kitchen. */
async function selectLongWall(page: Page) {
  const ids = (await walls(page)).map((w) => w.id);
  for (const id of ids) {
    await page.evaluate((id) => window.__rfEditorDebug!.select!([id]), id);
    const r = page.getByTestId('selection-wall-rooms');
    // "· 3 rum" in the row, the names on hover (Carl 16 dec).
    const names = (await r.count()) ? ((await r.getAttribute('title')) ?? '') : '';
    if (/Kök/.test(names) && /Hall/.test(names) && /Vardagsrum/.test(names)) return id;
  }
  throw new Error('no wall along Vardagsrum, Hall and Kök');
}

test('Väggtyp på en vägg mot tre rum frågar vilken bit: bara köket blir lättvägg', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openDemoPlanner(page);
  const id = await selectLongWall(page);
  const before = await walls(page);
  const thick = before.find((w) => w.id === id)!.t;
  await page.getByTestId('wall-preset').click();
  await page.getByRole('menuitem', { name: /Lättvägg/ }).click();
  const parts = page.getByTestId('wall-type-parts');
  await expect(parts).toContainText('Bara biten mot Kök (väggen delas)');
  await parts.getByText('Bara biten mot Kök (väggen delas)').click();
  await expect.poll(async () => (await walls(page)).length).toBeGreaterThan(before.length);
  const after = await walls(page);
  expect(after.filter((w) => w.t === 70)).toHaveLength(1);
  expect(after.find((w) => w.id === id)?.t).toBe(thick);
  // One undo step takes back the cut and the type.
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(async () => (await walls(page)).length).toBe(before.length);
});

test('en skriven tjocklek gäller hela väggen, och toasten snävar in den till köket', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openDemoPlanner(page);
  const id = await selectLongWall(page);
  const before = await walls(page);
  const thick = before.find((w) => w.id === id)!.t;
  const field = page.getByTestId('wall-thickness');
  await field.fill('70');
  await field.press('Enter');
  const toast = page.locator('[data-sonner-toast]').filter({ hasText: 'Hela väggen är 70 mm nu' });
  await expect(toast).toContainText('Kök');
  await toast.getByRole('button', { name: 'Bara mot Kök' }).click();
  await expect.poll(async () => (await walls(page)).length).toBeGreaterThan(before.length);
  const after = await walls(page);
  expect(after.filter((w) => w.t === 70)).toHaveLength(1);
  expect(after.find((w) => w.id === id)?.t).toBe(thick);
});
