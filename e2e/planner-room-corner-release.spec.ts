/**
 * A room that follows its walls has corner grips too: a click on one changes nothing, a drag lets the
 * room go to a shape of its own and moves the corner (BACKLOG planner-polish-after-import-2026-10-19 punkt 6).
 */
import { test, expect, type Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const SHOTS = process.env.RF_SHOTS;

const corner = (page: Page, id: string) =>
  page.evaluate((id) => {
    type N = { getAbsolutePosition: () => { x: number; y: number } };
    const stage = (window as unknown as { Konva: { stages: { findOne: (s: string) => N | undefined; container: () => HTMLElement }[] } }).Konva.stages[0];
    const node = stage.findOne(`.roomvertex:${id}:0`);
    if (!node) return null;
    const p = node.getAbsolutePosition();
    const box = stage.container().getBoundingClientRect();
    return { x: box.left + p.x, y: box.top + p.y };
  }, id);

const room = (page: Page, id: string) =>
  page.evaluate((id) => {
    const r = window.__rfEditorDebug!.getShapes().find((s) => s.id === id)!;
    return { manual: !!r.metadata?.manualShape, first: (r.coordinates as { points: { x: number; y: number }[] }).points[0] };
  }, id);

test('ett drag i hörnet på ett rum som följer väggarna ger rummet egen form', async ({ page }) => {
  await openDemoPlanner(page);
  const id = await page.evaluate(() => window.__rfEditorDebug!.getShapes().find((s) => s.type === 'room' && s.name === 'Kök')!.id);
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), id);
  const at = await corner(page, id);
  expect(at).toBeTruthy();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/room-corner-grips.png` });

  await page.mouse.click(at!.x, at!.y);
  expect((await room(page, id)).manual).toBe(false);

  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), id);
  const before = await room(page, id);
  await page.mouse.move(at!.x, at!.y);
  await page.mouse.down();
  await page.mouse.move(at!.x + 30, at!.y + 30, { steps: 6 });
  await page.mouse.up();
  const after = await room(page, id);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/room-corner-dragged.png` });
  expect(after.manual).toBe(true);
  expect(Math.hypot(after.first.x - before.first.x, after.first.y - before.first.y)).toBeGreaterThan(1);
  await expect(page.getByText('Rummet följer inte väggarna längre', { exact: false })).toBeVisible();

  // One undo takes both back: the corner and the release.
  await page.keyboard.press('Meta+z');
  await expect.poll(async () => (await room(page, id)).manual).toBe(false);
});
