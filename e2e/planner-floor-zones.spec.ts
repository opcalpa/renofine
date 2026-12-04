/**
 * Golvzoner: a part of a room's floor that differs — klinker in the kitchen
 * end of a parquet living room. Drawn from Golvdetaljer as a rectangle (drag)
 * or a polygon (click corners, double-click), edited in the same panel, listed
 * in the legend under the room's name, and one undo step each.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner, openLegend } from './lib/demoPlanner';

type Zone = { id: string; points: { x: number; y: number }[]; label?: string | null; material?: string | null; state?: string | null; heating?: boolean };
const zonesOf = (page: Page) =>
  page.evaluate(() => {
    const r = window.__rfEditorDebug!.getShapes().find((s) => s.type === 'room') as { floorZones?: Zone[] } | undefined;
    return (r?.floorZones ?? []).map((z) => ({ n: z.points.length, label: z.label ?? null, material: z.material ?? null, state: z.state ?? null, heating: !!z.heating }));
  });

test('golvzon: rita rektangel och polygon i ett rum, klinker + golvvärme, legend, ångra och ta bort', async ({ page }) => {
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
  await naming.getByPlaceholder(/Vardagsrum/).fill('Vardagsrum');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();

  // World → page coordinates.
  const toPage = async (wx: number, wy: number) =>
    page.evaluate(
      ({ wx, wy }) => {
        const v = window.__rfEditorDebug!.getView();
        const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
        return { x: r.left + wx * v.zoom + v.panX, y: r.top + wy * v.zoom + v.panY };
      },
      { wx, wy }
    );

  const roomSpot = await toPage(c.x - 150, c.y + 120);
  await page.mouse.dblclick(roomSpot.x, roomSpot.y);
  const panel = page.getByTestId('room-floor-panel');
  await expect(panel).toBeVisible();
  await page.getByTestId('row-floor-material-toggle').click();
  await page.getByTestId('room-floor-material-parkett').click();

  // 1. A dragged rectangle in the right half becomes a zone, opened in the panel.
  await page.getByTestId('row-floor-zones-toggle').click();
  await page.getByTestId('room-floor-add-zone').click();
  await expect(page.getByTestId('room-floor-zone-hint')).toBeVisible();
  const a = await toPage(c.x + 60, c.y - 150);
  const b = await toPage(c.x + 200, c.y + 150);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 });
  await page.mouse.move(b.x, b.y, { steps: 4 });
  await page.mouse.up();
  await expect.poll(() => zonesOf(page)).toEqual([{ n: 4, label: null, material: null, state: null, heating: false }]);
  await expect(page.getByTestId('room-floor-zone-back')).toBeVisible();
  await expect(panel).toContainText('Zon i Vardagsrum');

  // A zone just drawn opens on its material.
  await page.getByTestId('room-floor-material-klinker').click();
  await page.getByTestId('row-floor-state-toggle').click();
  await page.getByTestId('room-floor-state-new').click();
  await page.getByTestId('row-floor-heating-toggle').click();
  await page.getByTestId('room-floor-heating').click();
  await page.getByTestId('row-zone-name-toggle').click();
  const nameField = panel.getByPlaceholder(/Köksdel/);
  await nameField.fill('Köksdel');
  await nameField.press('Enter');
  await expect.poll(() => zonesOf(page)).toEqual([{ n: 4, label: 'Köksdel', material: 'klinker', state: 'new', heating: true }]);
  // The room itself kept its parquet.
  expect(await page.evaluate(() => window.__rfEditorDebug!.getShapes().find((s) => s.type === 'room')?.surfaceLabel)).toBe('parkett');

  await openLegend(page);
  const legend = page.getByTestId('floor-legend');
  await expect(legend.getByTestId('floor-legend-row-klinker|new')).toContainText('Vardagsrum · Köksdel');
  await expect(legend.getByTestId('floor-legend-row-parkett|-')).toContainText('Vardagsrum');
  await expect(legend.getByTestId('floor-legend-heating')).toContainText('Vardagsrum · Köksdel');

  // One step back takes only the name.
  await panel.locator('header h3').click();
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => zonesOf(page)).toEqual([{ n: 4, label: null, material: 'klinker', state: 'new', heating: true }]);
  await expect(page.getByTestId('room-floor-zone-back')).toBeVisible();

  // Escape steps from the zone back to the room, which lists the zone.
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('room-floor-zone-back')).toBeHidden();
  await expect(page.getByTestId('row-floor-zones-value')).toContainText('1 · Klinker');
  await page.getByTestId('row-floor-zones-toggle').click();
  await expect(page.getByTestId('room-floor-zone-row')).toHaveCount(1);

  // 2. A polygon: click three corners, double-click the fourth.
  await page.getByTestId('room-floor-add-zone').click();
  for (const [wx, wy] of [[c.x - 230, c.y - 180], [c.x - 60, c.y - 180], [c.x - 60, c.y - 60]] as const) {
    const p = await toPage(wx, wy);
    await page.mouse.click(p.x, p.y);
  }
  const last = await toPage(c.x - 230, c.y - 100);
  await page.mouse.dblclick(last.x, last.y);
  await expect.poll(async () => (await zonesOf(page)).map((z) => z.n)).toEqual([4, 4]);
  await expect(page.getByTestId('room-floor-zone-back')).toBeVisible();
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });

  // 3. A double-click on the plan inside the first zone opens that zone.
  await page.getByTestId('room-floor-close').click();
  const inZone = await toPage(c.x + 130, c.y + 60);
  await expect(panel).toBeHidden();
  await page.mouse.dblclick(inZone.x, inZone.y);
  await expect(panel.getByTestId('room-floor-title')).toHaveText('Klinker');

  // 4. Delete removes just that zone.
  await page.getByTestId('room-floor-zone-delete').click();
  await expect.poll(async () => (await zonesOf(page)).map((z) => z.material)).toEqual([null]);
  await page.getByTestId('row-floor-zones-toggle').click();
  await expect(page.getByTestId('room-floor-zone-row')).toHaveCount(1);
});
