/**
 * A floor zone runs on from one room into the next (Jossi's Flooring: the
 * kitchen's new floor continues into the living room without a line). It is
 * found from either room, and measured per room: "Kök 2,6 + Vardagsrum 2,7 =
 * 5,3 m²" in the panel and the legend (Carl 2026-10-13).
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner, openLegend } from './lib/demoPlanner';

type Room = { id: string; name?: string; floorZones?: { id: string }[] };
const rooms = (page: Page) => page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'room') as unknown as Room[]);

test('golvzon över två rum: hittas från båda, m² per rum i panel och teckenförklaring', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: Math.round((r.width / 2 - v.panX) / v.zoom), y: Math.round((r.height / 2 - v.panY) / v.zoom) };
  });
  const mmPerUnit = await page.evaluate(() => 1 / window.__rfEditorDebug!.getScale().pixelsPerMm);
  const w = 4000 / mmPerUnit;
  const h = 3000 / mmPerUnit;
  const naming = page.getByRole('dialog');
  const name = async (n: string) => {
    await expect(naming).toBeVisible();
    await naming.getByPlaceholder(/Vardagsrum/).fill(n);
    await naming.getByRole('button', { name: 'Spara' }).click();
    await expect(naming).toBeHidden();
  };

  await page.evaluate(({ c, w, h }) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - w / 2, y: c.y - h / 2 }, { x: c.x + w / 2, y: c.y - h / 2 }, { x: c.x + w / 2, y: c.y + h / 2 }, { x: c.x - w / 2, y: c.y + h / 2 }, { x: c.x - w / 2, y: c.y - h / 2 }],
      thicknessMM: 120,
    });
  }, { c, w, h });
  await name('Vardagsrum');
  await page.evaluate(({ c, w, h }) => {
    window.__rfEditorDebug!.execute('wall.draw', { points: [{ x: c.x - w / 4, y: c.y - h / 2 }, { x: c.x - w / 4, y: c.y + h / 2 }], thicknessMM: 100 });
  }, { c, w, h });
  await expect.poll(async () => (await rooms(page)).length).toBe(2);
  await name('Kök');

  // The kitchen's new floor, drawn from the kitchen, runs on to the middle of the living room.
  const kitchen = (await rooms(page)).find((r) => r.name === 'Kök')!;
  await page.evaluate(({ id, c, w, h }) => {
    const zone = {
      id: 'zone-across',
      points: [{ x: c.x - w / 2, y: c.y - h / 2 }, { x: c.x, y: c.y - h / 2 }, { x: c.x, y: c.y + h / 2 }, { x: c.x - w / 2, y: c.y + h / 2 }],
      material: 'klinker',
      state: 'new',
    };
    window.__rfEditorDebug!.execute('shape.update', { id, updates: { floorZones: [zone] } });
  }, { id: kitchen.id, c, w, h });

  // A double-click in the living room, on the zone, opens the zone (held by the kitchen).
  const spot = await page.evaluate(({ x, y }) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + x * v.zoom + v.panX, y: r.top + y * v.zoom + v.panY };
  }, { x: c.x - w / 8, y: c.y + h / 4 });
  await page.mouse.dblclick(spot.x, spot.y);
  const panel = page.getByTestId('room-floor-panel');
  await expect(page.getByTestId('room-floor-zone-back')).toBeVisible();
  await expect(panel).toContainText(/Kök [\d,]+ \+ Vardagsrum [\d,]+ = [\d,]+ m²/);

  // The legend lists the zone as the floor in both rooms, with the m² in each.
  await openLegend(page);
  await expect(page.getByTestId('floor-legend-row-klinker|new')).toContainText(/Kök [\d,]+ \+ Vardagsrum [\d,]+ = [\d,]+ m²/);
});
