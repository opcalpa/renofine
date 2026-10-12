/**
 * Flermarkering, skiva A: a double-click on one of several selected shapes
 * opens one panel for all of them. A value that differs reads as a range or
 * "blandat", and what is set goes to every one in a single undo step.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const thicknesses = (page: Page, ids: string[]) =>
  page.evaluate((ids) => ids.map((id) => (window.__rfEditorDebug!.getShapes().find((s) => s.id === id) as { thicknessMM?: number }).thicknessMM), ids);

test('flera väggar och skåp i en panel: intervall, blandat, ett värde till alla, ett ångra-steg', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  const toPage = (wx: number, wy: number) =>
    page.evaluate(({ wx, wy }) => {
      const v = window.__rfEditorDebug!.getView();
      const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
      return { x: r.left + wx * v.zoom + v.panX, y: r.top + wy * v.zoom + v.panY };
    }, { wx, wy });

  // Three open walls (no room, no naming dialog), the last one thicker.
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - 250, y: c.y - 200 }, { x: c.x + 250, y: c.y - 200 }, { x: c.x + 250, y: c.y + 200 }, { x: c.x - 250, y: c.y + 200 }],
      thicknessMM: 120,
    });
  }, c);
  const walls = await page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall').map((s) => s.id));
  expect(walls).toHaveLength(3);
  await page.evaluate((id) => window.__rfEditorDebug!.execute('wall.setThickness', { ids: [id], thicknessMM: 200 }), walls[2]);
  await page.evaluate((ids) => window.__rfEditorDebug!.select(ids), walls);

  // Double-click the top wall: one panel for three.
  const top = await toPage(c.x, c.y - 200);
  await page.mouse.dblclick(top.x, top.y);
  const panel = page.getByTestId('multi-details-panel');
  await expect(panel).toBeVisible();
  await expect(page.getByTestId('multi-details-title')).toHaveText('3 väggar');
  await expect(page.getByTestId('row-multi-wall-size-value')).toHaveText('120–200 × 2 400 mm');

  // The thickness differs: empty field reading "blandat"; 150 goes to all three, one undo step.
  await page.getByTestId('row-multi-wall-size-toggle').click();
  const field = page.getByTestId('multi-wall-thickness');
  await expect(field).toHaveValue('');
  await expect(field).toHaveAttribute('placeholder', 'blandat');
  if (process.env.SHOT) await panel.screenshot({ path: process.env.SHOT });
  await field.fill('150');
  await field.press('Enter');
  await expect.poll(() => thicknesses(page, walls)).toEqual([150, 150, 150]);
  await expect(page.getByTestId('row-multi-wall-size-value')).toHaveText('150 × 2 400 mm');
  await panel.locator('header h3').click();
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => thicknesses(page, walls)).toEqual([120, 120, 200]);

  // Two base cabinets: "2 × Underskåp", one height to both, one undo step.
  await page.getByTestId('multi-details-close').click();
  const drop = (wx: number, wy: number) =>
    page.evaluate(({ wx, wy }) => {
      const v = window.__rfEditorDebug!.getView();
      const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
      const rect = container.getBoundingClientRect();
      const dt = new DataTransfer();
      dt.setData('application/x-renofine-object', 'base_cabinet');
      const at = { clientX: rect.left + wx * v.zoom + v.panX, clientY: rect.top + wy * v.zoom + v.panY };
      for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
    }, { wx, wy });
  await drop(c.x - 120, c.y);
  await drop(c.x + 80, c.y);
  const cabs = () => page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => (s as { name?: string }).name === 'Underskåp').map((s) => s.id));
  await expect.poll(async () => (await cabs()).length).toBe(2);
  await page.keyboard.press('Escape');
  const ids = await cabs();
  await page.evaluate((ids) => window.__rfEditorDebug!.select(ids), ids);
  const onCab = await toPage(c.x - 120, c.y);
  await page.mouse.dblclick(onCab.x, onCab.y);
  await expect(panel).toBeVisible();
  await expect(page.getByTestId('multi-details-title')).toHaveText('2 × Underskåp');
  await page.getByTestId('row-multi-size-toggle').click();
  await page.getByTestId('multi-height').fill('720');
  await page.getByTestId('multi-height').press('Enter');
  await expect(page.getByTestId('row-multi-size-value')).toContainText('× 720 mm');
  await panel.locator('header h3').click();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(page.getByTestId('row-multi-size-value')).not.toContainText('× 720 mm');
});
