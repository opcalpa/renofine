/**
 * An outer wall made thicker grows outwards: the kitchen keeps its floor (BACKLOG planner-polish-after-import-2026-10-19 punkt 8).
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const SHOTS = process.env.RF_SHOTS;

test('en tjockare yttervägg växer utåt och rummet behåller sin yta', async ({ page }) => {
  await openDemoPlanner(page);
  const before = await page.evaluate(() => {
    const d = window.__rfEditorDebug!;
    const shapes = d.getShapes();
    const kitchen = shapes.find((s) => s.type === 'room' && s.name === 'Kök')!;
    const pts = (kitchen.coordinates as { points: { x: number; y: number }[] }).points;
    const top = Math.min(...pts.map((p) => p.y));
    // The outer wall above the kitchen: horizontal, the highest one.
    const wall = shapes
      .filter((s) => s.type === 'wall')
      .map((s) => ({ s, c: s.coordinates as { x1: number; y1: number; x2: number; y2: number } }))
      .filter(({ c }) => Math.abs(c.y1 - c.y2) < 0.01 && c.y1 < top)
      .sort((a, b) => a.c.y1 - b.c.y1)[0];
    return { kitchen: kitchen.id, top, area: kitchen.area, wall: wall.s.id, thickness: wall.s.thicknessMM ?? 100, y: wall.c.y1 };
  });
  await page.evaluate(({ wall, t }) => window.__rfEditorDebug!.execute('wall.setThickness', { ids: [wall], thicknessMM: t }), { wall: before.wall, t: before.thickness + 200 });
  const after = await page.evaluate(({ kitchen, wall }) => {
    const shapes = window.__rfEditorDebug!.getShapes();
    const k = shapes.find((s) => s.id === kitchen)!;
    const w = shapes.find((s) => s.id === wall)!;
    return { top: Math.min(...(k.coordinates as { points: { y: number }[] }).points.map((p) => p.y)), area: k.area, y: (w.coordinates as { y1: number }).y1 };
  }, before);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/wall-thickness-side.png` });
  expect(after.area).toBe(before.area);
  expect(Math.abs(after.top - before.top)).toBeLessThan(0.5);
  expect(after.y).toBeLessThan(before.y);
});
