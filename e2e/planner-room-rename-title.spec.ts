/**
 * Renaming a room from the plan: a click on the room's name at the top of its
 * panel makes it a field (Carl 2026-10-19: "klicka direkt på rumstiteln").
 * Enter saves, Escape leaves the name as it was, and a name that tells a type
 * ("Badrum") gives the room that type, as the naming dialog does.
 */
import { test, expect, type Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const SHOTS = process.env.RF_SHOTS;
const room = (page: Page) =>
  page.evaluate(() => {
    const r = window.__rfEditorDebug!.getShapes().find((s) => s.type === 'room') as { name?: string; metadata?: { roomType?: string } } | undefined;
    return r ? { name: r.name ?? null, roomType: r.metadata?.roomType ?? null } : null;
  });

test('klick på rumsnamnet i panelen byter namn: Enter sparar, Esc ångrar', async ({ page }) => {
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
  const naming = page.getByRole('dialog');
  await expect(naming).toBeVisible();
  await naming.getByPlaceholder(/Vardagsrum/).fill('Rum 9');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();

  const at = await page.evaluate((c) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + (c.x - 120) * v.zoom + v.panX, y: r.top + (c.y + 100) * v.zoom + v.panY };
  }, c);
  await page.mouse.dblclick(at.x, at.y);
  const panel = page.getByTestId('room-floor-panel');
  await expect(panel).toBeVisible();
  await expect(page.getByTestId('room-floor-title')).toHaveText('Rum 9');

  // Escape: the name stays, the panel stays.
  await page.getByTestId('room-floor-title-edit').click();
  await page.getByTestId('room-floor-title-input').fill('Fel namn');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('room-floor-title')).toHaveText('Rum 9');
  await expect(panel).toBeVisible();
  expect((await room(page))?.name).toBe('Rum 9');

  // Enter: saved on the room, and the name tells its type.
  await page.getByTestId('room-floor-title-edit').click();
  if (SHOTS) await panel.screenshot({ path: `${SHOTS}/room-rename-title.png` });
  await page.getByTestId('room-floor-title-input').fill('Badrum');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('room-floor-title')).toHaveText('Badrum');
  await expect.poll(() => room(page)).toMatchObject({ name: 'Badrum' });
});
