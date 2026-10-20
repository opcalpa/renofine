import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

type Shape = { id: string; type: string; area?: number; parentWallId?: string; coordinates?: unknown; metadata?: Record<string, unknown> };
const shapes = (page: Page) => page.evaluate(() => (window.__rfEditorDebug!.getShapes() as unknown) as Shape[]);
const log = (label: string, v: unknown) => console.log(`AUDIT ${label} ${JSON.stringify(v)}`);
async function tap(page: Page, x: number, y: number) {
  await page.mouse.move(x - 5, y - 5); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(120);
}

test('claim 1b: undo/redo through the real UI path (naming card dismissed, select + Delete, Cmd+Z)', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = (await page.getByTestId('editor-v2-canvas').boundingBox())!;
  const X = c.x + 200, Y = c.y + 120, W = 400, H = 300;
  await page.keyboard.press('w');
  for (const [x, y] of [[X, Y], [X + W, Y], [X + W, Y + H], [X, Y + H], [X, Y]]) await tap(page, x, y);
  await page.waitForTimeout(600);
  const focusedBefore = await page.evaluate(() => `${document.activeElement?.tagName}#${(document.activeElement as HTMLElement)?.id}.${document.activeElement?.className}`.slice(0, 120));
  log('focus-after-draw', focusedBefore);
  // Try Cmd+Z right now, with the naming card up — does it undo?
  const n0 = (await shapes(page)).length;
  await page.keyboard.press('Meta+z');
  await page.waitForTimeout(300);
  const n1 = (await shapes(page)).length;
  log('undo-with-card-open', { before: n0, after: n1 });
  if (n1 !== n0) { await page.keyboard.press('Meta+Shift+z'); await page.waitForTimeout(300); }

  // Dismiss the card the way the golden test does: click the select tool.
  await page.getByTestId('tool-select').click();
  await page.waitForTimeout(300);
  let s = await shapes(page);
  const top = s.filter((x) => x.type === 'wall').find((w) => { const cc = w.coordinates as { y1: number; y2: number }; return Math.abs(cc.y1 - cc.y2) < 1 && cc.y1 < (Y - c.y) + 10; })!;
  // Door on the top wall via the UI: tool-opening → Dörr → click on the wall.
  await page.getByTestId('tool-opening').click();
  await page.getByRole('button', { name: 'Dörr', exact: true }).click();
  await tap(page, X + 150, Y);
  await page.waitForTimeout(300);
  s = await shapes(page);
  log('after-door-ui', s.filter((x) => x.type === 'opening').map((o) => ({ id: o.id, parent: o.parentWallId })));

  // Select the top wall by clicking it (away from the door), press Delete.
  await page.getByTestId('tool-select').click();
  await tap(page, X + 320, Y);
  await page.waitForTimeout(200);
  const sel = await page.evaluate(() => (window.__rfEditorDebug as unknown as { getSelection: () => string[] }).getSelection());
  log('selection', { sel, isTop: sel.includes(top.id) });
  const idsBefore = s.map((x) => x.id).sort();
  await page.keyboard.press('Delete');
  await page.waitForTimeout(500);
  s = await shapes(page);
  log('after-delete-ui', s.map((x) => ({ id: x.id, type: x.type, area: x.area, meta: x.metadata })));
  await page.screenshot({ path: 'results/01b-after-delete.png' });
  await page.keyboard.press('Meta+z');
  await page.waitForTimeout(500);
  s = await shapes(page);
  log('after-undo-ui', { sameIds: JSON.stringify(s.map((x) => x.id).sort()) === JSON.stringify(idsBefore), shapes: s.map((x) => ({ id: x.id, type: x.type, area: x.area, parent: x.parentWallId, meta: x.metadata })) });
  await page.screenshot({ path: 'results/01b-after-undo.png' });
  await page.keyboard.press('Meta+Shift+z');
  await page.waitForTimeout(500);
  s = await shapes(page);
  log('after-redo-ui', s.map((x) => ({ id: x.id, type: x.type })));

  // setLength undo: log wall coords, not just area.
  await page.keyboard.press('Meta+z'); await page.waitForTimeout(300);
  await page.evaluate((id) => window.__rfEditorDebug!.execute('wall.setLength', { id, lengthMM: 5000, anchor: 'start' }), top.id);
  await page.waitForTimeout(300);
  const afterLen = (await shapes(page)).find((x) => x.id === top.id)?.coordinates;
  await page.keyboard.press('Meta+z'); await page.waitForTimeout(300);
  const afterUndoLen = (await shapes(page)).find((x) => x.id === top.id)?.coordinates;
  log('setLength-undo', { afterLen, afterUndoLen });
});
