/**
 * Right-click on a wall sets a window in there, and "Byt mot…" turns it into a mirror on the
 * same wall, as wide as the window (BACKLOG planner-polish-after-import-2026-10-19 punkt 3–4).
 */
import { test, expect, type Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const SHOTS = process.env.RF_SHOTS;

/** Screen point at a wall's middle. */
const wallMiddle = (page: Page, id: string) =>
  page.evaluate((id) => {
    const d = window.__rfEditorDebug!;
    const w = d.getShapes().find((s) => s.id === id)!;
    const c = w.coordinates as { x1: number; y1: number; x2: number; y2: number };
    const v = d.getView();
    const box = document.querySelector('[data-testid="editor-v2-canvas"] canvas')!.getBoundingClientRect();
    return { x: box.left + ((c.x1 + c.x2) / 2) * v.zoom + v.panX, y: box.top + ((c.y1 + c.y2) / 2) * v.zoom + v.panY };
  }, id);

test('högerklick på en vägg sätter in ett fönster, och Byt mot gör det till en spegel', async ({ page }) => {
  await openDemoPlanner(page);
  // The longest wall with no opening on it.
  const wall = await page.evaluate(() => {
    const shapes = window.__rfEditorDebug!.getShapes();
    const busy = new Set(shapes.filter((s) => s.type === 'opening').map((s) => s.parentWallId));
    const len = (s: (typeof shapes)[number]) => {
      const c = s.coordinates as { x1: number; y1: number; x2: number; y2: number };
      return Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
    };
    return shapes.filter((s) => s.type === 'wall' && !busy.has(s.id)).sort((a, b) => len(b) - len(a))[0].id;
  });
  const at = await wallMiddle(page, wall);
  await page.mouse.click(at.x, at.y, { button: 'right' });
  // Sätt in › folds out on a click (fakta i raden, verb i menyn, 10 dec).
  await page.getByTestId('context-fold-insert').click();
  await page.getByTestId('context-insert-window').click();
  const window_ = await page.evaluate((wall) => window.__rfEditorDebug!.getShapes().find((s) => s.type === 'opening' && s.parentWallId === wall)?.id ?? null, wall);
  expect(window_).toBeTruthy();
  // The width field says what it is (blind review: an unlabelled number was missed until a drag).
  await expect(page.getByTestId('selection-toolbar')).toContainText('Bredd');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/wall-menu-window.png` });
  const width = await page.evaluate((id) => window.__rfEditorDebug!.getShapes().find((s) => s.id === id)!.metadata!.widthMM as number, window_!);

  await page.mouse.click(at.x, at.y, { button: 'right' });
  await page.getByTestId('context-swap').click();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/wall-menu-swap.png` });
  await page.getByTestId('context-swap-plumbing_mirror').click();
  const mirror = await page.evaluate((wall) => {
    const shapes = window.__rfEditorDebug!.getShapes();
    const m = shapes.find((s) => s.metadata?.unifiedObjectId === 'plumbing_mirror' && s.wallRelative?.wallId === wall);
    return { gone: !shapes.some((s) => s.type === 'opening' && s.parentWallId === wall), width: m?.wallRelative?.width ?? null };
  }, wall);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/wall-menu-mirror.png` });
  expect(mirror.gone).toBe(true);
  expect(mirror.width).toBe(width);
  // The row names what took the window's place.
  await expect(page.getByTestId('object-name')).toHaveText('Spegel');
});
