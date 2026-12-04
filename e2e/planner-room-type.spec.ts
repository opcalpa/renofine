/**
 * Rumstyp (room-type-field-and-rules fas 1): the name tells the type, a pick
 * in Golvdetaljer wins over it, and the type decides where the room counts —
 * a balcony leaves the floor area for its own outdoor line. A chip in the
 * naming dialog chooses the type the same way.
 */
import { test, expect, type Page } from '@playwright/test';
import { openDemoPlanner, openLegend } from './lib/demoPlanner';

async function drawRoom(page: Page) {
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
  return c;
}

test('rumstyp: namnet gissar, ett val i Golvdetaljer vinner och en balkong räknas som uteyta', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await drawRoom(page);
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Sovrum');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();

  await openLegend(page);
  const floor = page.getByTestId('plan-areas-floor');
  await expect(floor).not.toHaveText('0,0 m²');
  await expect(page.getByTestId('plan-areas-outdoor')).toHaveCount(0);

  const spot = await page.evaluate(({ wx, wy }) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + wx * v.zoom + v.panX, y: r.top + wy * v.zoom + v.panY };
  }, { wx: c.x - 100, wy: c.y + 100 });
  await page.mouse.dblclick(spot.x, spot.y);
  await expect(page.getByTestId('room-floor-panel')).toBeVisible();

  const typeRow = page.getByTestId('room-type-row');
  await expect(typeRow).toContainText('Sovrum · gissat ur namnet');
  await page.getByTestId('row-room-type-toggle').click();
  await expect(page.getByTestId('room-type-counts-as')).toHaveText('Räknas som boarea');
  await page.getByTestId('room-type-balcony').click();

  await expect(page.getByTestId('room-type-counts-as')).toHaveText('Räknas som uteyta, aldrig som boarea');
  await openLegend(page);
  await expect(page.getByTestId('plan-areas-outdoor')).toBeVisible();
  await expect(floor).toHaveCount(0);
  // The pick is the user's own: no "gissat" any more.
  await expect(page.getByTestId('row-room-type-value')).toHaveText('Balkong / altan');

  await page.keyboard.press('ControlOrMeta+z');
  await expect(page.getByTestId('plan-areas-outdoor')).toHaveCount(0);
});

test('rumstyp: ett tryck på Balkong i namndialogen väljer typen', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  await drawRoom(page);
  const naming = page.getByRole('dialog');
  await naming.getByTestId('name-room-preset-balcony').click();
  // One click on the chip names the room and closes (beslut 27 okt).
  await expect(naming).toBeHidden();
  await openLegend(page);
  await expect(page.getByTestId('plan-areas-outdoor')).toBeVisible();
  await expect(page.getByTestId('plan-areas-floor')).toHaveCount(0);
  const room = await page.evaluate(() => window.__rfEditorDebug!.getShapes().find((s) => s.type === 'room'));
  expect(room?.metadata?.roomType).toBe('balcony');
});
