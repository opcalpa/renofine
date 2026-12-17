/**
 * A room dragged by its name is no whole drawing (code review 17 dec): the drag counted it as one, held the rooms
 * back for the whole drag and then pushed it on "until it lay clear", 8 m out of the home in the demo.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';
test.use({ locale: 'sv-SE' });
type S = { id: string; type: string; name?: string; roomId?: string; coordinates: { points?: { x: number; y: number }[] } };
test('a room dragged by its name toward its neighbour is not pushed out of the home', async ({ page }) => {
  await openDemoPlanner(page);
  const rooms = await page.evaluate(() => (window.__rfEditorDebug!.getShapes() as unknown as S[]).filter((s) => s.type === 'room' && s.name && s.coordinates.points?.length));
  const c = (r: S) => { const p = r.coordinates.points!; return { x: p.reduce((a, q) => a + q.x, 0) / p.length, y: p.reduce((a, q) => a + q.y, 0) / p.length }; };
  // The room whose centre is nearest another room's centre.
  let best: { a: S; b: S; d: number } | null = null;
  for (const a of rooms) for (const b of rooms) if (a !== b) { const d = Math.hypot(c(a).x - c(b).x, c(a).y - c(b).y); if (!best || d < best.d) best = { a, b, d }; }
  const { a, b } = best!;
  const toScreen = (w: { x: number; y: number }) => page.evaluate((w) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: r.left + w.x * v.zoom + v.panX, y: r.top + w.y * v.zoom + v.panY };
  }, w);
  // The name sits on the room's centre; the press lands on its text.
  const from = await toScreen(c(a));
  from.y += 10;
  const to = await toScreen({ x: c(a).x + (c(b).x - c(a).x) * 0.5, y: c(a).y + (c(b).y - c(a).y) * 0.5 });
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let i = 1; i <= 20; i++) await page.mouse.move(from.x + ((to.x - from.x) * i) / 20, from.y + ((to.y - from.y) * i) / 20);
  await page.mouse.up();
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => window.__rfEditorDebug!.getSelection!()), 'the name was the grip').toEqual([a.id]);
  const after = await page.evaluate((id) => (window.__rfEditorDebug!.getShapes() as unknown as S[]).find((s) => s.id === id), a.id);
  const moved = Math.hypot(c(after!).x - c(a).x, c(after!).y - c(a).y);
  await expect(page.getByText('Lagd bredvid de andra rummen')).toHaveCount(0);
  expect(moved).toBeLessThan(best!.d);
});
