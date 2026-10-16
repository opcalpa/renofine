/**
 * Vänd dörren (F): the leaf moves to the other jamb and the other side of the
 * wall, and the swing arc goes with it. Carl 16 okt: the straight leaf moved,
 * the arc stayed where it was.
 */
import { test, expect, type Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const SHOTS = process.env.RF_SHOTS;

/** How far the leaf's free end is from the nearer end of the arc, in world units. */
const leafToArc = (page: Page, id: string) =>
  page.evaluate((id) => {
    type N = { attrs: Record<string, unknown>; getClassName: () => string; getParent: () => N; getChildren: () => N[] };
    const stage = (window as unknown as { Konva: { stages: { findOne: (f: (n: N) => boolean) => N | undefined }[] } }).Konva.stages[0];
    const leaf = stage.findOne((n) => n.getClassName() === 'Line' && n.attrs.name === id && (n.attrs.points as number[]).length === 4);
    const arc = leaf?.getParent().getChildren().find((n) => n.getClassName() === 'Arc');
    if (!leaf || !arc) return null;
    const [hx, hy, ex, ey] = leaf.attrs.points as number[];
    const r = arc.attrs.outerRadius as number;
    const ends = [arc.attrs.rotation as number, (arc.attrs.rotation as number) + 90].map((deg) => ({
      x: (arc.attrs.x as number) + r * Math.cos((deg * Math.PI) / 180),
      y: (arc.attrs.y as number) + r * Math.sin((deg * Math.PI) / 180),
    }));
    return { hingeOnArc: Math.hypot(hx - (arc.attrs.x as number), hy - (arc.attrs.y as number)), gap: Math.min(...ends.map((p) => Math.hypot(p.x - ex, p.y - ey))), r };
  }, id);

test('en vänd dörr tar bågen med sig till nya sidan', async ({ page }) => {
  await openDemoPlanner(page);
  const door = await page.evaluate(() => window.__rfEditorDebug!.getShapes().find((s) => s.type === 'opening' && (s.openingKind ?? 'door') === 'door')!.id);
  const before = await leafToArc(page, door);
  expect(before).toBeTruthy();
  expect(before!.gap).toBeLessThan(before!.r * 0.02);
  const direction = () => page.evaluate((id) => window.__rfEditorDebug!.getShapes().find((s) => s.id === id)?.openingDirection ?? 'left', door);
  const was = await direction();
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), door);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/door-before.png` });
  await page.keyboard.press('f');
  await expect.poll(direction).toBe(was === 'right' ? 'left' : 'right');
  const after = await leafToArc(page, door);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/door-after.png` });
  expect(after!.hingeOnArc).toBeLessThan(after!.r * 0.02);
  expect(after!.gap).toBeLessThan(after!.r * 0.02);
});
