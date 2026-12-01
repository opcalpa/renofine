/**
 * Boards snap together (boards-snap-together-2026-11-30, Carl 30 nov: "skivor ... kan snappas mot varandra"): a shelf
 * a little too short, let go between two gables in the plan, is cut to fill the gap between their inner faces.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

type Shape = { id: string; metadata?: Record<string, unknown> };

test('ett hyllplan som släpps mellan två gavlar fyller ut mellan dem', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  await page.evaluate(() => window.__rfEditorDebug!.setView({ zoom: 1 }));
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom, ppm: window.__rfEditorDebug!.getScale().pixelsPerMm };
  });
  for (let i = 0; i < 3; i++) {
    await page.evaluate((c) => {
      const v = window.__rfEditorDebug!.getView();
      const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
      const rect = container.getBoundingClientRect();
      const dt = new DataTransfer();
      dt.setData('application/x-renofine-object', 'custom_box');
      const at = { clientX: rect.left + c.x * v.zoom + v.panX, clientY: rect.top + c.y * v.zoom + v.panY };
      for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
    }, c);
  }
  await page.keyboard.press('Escape');
  // Two gables 18 × 400 × 2000, their inner faces 800 mm apart; a shelf 770 × 380 × 18 at 400 mm, beside them.
  const ids = await page.evaluate((c) => {
    const d = window.__rfEditorDebug!;
    const boards = (d.getShapes() as unknown as Shape[]).filter((s) => s.metadata?.unifiedObjectId === 'custom_box');
    const set = (b: Shape, w: number, dep: number, h: number, bottom: number, xMM: number, yMM: number) => {
      d.execute('shape.update', { id: b.id, updates: { metadata: { ...b.metadata, customWidthMM: w, customDepthMM: dep, elevationHeight: h, elevationBottom: bottom } } });
      d.execute('object.moveTo', { id: b.id, center: { x: c.x + xMM * c.ppm, y: c.y + yMM * c.ppm }, rotation: 0 });
    };
    set(boards[0], 18, 400, 2000, 0, -409, 0);
    set(boards[1], 18, 400, 2000, 0, 409, 0);
    set(boards[2], 770, 380, 18, 400, 0, 900);
    d.select([]);
    return { left: boards[0].id, right: boards[1].id, shelf: boards[2].id };
  }, c);

  const width = () => page.evaluate((id) => ((window.__rfEditorDebug!.getShapes() as unknown as Shape[]).find((s) => s.id === id)!.metadata?.customWidthMM as number), ids.shelf);
  expect(await width()).toBe(770);
  const screen = (xMM: number, yMM: number) => page.evaluate(([c, xMM, yMM]) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: r.left + (c.x + xMM * c.ppm) * v.zoom + v.panX, y: r.top + (c.y + yMM * c.ppm) * v.zoom + v.panY };
  }, [c, xMM, yMM] as const);
  // Grab the shelf and let it go 12 mm off the left gable's face.
  const from = await screen(0, 900);
  const to = await screen(-388 + 385 + 12, 0);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 15 });
  await page.mouse.up();
  await expect.poll(width).toBe(800);
  const centre = await page.evaluate(([id, c]) => {
    const s = (window.__rfEditorDebug!.getShapes() as unknown as Shape[]).find((x) => x.id === id)!;
    return Math.round(((s.metadata!.placementX as number) - c.x) / c.ppm);
  }, [ids.shelf, c] as const);
  expect(Math.abs(centre)).toBeLessThanOrEqual(1);
  // One undo takes the move and the cut back together.
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(width).toBe(770);
});
