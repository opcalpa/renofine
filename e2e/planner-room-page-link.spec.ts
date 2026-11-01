/**
 * "Alla rumsdetaljer" out of the planner (avskalningen 31 okt, Carls beslut 2 i granskning.md § 7):
 * the room's details live in one place, its page in Rumsbeskrivning. The room's panel links there,
 * and no second dialog with a ceiling height of its own opens over the drawing.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test('Rummets sida i rummets panel öppnar rummet i Rumsbeskrivning', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openDemoPlanner(page);
  const room = await page.evaluate(() => {
    const r = (window.__rfEditorDebug!.getShapes() as unknown as { id: string; type: string; roomId?: string; name?: string }[]).find((s) => s.type === 'room' && s.roomId && s.name === 'Kök');
    return r && { id: r.id, name: r.name };
  });
  expect(room).toBeTruthy();
  await page.evaluate((id) => window.__rfEditorDebug!.getUi().setRoomPanelId(id), room!.id);
  const link = page.getByTestId('room-floor-room-page');
  await expect(link).toHaveText(/Rummets sida/);
  await expect(page.getByTestId('room-floor-all-details')).toHaveCount(0);
  if (process.env.RF_SHOTS) await page.screenshot({ path: `${process.env.RF_SHOTS}/room-page-link.png` });
  await link.click();
  await expect(page).toHaveURL(/subtab=rooms/);
  await expect(page.getByRole('dialog')).toContainText('Kök', { timeout: 15000 });
  if (process.env.RF_SHOTS) await page.screenshot({ path: `${process.env.RF_SHOTS}/room-page.png` });
});
