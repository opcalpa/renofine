/**
 * Cowork CW-F13: dragging Dusch out of the palette and letting go over the
 * part of the canvas the palette covers placed nothing — the drop landed on
 * the palette. While an object is being dragged the palette now steps aside
 * (faded, transparent to the pointer), so the whole canvas takes the drop.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test('a drop where the palette lies still places the object', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  await page.getByTestId('tool-objects').click();
  await page.getByPlaceholder(/Sök objekt/).fill('Dusch');
  const item = page.getByTitle('Dusch', { exact: true }).first();
  await expect(item).toBeVisible();
  const box = (await item.boundingBox())!;
  // A point on the palette, beside the item.
  const at = { x: box.x + box.width / 2, y: box.y + box.height + 60 };

  const result = await page.evaluate(({ at }) => {
    const source = [...document.querySelectorAll('[title="Dusch"]')][0] as HTMLElement;
    const dt = new DataTransfer();
    source.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }));
    return dt.getData('application/x-renofine-object') ? 'started' : 'no data';
  }, { at });
  expect(result).toBe('started');

  // The palette lets go of the pointer while the drag is on.
  await expect.poll(() =>
    page.evaluate(({ at }) => !!document.elementFromPoint(at.x, at.y)?.closest('[data-testid="editor-v2-canvas"]'), { at })
  ).toBe(true);

  const before = await page.evaluate(() => window.__rfEditorDebug!.getShapes().length);
  await page.evaluate(({ at }) => {
    const target = document.elementFromPoint(at.x, at.y)!;
    const dt = new DataTransfer();
    dt.setData('application/x-renofine-object', 'plumbing_shower');
    const opts = { bubbles: true, cancelable: true, dataTransfer: dt, clientX: at.x, clientY: at.y };
    target.dispatchEvent(new DragEvent('dragover', opts));
    target.dispatchEvent(new DragEvent('drop', opts));
  }, { at });
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug!.getShapes().length)).toBe(before + 1);

  // After the drop the palette is back, usable for the next one.
  await expect.poll(() =>
    page.evaluate(({ at }) => !!document.elementFromPoint(at.x, at.y)?.closest('[data-testid="editor-v2-canvas"]'), { at })
  ).toBe(false);
});
