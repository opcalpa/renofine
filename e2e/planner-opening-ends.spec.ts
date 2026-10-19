/**
 * A door's width from its end grips (BACKLOG planner-polish-after-import-2026-10-19 punkt 1–2):
 * dragging one end moves only that end; with Shift both ends move and the middle stays.
 */
import { test, expect, type Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const SHOTS = process.env.RF_SHOTS;

/** The grip's spot on screen and the wall's direction there. */
const grip = (page: Page, id: string, end: 'start' | 'end') =>
  page.evaluate(({ id, end }) => {
    type N = { attrs: Record<string, unknown>; getAbsolutePosition: () => { x: number; y: number } };
    const stage = (window as unknown as { Konva: { stages: { findOne: (s: string) => N | undefined; container: () => HTMLElement }[] } }).Konva.stages[0];
    const node = stage.findOne(`.openingend:${id}:${end}`);
    if (!node) return null;
    const p = node.getAbsolutePosition();
    const box = stage.container().getBoundingClientRect();
    const rad = ((node.attrs.rotation as number) * Math.PI) / 180;
    return { x: box.left + p.x, y: box.top + p.y, ux: Math.cos(rad), uy: Math.sin(rad) };
  }, { id, end });

const edges = (page: Page, id: string) =>
  page.evaluate((id) => {
    const s = window.__rfEditorDebug!.getShapes().find((x) => x.id === id)!;
    const w = window.__rfEditorDebug!.getShapes().find((x) => x.id === s.parentWallId)!;
    const c = w.coordinates as { x1: number; y1: number; x2: number; y2: number };
    // In mm along the wall: world units over the plan's scale.
    const k = window.__rfEditorDebug!.getScale().pixelsPerMm;
    const L = Math.hypot(c.x2 - c.x1, c.y2 - c.y1) / k;
    const width = s.metadata!.widthMM as number;
    const centre = (s.positionOnWall ?? 0.5) * L;
    return { width, centre, start: centre - width / 2 };
  }, id);

test('ändgreppet ändrar dörrens bredd och den andra änden står still; Shift håller mitten', async ({ page }) => {
  await openDemoPlanner(page);
  const door = await page.evaluate(() => window.__rfEditorDebug!.getShapes().find((s) => s.type === 'opening' && (s.openingKind ?? 'door') === 'door')!.id);
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), door);
  const g = await grip(page, door, 'end');
  expect(g).toBeTruthy();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/opening-ends-before.png` });
  const before = await edges(page, door);

  await page.mouse.move(g!.x, g!.y);
  await page.mouse.down();
  await page.mouse.move(g!.x + g!.ux * 15, g!.y + g!.uy * 15, { steps: 5 });
  await page.mouse.up();
  const after = await edges(page, door);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/opening-ends-after.png` });
  expect(after.width).not.toBe(before.width);
  expect(Math.abs(after.start - before.start)).toBeLessThan(2);

  // Shift: the middle stays.
  const g2 = await grip(page, door, 'end');
  await page.keyboard.down('Shift');
  await page.mouse.move(g2!.x, g2!.y);
  await page.mouse.down();
  await page.mouse.move(g2!.x + g2!.ux * 15, g2!.y + g2!.uy * 15, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  const centred = await edges(page, door);
  expect(centred.width).toBeGreaterThan(after.width);
  expect(Math.abs(centred.centre - after.centre)).toBeLessThan(2);
});
