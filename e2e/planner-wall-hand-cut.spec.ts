/**
 * Dela väggen här (beslut verktyg-och-objektmeny § 2): right-click a wall, the row cuts it where you clicked, the
 * piece clicked on is selected, "Se över ritningen" does not offer it back, and Ångra makes it one again.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const center = (page: Page) =>
  page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
const toPage = (page: Page, wx: number, wy: number) =>
  page.evaluate(({ wx, wy }) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + wx * v.zoom + v.panX, y: r.top + wy * v.zoom + v.panY };
  }, { wx, wy });
const walls = (page: Page) => page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall').map((s) => s.id));

test('dela väggen här: högerklick delar där man klickade, biten markeras, Ångra gör den hel', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await center(page);
  await page.evaluate((c) => window.__rfEditorDebug!.execute('wall.draw', { points: [{ x: c.x - 300, y: c.y }, { x: c.x + 300, y: c.y }] }), c);
  const [wall] = await walls(page);

  const p = await toPage(page, c.x + 150, c.y);
  await page.mouse.click(p.x, p.y, { button: 'right' });
  await page.getByTestId('context-split-wall').click();
  await expect.poll(() => walls(page).then((w) => w.length)).toBe(2);

  // Both pieces are marked as cut by hand, and the right piece, where the click was, is the one selected.
  const pieces = await page.evaluate(() =>
    window.__rfEditorDebug!.getShapes()
      .filter((s) => s.type === 'wall')
      .map((s) => {
        const co = s.coordinates as { x1: number; x2: number };
        return { id: s.id, x1: Math.min(co.x1, co.x2), cut: !!(s.metadata as { cutByHand?: boolean } | undefined)?.cutByHand };
      })
  );
  expect(pieces.every((w) => w.cut)).toBe(true);
  const right = [...pieces].sort((a, b) => b.x1 - a.x1)[0];
  expect(await page.evaluate(() => window.__rfEditorDebug!.getSelection())).toEqual([right.id]);

  await page.keyboard.press('Escape');
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => walls(page)).toEqual([wall]);
});
