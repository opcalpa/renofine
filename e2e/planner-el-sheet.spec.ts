/**
 * El-bladet (Carl 2026-10-13, Jossi's RCP/electrical sheet): sockets, switches
 * and lights drawn as the electrician's symbols, a switch linked to the lights
 * it turns on by clicking them on the plan, and El & tak listing every symbol
 * with the lights no switch turns on.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner, openLegend } from './lib/demoPlanner';

const U = 0.1;
const O = 100;
const W = 3000;
const D = 2400;

async function drop(page: Page, defId: string, xMM: number, yMM: number): Promise<string> {
  const before = await page.evaluate(() => window.__rfEditorDebug!.getShapes().map((s) => s.id));
  await page.evaluate(
    ({ defId, wx, wy }) => {
      const v = window.__rfEditorDebug!.getView();
      const c = document.querySelector('[data-testid="editor-v2-canvas"]')!;
      const r = c.getBoundingClientRect();
      const dt = new DataTransfer();
      dt.setData('application/x-renofine-object', defId);
      const at = { clientX: r.left + wx * v.zoom + v.panX, clientY: r.top + wy * v.zoom + v.panY };
      for (const t of ['dragover', 'drop']) c.dispatchEvent(new DragEvent(t, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
    },
    { defId, wx: O + xMM * U, wy: O + yMM * U },
  );
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug!.getShapes().length)).toBe(before.length + 1);
  const after = await page.evaluate(() => window.__rfEditorDebug!.getShapes().map((s) => s.id));
  return after.find((id) => !before.includes(id))!;
}

/** Click a placed object where it is drawn, as a person would. */
async function clickObject(page: Page, id: string) {
  const p = await page.evaluate((id) => {
    const d = window.__rfEditorDebug!;
    const m = d.getShapes().find((s) => s.id === id)!.metadata as { placementX: number; placementY: number };
    const v = d.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + m.placementX * v.zoom + v.panX, y: r.top + m.placementY * v.zoom + v.panY };
  }, id);
  await page.mouse.click(p.x, p.y);
}

const controls = (page: Page, id: string) =>
  page.evaluate((id) => (window.__rfEditorDebug!.getShapes().find((s) => s.id === id)!.metadata as { controls?: string[] }).controls ?? [], id);

test('el-bladet: koppla brytare till lampor, El & tak visar symboler och okopplade', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const h = 60;
  await page.evaluate(
    (pts) => window.__rfEditorDebug!.execute('wall.draw', { points: pts, thicknessMM: 120 }),
    [[-h, -h], [W + h, -h], [W + h, D + h], [-h, D + h], [-h, -h]].map(([x, y]) => ({ x: O + x * U, y: O + y * U })),
  );
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Sovrum');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();

  const sw = await drop(page, 'light_switch', W - 40, 1200);
  const lamp = await drop(page, 'ceiling_lamp', 1500, 1000);
  const wallLamp = await drop(page, 'wall_lamp', 40, 600);
  const downlight = await drop(page, 'downlight', 800, 1800);
  await drop(page, 'double_outlet', 600, 40);

  // Koppla lampor: a click per light; a second click unlinks.
  await page.keyboard.press('Escape');
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), sw);
  await page.getByTestId('open-object-details').click();
  await page.getByTestId('row-object-lights-toggle').click();
  await page.getByTestId('switch-links-toggle').click();
  await clickObject(page, lamp);
  await clickObject(page, wallLamp);
  await expect.poll(() => controls(page, sw)).toEqual([lamp, wallLamp]);
  await clickObject(page, wallLamp);
  await expect.poll(() => controls(page, sw)).toEqual([lamp]);
  await clickObject(page, wallLamp);
  await expect(page.getByTestId('switch-links-list')).toContainText('Taklampa');
  // Nothing was selected along the way: the panel still shows the switch.
  await expect(page.getByTestId('switch-links-toggle')).toHaveAttribute('aria-pressed', 'true');
  // The first Escape ends linking, the panel stays.
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('switch-links-toggle')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('object-details-panel')).toBeVisible();
  await page.getByTestId('object-details-close').click();

  // El & tak: the legend counts the symbols; the downlight no switch turns on is marked.
  await page.getByTestId('sheet-picker').click();
  await page.getByTestId('sheet-electrical').click();
  await openLegend(page);
  const legend = page.getByTestId('el-legend');
  await expect(legend).toBeVisible();
  await expect(legend.getByTestId('el-legend-row-double_outlet')).toContainText('1');
  await expect(legend.getByTestId('el-legend-row-wall_lamp')).toBeVisible();
  await expect(legend.getByTestId('el-legend-lone')).toContainText('1');

  // Linking the downlight clears the mark.
  await page.evaluate(({ sw, downlight }) => {
    const d = window.__rfEditorDebug!;
    const s = d.getShapes().find((x) => x.id === sw)!;
    const m = s.metadata as { controls: string[] };
    d.execute('shape.update', { id: sw, updates: { metadata: { ...m, controls: [...m.controls, downlight] } } });
  }, { sw, downlight });
  await expect(legend.getByTestId('el-legend-lone')).toBeHidden();
});
