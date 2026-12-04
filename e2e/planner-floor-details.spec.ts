/**
 * Golvdetaljer: double-click a room and one panel beside the canvas says what
 * happens to its floor — material, laying, kept/refinished/new, underfloor
 * heating. Every pick is one undo step and undo keeps the panel open.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner, openLegend } from './lib/demoPlanner';

type Floor = { surfaceLabel?: string | null; surfacePattern?: string | null; floorState?: string | null; floorHeating?: boolean };
const floorOf = (page: Page) =>
  page.evaluate(() => {
    const r = window.__rfEditorDebug!.getShapes().find((s) => s.type === 'room') as Floor | undefined;
    return r ? { surfaceLabel: r.surfaceLabel ?? null, surfacePattern: r.surfacePattern ?? null, floorState: r.floorState ?? null, floorHeating: !!r.floorHeating } : null;
  });

test('dubbelklick på ett rum: golvmaterial, fiskben, slipas och lackas, golvvärme — ångra håller panelen öppen', async ({ page }) => {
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
  await expect.poll(() => floorOf(page)).not.toBeNull();
  // A new room asks for its name first, as before.
  const naming = page.getByRole('dialog');
  await expect(naming).toBeVisible();
  await naming.getByPlaceholder(/Vardagsrum/).fill('Badrum');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();

  const at = await page.evaluate((c) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    // Off-centre, clear of the room label.
    return { x: r.left + (c.x - 120) * v.zoom + v.panX, y: r.top + (c.y + 100) * v.zoom + v.panY };
  }, c);
  await page.mouse.dblclick(at.x, at.y);
  const panel = page.getByTestId('room-floor-panel');
  await expect(panel).toBeVisible();

  await page.getByTestId('row-floor-material-toggle').click();
  await page.getByTestId('room-floor-material-parkett').click();
  await expect.poll(() => floorOf(page)).toMatchObject({ surfaceLabel: 'parkett', surfacePattern: 'plank' });
  await page.getByTestId('row-floor-laying-toggle').click();
  await page.getByTestId('room-floor-laying-herringbone').click();
  await expect.poll(() => floorOf(page)).toMatchObject({ surfacePattern: 'herringbone' });
  await page.getByTestId('row-floor-state-toggle').click();
  await page.getByTestId('room-floor-state-refinish').click();
  await expect.poll(() => floorOf(page)).toMatchObject({ floorState: 'refinish' });
  await page.getByTestId('row-floor-heating-toggle').click();
  await page.getByTestId('room-floor-heating').click();
  await expect.poll(() => floorOf(page)).toMatchObject({ floorHeating: true });
  await expect(panel.locator('header')).toContainText('Golvvärme');
  // The legend lists what the plan uses, nothing else.
  await openLegend(page);
  const legend = page.getByTestId('floor-legend');
  await expect(legend.getByTestId('floor-legend-row-parkett|refinish')).toContainText('Parkett · befintligt, slipas och lackas');
  await expect(legend.getByTestId('floor-legend-row-parkett|refinish')).toContainText('Badrum');
  await expect(legend.getByTestId('floor-legend-heating')).toBeVisible();

  // One step back takes only the heating; the panel stays.
  await panel.locator('header h3').click();
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => floorOf(page)).toMatchObject({ floorHeating: false, floorState: 'refinish', surfacePattern: 'herringbone' });
  await expect(panel).toBeVisible();

  // Closed, the rows read the floor back; picking the active state again clears it.
  await expect(page.getByTestId('row-floor-laying-value')).toContainText('Fiskben');
  await expect(page.getByTestId('row-floor-state-value')).toContainText(/slipas/i);
  await page.getByTestId('row-floor-state-toggle').click();
  await page.getByTestId('room-floor-state-refinish').click();
  await expect.poll(() => floorOf(page)).toMatchObject({ floorState: null });
  await expect(legend.getByTestId('floor-legend-row-parkett|-')).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
});
