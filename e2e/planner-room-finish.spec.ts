import { test, expect } from '@playwright/test';
import { openDemoPlanner, shapeIds, openSelectionMore } from './lib/demoPlanner';

/**
 * Skiva E: a room gets a floor material and a wall colour from the plan view.
 *
 * Draws a room with the rectangle tool on a blank demo plan, picks Parkett and
 * Salvia from the selection toolbar, and checks the shape fields the 2D tint,
 * the floor pattern and the 3D walls read. Each pick is one undo step.
 */

interface FinishFields {
  surfaceLabel: string | null;
  surfaceTint: string | null;
  surfacePattern: string | null;
  wallSurfaceColor: string | null;
}

test('room floor material and wall colour from the selection toolbar, undoable', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const canvas = page.getByTestId('editor-v2-canvas');
  const box = (await canvas.boundingBox())!;
  const roomsBefore = await shapeIds(page, 'room');

  // R = rectangle room: drag 400×300 world units (4×3 m at the pinned view)
  await page.keyboard.press('r');
  await page.mouse.move(box.x + 300, box.y + 200);
  await page.mouse.down();
  await page.mouse.move(box.x + 500, box.y + 350, { steps: 5 });
  await page.mouse.move(box.x + 700, box.y + 500, { steps: 5 });
  await page.mouse.up();

  const naming = page.getByRole('dialog');
  if (await naming.waitFor({ state: 'visible', timeout: 5000 }).then(() => true).catch(() => false)) {
    await naming.getByRole('button', { name: /behåll/i }).click();
    await expect(naming).not.toBeVisible();
  }

  const roomId = await page.evaluate(
    (before) =>
      window.__rfEditorDebug!.getShapes().find((s) => s.type === 'room' && !before.includes(s.id))?.id,
    roomsBefore
  );
  expect(roomId).toBeTruthy();

  // Select it like a person would: select tool, click inside the room.
  await page.keyboard.press('v');
  await page.mouse.click(box.x + 500, box.y + 350);

  const finish = () =>
    page.evaluate((id) => {
      const s = window.__rfEditorDebug!.getShapes().find((x) => x.id === id) as unknown as FinishFields;
      return {
        surfaceLabel: s.surfaceLabel ?? null,
        surfaceTint: s.surfaceTint ?? null,
        surfacePattern: s.surfacePattern ?? null,
        wallSurfaceColor: s.wallSurfaceColor ?? null,
      };
    }, roomId!);

  // The room buttons only exist for a single selected room.
  await openSelectionMore(page);
  await expect(page.getByTestId('room-floor-finish')).toBeVisible();
  await expect(page.getByTestId('room-wall-finish')).toBeVisible();
  await expect(page.getByTestId('room-floor-finish-chip')).toHaveCount(0);

  // Hide "Golvets färg" first: applying a finish must turn it back on and say so.
  await page.getByTestId('view-settings-trigger').click();
  await page.getByTestId('plan-layer-expand-floor').click();
  await page.getByTestId('plan-layer-detail-floorColour').click();
  await expect(page.getByTestId('plan-layer-detail-floorColour')).toHaveAttribute('aria-checked', 'false');
  await page.getByTestId('view-settings-trigger').click();
  await expect(page.getByTestId('plan-layer-groups')).toHaveCount(0);

  await openSelectionMore(page);
  await page.getByTestId('room-floor-finish').click();
  await page.getByTestId('floor-finish-parkett').click();
  await expect(page.getByText(/Golvets färg syns nu igen/)).toBeVisible();
  await openSelectionMore(page);
  await page.getByTestId('room-wall-finish').click();
  await page.getByTestId('wall-paint-salvia').click();

  expect(await finish()).toEqual({
    surfaceLabel: 'parkett',
    surfaceTint: '#cdab78',
    surfacePattern: 'plank',
    wallSurfaceColor: '#a8b59b',
  });
  await openSelectionMore(page);
  await expect(page.getByTestId('room-floor-finish-chip')).toBeVisible();
  await expect(page.getByTestId('room-wall-finish-chip')).toBeVisible();

  // Each pick is exactly one undo step.
  await page.keyboard.press('ControlOrMeta+z');
  expect((await finish()).wallSurfaceColor).toBeNull();
  expect((await finish()).surfaceLabel).toBe('parkett');
  await page.keyboard.press('ControlOrMeta+z');
  expect(await finish()).toEqual({
    surfaceLabel: null,
    surfaceTint: null,
    surfacePattern: null,
    wallSurfaceColor: null,
  });
});
