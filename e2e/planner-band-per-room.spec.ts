/**
 * Ett band per rum på en väggsida (Carl 27 okt, CLAUDE.md "Väggmodellen"; Cowork varv 6 F607):
 * balken i ett T är EN vägg, och sidan mot de två rummen får en grupp per rum i Väggdetaljer.
 * Kakel till 2 050 i badrummet stannar i badrummet; WC:t behåller väggsidans färg. Väggvyn visar
 * en vägg som står mot sidan inne i rummet (duschens korta vägg) som ett snitt.
 */
import { test, expect, type Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const SHOTS = process.env.RF_SHOTS;

async function nameRoom(page: Page, name: string) {
  const naming = page.getByRole('dialog');
  await expect(naming).toBeVisible();
  await naming.getByPlaceholder(/Vardagsrum/).fill(name);
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();
}

const konvaCount = (page: Page, name: string) =>
  page.evaluate((name) => {
    const stages = (window as unknown as { Konva: { stages: { find: (sel: string) => unknown[] }[] } }).Konva.stages;
    return stages.reduce((n, st) => n + st.find(`.${name}`).length, 0);
  }, name);

test('balken i ett T: en grupp per rum, kakel bara i badrummet, väggen som står mot den syns i väggvyn', async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  const bar = await page.evaluate((c) => {
    const ws = window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - 200, y: c.y - 120 }, { x: c.x + 200, y: c.y - 120 }, { x: c.x + 200, y: c.y + 120 }, { x: c.x - 200, y: c.y + 120 }, { x: c.x - 200, y: c.y - 120 }],
      thicknessMM: 120,
    }) as { id: string }[];
    return ws[0].id;
  }, c);
  await nameRoom(page, 'Badrum');
  await page.evaluate((c) => window.__rfEditorDebug!.execute('wall.draw', { points: [{ x: c.x + 60, y: c.y - 120 }, { x: c.x + 60, y: c.y + 120 }], thicknessMM: 100 }), c);
  await nameRoom(page, 'WC');

  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), bar);
  await page.getByTestId('open-wall-details').click();
  const panel = page.getByTestId('wall-details-panel');
  const bath = panel.locator('[data-testid^="wall-side-"]').filter({ hasText: 'Mot Badrum' });
  const wc = panel.locator('[data-testid^="wall-side-"]').filter({ hasText: 'Mot WC' });
  await expect(bath).toHaveCount(1);
  await expect(wc).toHaveCount(1);

  await bath.getByText('Nedre del').click();
  await bath.locator('select[data-testid$="-band"]').selectOption('tile');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/band-per-room-details.png` });

  const finish = await page.evaluate((id) => {
    const w = window.__rfEditorDebug!.getShapes().find((s) => s.id === id) as { sides?: Record<string, { lower?: { heightMM: number } | null; byRoom?: Record<string, { lower?: { heightMM: number } | null }> } | undefined> };
    const rooms = window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'room') as { id: string; name?: string }[];
    const side = Object.values(w.sides ?? {}).find(Boolean)!;
    return {
      faceBand: side.lower ?? null,
      parts: Object.entries(side.byRoom ?? {}).map(([rid, f]) => ({ room: rooms.find((r) => r.id === rid)?.name, band: f.lower?.heightMM ?? null })),
    };
  }, bar);
  expect(finish.faceBand).toBeNull();
  expect(finish.parts).toEqual([{ room: 'Badrum', band: 2050 }]);
  await expect(wc.getByText('målat hela vägen')).toBeVisible();
  // Visa väggvy opens towards the room just tiled, not the one beside it (blind review 27 okt).
  await panel.getByRole('button', { name: 'Visa väggvy' }).click();
  await expect(page.getByText(/Vägg \d av \d/)).toBeVisible();
  await expect(page.getByText('Badrum', { exact: true }).first()).toBeVisible();
  await page.getByRole('main').getByRole('button', { name: 'Planritning', exact: true }).click();
  await page.waitForFunction(() => !!window.__rfEditorDebug);

  // The wall view from the bath: the shower's short wall standing against the bar inside the bath, cut.
  await expect(page.getByTestId('wall-details-panel')).toBeHidden();
  await page.evaluate((c) => window.__rfEditorDebug!.execute('wall.draw', { points: [{ x: c.x - 100, y: c.y - 120 }, { x: c.x - 100, y: c.y - 30 }], thicknessMM: 80 }), c);
  await page.evaluate((id) => {
    const room = (window.__rfEditorDebug!.getShapes() as { id: string; type: string; name?: string }[]).find((s) => s.type === 'room' && s.name === 'Badrum')!;
    (window.__rfEditorDebug!.getUi() as { setElevationRequest: (r: { roomShapeId: string; wallId: string }) => void }).setElevationRequest({ roomShapeId: room.id, wallId: id });
  }, bar);
  await expect.poll(() => konvaCount(page, 'elevation-wall-joint')).toBeGreaterThan(0);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/band-per-room-elevation.png` });
});
