/**
 * Two things selected: the free gap between them stands in the row and can be typed; the one picked last moves
 * (Carl 10 dec: "mått också ska visas mer automatiskt när jag markerar flera objekt").
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test('två fristående skåp: fritt mått i raden, skriv ett nytt så flyttas det senast markerade', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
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
  await drop(c.x - 150, c.y);
  await drop(c.x + 150, c.y);
  const ids = await page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => (s as { name?: string }).name === 'Underskåp').map((s) => s.id));
  expect(ids).toHaveLength(2);
  await page.keyboard.press('Escape');
  await page.evaluate((x) => window.__rfEditorDebug!.select(x), ids);

  const field = page.getByTestId('pair-gap');
  await expect(field).toBeVisible();
  const before = Number(await field.inputValue());
  expect(before).toBeGreaterThan(0);
  const want = before + 200;
  await field.fill(String(want));
  await field.press('Enter');
  await expect(field).toHaveValue(String(want));
  // Undo gives the old gap back: one step.
  await page.keyboard.press('ControlOrMeta+z');
  await expect(field).toHaveValue(String(before));
});
