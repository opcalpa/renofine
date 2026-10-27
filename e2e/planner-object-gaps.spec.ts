/**
 * Objektdetaljer → Avstånd: behind, left and right as seen from the front.
 * The snap gets an object close; typing a gap puts it exactly there — a base
 * unit slides along its wall to 100 mm from the corner and stands 20 mm off
 * it, a free box moves straight back to the wall (Carl 2026-10-13).
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

type Shape = { id: string; metadata: Record<string, number | string>; wallRelative?: { distanceFromWallStart: number; perpendicularOffset: number } };
const shape = (page: Page, id: string) =>
  page.evaluate((id) => window.__rfEditorDebug!.getShapes().find((s) => s.id === id) as unknown as Shape, id);

async function typeGap(page: Page, side: 'back' | 'left' | 'right', mm: number) {
  const field = page.getByTestId(`object-gap-${side}`);
  await field.fill(String(mm));
  await field.press('Enter');
  await expect(field).toHaveValue(String(mm));
}

test('avstånd: ett underskåp skjuts längs väggen och ut från den, en fri låda flyttas till väggen', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - 300, y: c.y - 200 }, { x: c.x + 300, y: c.y - 200 }, { x: c.x + 300, y: c.y + 200 }, { x: c.x - 300, y: c.y + 200 }, { x: c.x - 300, y: c.y - 200 }],
      thicknessMM: 120,
    });
  }, c);
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Kök');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();

  const drop = (objectId: string, wx: number, wy: number) =>
    page.evaluate(
      ({ objectId, wx, wy }) => {
        const v = window.__rfEditorDebug!.getView();
        const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
        const rect = container.getBoundingClientRect();
        const dt = new DataTransfer();
        dt.setData('application/x-renofine-object', objectId);
        const at = { clientX: rect.left + wx * v.zoom + v.panX, clientY: rect.top + wy * v.zoom + v.panY };
        for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
      },
      { objectId, wx, wy },
    );
  const lastObject = () =>
    page.evaluate(() => {
      const objs = window.__rfEditorDebug!.getShapes().filter((s) => (s as unknown as { metadata?: { isUnifiedObject?: boolean } }).metadata?.isUnifiedObject);
      return objs[objs.length - 1].id;
    });
  const openDetails = async (id: string) => {
    const at = await page.evaluate((id) => {
      const v = window.__rfEditorDebug!.getView();
      const s = window.__rfEditorDebug!.getShapes().find((x) => x.id === id) as unknown as { metadata: { placementX: number; placementY: number } };
      const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
      return { x: r.left + s.metadata.placementX * v.zoom + v.panX, y: r.top + s.metadata.placementY * v.zoom + v.panY };
    }, id);
    await page.keyboard.press('Escape');
    await page.mouse.dblclick(at.x, at.y);
    await expect(page.getByTestId('object-details-panel')).toBeVisible();
    await page.getByTestId('row-object-gaps-toggle').click();
  };

  // A base unit against the bottom wall: flush (0 behind), then exact.
  await drop('base_cabinet', c.x - 100, c.y + 160);
  const unit = await lastObject();
  expect((await shape(page, unit)).wallRelative).toBeTruthy();
  await openDetails(unit);
  await expect(page.getByTestId('object-gap-back')).toHaveValue('0');
  // The summary says what each gap is measured to (beslut 27 okt).
  await expect(page.getByTestId('row-object-gaps-value')).toContainText('till väggen');
  const startBefore = (await shape(page, unit)).wallRelative!.distanceFromWallStart;
  await typeGap(page, 'left', 100);
  await typeGap(page, 'back', 20);
  const placed = (await shape(page, unit)).wallRelative!;
  expect(placed.distanceFromWallStart).not.toBe(startBefore);
  // One undo step per typed gap: the back goes flush again, the slide stays.
  await page.getByTestId('object-details-panel').locator('header').click();
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(async () => (await shape(page, unit)).wallRelative!.distanceFromWallStart).toBe(placed.distanceFromWallStart);
  await expect.poll(async () => (await shape(page, unit)).wallRelative!.perpendicularOffset).not.toBe(placed.perpendicularOffset);
  await page.getByTestId('object-details-close').click();

  // A free box in the middle of the room: straight back to the wall.
  await drop('custom_box', c.x, c.y - 50);
  const free = await lastObject();
  expect((await shape(page, free)).wallRelative).toBeFalsy();
  await openDetails(free);
  const backBefore = Number(await page.getByTestId('object-gap-back').inputValue());
  expect(backBefore).toBeGreaterThan(500);
  const yBefore = Number((await shape(page, free)).metadata.placementY);
  await typeGap(page, 'back', 0);
  const yAfter = Number((await shape(page, free)).metadata.placementY);
  const ppm = await page.evaluate(() => (window.__rfEditorDebug as unknown as { getScale: () => { pixelsPerMm: number } }).getScale().pixelsPerMm || 0.1);
  expect(Math.round((yBefore - yAfter) / ppm)).toBe(backBefore);
});
