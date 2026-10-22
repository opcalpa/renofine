import { test, expect, type Page } from '@playwright/test';
import { openDemoPlanner, pinView } from './lib/demoPlanner';

/**
 * A drawn room joins the project's own room instead of standing beside it
 * (Cowork F115): Renaida's "Kök 10 m²" kept its guess while the drawing said
 * 9,1, because the drawn room was never linked to it.
 */

async function drawLoop(page: Page, x0: number, y0: number, x1: number, y1: number) {
  const box = (await page.getByTestId('editor-v2-canvas').boundingBox())!;
  await page.keyboard.press('w');
  for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]] as const) {
    await page.mouse.move(box.x + x, box.y + y);
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForTimeout(60);
  }
}

const roomIdOfNewest = (page: Page) =>
  page.evaluate(() => {
    const rooms = (window.__rfEditorDebug!.getShapes() as Array<{ type: string; roomId?: string; name?: string }>).filter(
      (s) => s.type === 'room'
    );
    return rooms[rooms.length - 1]?.roomId ?? null;
  });

test('typing a project room’s own name links to it, no twin', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  await drawLoop(page, 300, 200, 600, 450);
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible({ timeout: 5000 });
  const input = dialog.getByRole('textbox');
  await input.fill('kök');
  await input.press('Enter');
  await expect.poll(() => roomIdOfNewest(page)).not.toBeNull();
});

test('the one room not yet on the plan is offered, not chosen for her (F115, F411)', async ({ page }) => {
  await openDemoPlanner(page);
  // Take Kök off the plan (drawing only): it becomes the project's one unplaced room.
  await page.evaluate(() => {
    const dbg = window.__rfEditorDebug!;
    const kok = (dbg.getShapes() as Array<{ id: string; type: string; name?: string }>).find(
      (s) => s.type === 'room' && /kök/i.test(s.name ?? '')
    );
    if (kok) dbg.execute('shape.delete', { ids: [kok.id], confirmed: true });
  });
  await pinView(page);
  await drawLoop(page, 920, 120, 1150, 400);
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible({ timeout: 5000 });
  // Offered as the field's hint, never as a value Enter would save (Code varv 4, F411).
  await expect(dialog.getByRole('textbox')).toHaveValue('');
  await expect(dialog.getByRole('textbox')).toHaveAttribute('placeholder', /kök/i);
});
