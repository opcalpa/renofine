/** Opening a room's panel by its floor, in the room of the demo that has photos (rummets foton, 16 dec). */
import { expect, Page } from '@playwright/test';

type Shape = { id: string; type: string; name?: string; roomId?: string; coordinates?: { points?: { x: number; y: number }[] } };

/** Double-clicks the floor of the first room in the demo that has photos; returns its name and the spot clicked. */
export async function openRoomWithPhotos(page: Page): Promise<{ name: string; spot: { x: number; y: number } }> {
  const rooms = await page.evaluate(() =>
    (window.__rfEditorDebug!.getShapes() as unknown as Shape[])
      .filter((s) => s.type === 'room' && s.roomId && s.coordinates?.points?.length)
      .map((s) => {
        const pts = s.coordinates!.points!;
        const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length;
        const cy = pts.reduce((a, p) => a + p.y, 0) / pts.length;
        // The middle, then halfway to each corner: furniture often stands in the middle.
        return { name: s.name ?? '', spots: [{ x: cx, y: cy }, ...pts.map((p) => ({ x: (cx + p.x) / 2, y: (cy + p.y) / 2 }))] };
      }),
  );
  const panel = page.getByTestId('room-floor-panel');
  for (const room of rooms) {
    let opened = false;
    let hit = { x: 0, y: 0 };
    for (const at of room.spots) {
      const spot = await page.evaluate(({ wx, wy }) => {
        const v = window.__rfEditorDebug!.getView();
        const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
        return { x: r.left + wx * v.zoom + v.panX, y: r.top + wy * v.zoom + v.panY };
      }, { wx: at.x, wy: at.y });
      hit = spot;
      await page.mouse.dblclick(spot.x, spot.y);
      opened = await panel.waitFor({ state: 'visible', timeout: 1500 }).then(() => true, () => false);
      if (opened) break;
      await page.keyboard.press('Escape');
    }
    if (!opened) continue;
    const strip = panel.getByTestId('room-photos-strip');
    await strip.scrollIntoViewIfNeeded();
    await expect(strip).toBeVisible();
    // The photos load after the panel: wait for either the thumbnails or the empty line.
    await expect(strip.getByTestId('room-photos-strip-thumb').first().or(strip.getByTestId('room-photos-strip-empty'))).toBeVisible({ timeout: 15000 });
    if (await strip.getByTestId('room-photos-strip-thumb').count()) return { name: room.name, spot: hit };
    await page.keyboard.press('Escape');
  }
  throw new Error('Inget rum i demot har foton');
}
