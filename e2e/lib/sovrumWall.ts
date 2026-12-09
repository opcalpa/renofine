import { expect, type Page } from '@playwright/test';

/**
 * vektorplan-tre-rum.pdf imported: a real click on the north wall where it runs along SOVRUM (beside its window).
 * The wall runs on past KÖK and BAD, and the wall view opens on the room the click was at, as a user opens it.
 */
export async function clickWallAboveSovrum(page: Page, wallId: string) {
  await page.keyboard.press('Escape');
  const p = await page.evaluate((id) => {
    type S = { id: string; type: string; name?: string; coordinates: { y1?: number; points?: { x: number; y: number }[] } };
    const d = window.__rfEditorDebug!;
    const all = d.getShapes() as unknown as S[];
    const room = all.find((s) => s.type === 'room' && s.name === 'SOVRUM')!;
    const wall = all.find((s) => s.id === id)!;
    const xs = room.coordinates.points!.map((q) => q.x);
    const v = d.getView();
    const x = Math.min(...xs) + 0.92 * (Math.max(...xs) - Math.min(...xs));
    return { x: x * v.zoom + v.panX, y: wall.coordinates.y1! * v.zoom + v.panY };
  }, wallId);
  const box = (await page.locator('.konvajs-content canvas').first().boundingBox())!;
  await page.mouse.click(box.x + p.x, box.y + p.y);
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug!.getSelection())).toEqual([wallId]);
}
