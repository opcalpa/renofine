/**
 * Objektdetaljer: double-click an object and one panel beside the canvas
 * shows its name, measurements, colour and comments. Every field is one undo
 * step, the panel follows the selection to the next object, and Escape or the
 * cross closes it. (The wall view's double-click is covered in
 * planner-vector-import.spec.ts, where the objects stand on walls.)
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const objectIds = (page: Page) =>
  page.evaluate(() =>
    window
      .__rfEditorDebug!.getShapes()
      .filter((s) => (s as { metadata?: { isUnifiedObject?: boolean } }).metadata?.isUnifiedObject)
      .map((s) => s.id)
  );

const widthOf = (page: Page, id: string) =>
  page.evaluate(
    (shapeId) =>
      (window.__rfEditorDebug!.getShapes().find((s) => s.id === shapeId) as { metadata?: { customWidthMM?: number } })
        ?.metadata?.customWidthMM,
    id
  );

/** Drop a library object on the canvas at (dx, dy) from its top-left; returns the screen point. */
async function dropObject(page: Page, objectId: string, dx: number, dy: number) {
  return page.evaluate(
    ({ objectId, dx, dy }) => {
      const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
      const rect = container.getBoundingClientRect();
      const dt = new DataTransfer();
      dt.setData('application/x-renofine-object', objectId);
      const at = { clientX: rect.left + dx, clientY: rect.top + dy };
      for (const type of ['dragover', 'drop']) {
        container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
      }
      return { x: at.clientX, y: at.clientY };
    },
    { objectId, dx, dy }
  );
}

test('dubbelklick öppnar Objektdetaljer; mått är ett Ångra-steg och panelen följer markeringen', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });

  const first = await dropObject(page, 'custom_box', 420, 380);
  const second = await dropObject(page, 'custom_box', 700, 380);
  const [firstId, secondId] = await objectIds(page);
  expect(firstId && secondId).toBeTruthy();

  await page.keyboard.press('Escape');
  await page.mouse.dblclick(first.x, first.y);
  const panel = page.getByTestId('object-details-panel');
  await expect(panel).toBeVisible();
  // The panel opens with its rows closed; Mått says the size, and opening it puts the width ready to type.
  await expect(page.getByTestId('row-object-size-value')).toContainText('600 ×');
  await expect(page.getByTestId('object-details-width')).toHaveCount(0);
  await page.getByTestId('row-object-size-toggle').click();
  await expect(page.getByTestId('object-details-width')).toHaveValue('600');
  await expect(page.getByTestId('object-details-width')).toBeFocused();

  // Escape in a field throws the typing away instead of saving it.
  await page.getByTestId('object-details-width').fill('900');
  await page.getByTestId('object-details-width').press('Escape');
  await expect(page.getByTestId('object-details-width')).toHaveValue('600');
  expect(await widthOf(page, firstId)).not.toBe(900);
  await expect(panel).toBeVisible();

  // Width from the panel: stored, and one Cmd+Z takes it back.
  await page.getByTestId('object-details-width').fill('1200');
  await page.getByTestId('object-details-width').press('Enter');
  await expect.poll(() => widthOf(page, firstId)).toBe(1200);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => widthOf(page, firstId)).not.toBe(1200);
  await expect(page.getByTestId('object-details-width')).toHaveValue('600');

  // The name is editable in the header.
  await page.getByTestId('object-details-name').fill('Bänkskåp');
  await page.getByTestId('object-details-name').press('Enter');
  await expect
    .poll(() => page.evaluate((id) => window.__rfEditorDebug!.getShapes().find((s) => s.id === id)?.name, firstId))
    .toBe('Bänkskåp');

  // Clicking the next object while the panel is open shows that one instead.
  await page.mouse.click(second.x, second.y);
  await expect(page.getByTestId('object-details-name')).not.toHaveValue('Bänkskåp');

  // Escape closes; the selection row's "Detaljer" opens it again.
  await page.getByTestId('object-details-close').click();
  await expect(panel).toBeHidden();
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), firstId);
  await page.getByTestId('open-object-details').click();
  await expect(page.getByTestId('object-details-name')).toHaveValue('Bänkskåp');
  await page.getByTestId('row-object-size-toggle').click();
  await expect(page.getByTestId('object-details-width')).toBeFocused();
  // The first Escape leaves the focused width field, the second closes.
  await page.keyboard.press('Escape');
  await expect(panel).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();

  // A click on empty floor deselects, and the panel goes with the selection.
  await page.mouse.dblclick(first.x, first.y);
  await expect(panel).toBeVisible();
  const canvas = (await page.getByTestId('editor-v2-canvas').boundingBox())!;
  await page.mouse.click(canvas.x + 200, canvas.y + 150);
  await expect(panel).toBeHidden();

  // Ta bort lives in the selection row (not twice, in the panel's foot): it says what went, and its Ångra brings it back.
  await page.mouse.dblclick(first.x, first.y);
  await expect(page.getByTestId('object-details-delete')).toHaveCount(0);
  await page.getByTestId('selection-delete').click();
  await expect(panel).toBeHidden();
  const toast = page.locator('[data-sonner-toast]', { hasText: 'Bänkskåp borttaget' });
  await expect(toast).toBeVisible();
  await toast.getByRole('button', { name: 'Ångra' }).click();
  await expect.poll(async () => (await objectIds(page)).includes(firstId)).toBe(true);
});
