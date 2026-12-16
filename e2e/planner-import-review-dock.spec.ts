/**
 * Granskningen vid import som dockad panel (import-review-dock-one-diff-at-a-time, Carl 22 okt): a folder
 * with the plan, a floor sheet and a sheet of two wall views. Every question stands in ONE panel at the
 * left edge, never a modal; the queue says where in the folder you are; the wall a view fits lights up
 * centred to the right of the panel; → pages to the next view; the wall view opens INSIDE the flow with
 * the panel still there; the length question shows both lengths and how to measure it yourself.
 *
 * Fixtures: vektorplan-grund.pdf (the plan), vektorplan-tre-rum.pdf (the same plan with floors),
 * vaggvy-kok-tva-vyer.pdf (two kitchen views on one sheet: 3 500 and 2 000 mm). Runs as a guest on the demo.
 */
import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { openDemoPlanner } from './lib/demoPlanner';

const SHOTS = process.env.SHOTS_DIR;

/** Where the wall the dock shows lies on screen, px. */
async function wallOnScreen(page: Page, wallId: string) {
  return page.evaluate((id) => {
    const dbg = window.__rfEditorDebug as unknown as {
      getShapes: () => { id: string; coordinates: { x1: number; y1: number; x2: number; y2: number } }[];
      getView: () => { zoom: number; panX: number; panY: number };
    };
    const wall = dbg.getShapes().find((s) => s.id === id)!;
    const v = dbg.getView();
    const canvas = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    const x = canvas.left + ((wall.coordinates.x1 + wall.coordinates.x2) / 2) * v.zoom + v.panX;
    const y = canvas.top + ((wall.coordinates.y1 + wall.coordinates.y2) / 2) * v.zoom + v.panY;
    return { x, y, canvasRight: canvas.right, canvasBottom: canvas.bottom };
  }, wallId);
}

test('a folder: the questions stand in one panel at the left, the wall in question centred beside it, one view at a time, the wall view inside the flow', async ({ page }) => {
  test.setTimeout(240000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openDemoPlanner(page, { blank: true });
  await page.getByTestId('tool-import-drawing').click();
  await page.getByTestId('underlay-picker-file').setInputFiles([
    { name: 'vektorplan-grund.pdf', mimeType: 'application/pdf', buffer: readFileSync('e2e/fixtures/vektorplan-grund.pdf') },
    { name: 'vektorplan-tre-rum.pdf', mimeType: 'application/pdf', buffer: readFileSync('e2e/fixtures/vektorplan-tre-rum.pdf') },
    { name: 'Kitchen.pdf', mimeType: 'application/pdf', buffer: readFileSync('e2e/fixtures/vaggvy-kok-tva-vyer.pdf') },
  ]);
  // The folder's list before anything is laid in may stay a dialog; it is a choice before anything shows.
  const folder = page.getByTestId('folder-import-dialog');
  await expect(folder.getByTestId('folder-import-sheet')).toHaveCount(3, { timeout: 60000 });
  await page.getByTestId('folder-import-start').click();

  // Sheet 1: the plan, in the panel at the left edge; the two sheets after it wait, grey, in the queue.
  const dock = page.getByTestId('vector-import-dialog');
  await expect(dock.getByTestId('vector-import-suggestion')).toContainText('rum', { timeout: 30000 });
  await expect(page.getByTestId('import-dock-where')).toHaveText(/Blad 1 av 3/i);
  await expect(page.getByTestId('import-dock-waiting')).toHaveCount(2);
  const box = (await dock.boundingBox())!;
  expect(box.x).toBeLessThanOrEqual(1);
  expect(box.width).toBeGreaterThan(280);
  expect(box.width).toBeLessThan(400);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await dock.getByTestId('vector-import-confirm').click();

  // Sheet 2 (the floor sheet) and then the wall views, whichever order the folder chose.
  const views = page.getByTestId('elevation-sheet-view');
  for (let i = 0; i < 2 && !(await views.isVisible().catch(() => false)); i++) {
    const confirm = dock.getByTestId('vector-import-confirm');
    await expect(confirm.or(views)).toBeVisible({ timeout: 30000 });
    if (await confirm.isVisible()) await confirm.click();
  }
  await expect(views).toBeVisible({ timeout: 30000 });
  await expect(page.getByTestId('import-dock-sheet')).toContainText('Kitchen');
  await expect(page.getByTestId('import-dock-sheet')).toContainText('Vy 1 av 2');
  await expect(page.getByTestId('import-dock-pager-count')).toHaveText('1 av 2');
  // No modal over the plan while a wall is asked about.
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // The view's wall stands to the right of the panel, inside the canvas.
  const dockRight = (await dock.boundingBox())!.x + (await dock.boundingBox())!.width;
  const first = await views.getAttribute('data-wall-id');
  expect(first).toBeTruthy();
  const at = await wallOnScreen(page, first!);
  expect(at.x).toBeGreaterThan(dockRight);
  expect(at.x).toBeLessThan(at.canvasRight);
  expect(at.y).toBeLessThan(at.canvasBottom);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/D2-e2e-vy1.png` });

  // → goes to the next view, and its wall is the one framed now; ← back.
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('import-dock-pager-count')).toHaveText('2 av 2');
  // View 2 (2 000) is no wall's width within 15 %: the dock asks which wall instead of suggesting one (609d1e39),
  // and the person picks the hall's 1 800 wall from the list, the way a first-time user answers the question.
  if (!(await views.getAttribute('data-wall-id'))) {
    await views.getByTestId('elevation-sheet-candidate').filter({ hasText: '1 800' }).first().getByRole('button').click();
  }
  await expect(views).not.toHaveAttribute('data-wall-id', '');
  const second = await views.getAttribute('data-wall-id');
  expect(second).not.toBe(first);
  const at2 = await wallOnScreen(page, second!);
  expect(at2.x).toBeGreaterThan(dockRight);
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByTestId('import-dock-pager-count')).toHaveText('1 av 2');

  // Öppna väggen: the wall view opens with the panel still at the left, saying where in the import you are.
  await page.evaluate(() => { (window as unknown as { __keepDbg: unknown }).__keepDbg = window.__rfEditorDebug; });
  await page.getByTestId('elevation-sheet-open').click();
  const wallDock = page.getByTestId('elevation-import-dialog');
  await expect(wallDock.getByTestId('elevation-import-views')).toBeVisible({ timeout: 30000 });
  await expect(wallDock.getByTestId('import-dock-sheet')).toContainText('Vy 1 av 2');
  await expect(wallDock.getByTestId('import-dock-continue')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect((await wallDock.boundingBox())!.x).toBeLessThanOrEqual(1);
  await wallDock.getByTestId('elevation-import-apply').click();

  // Laid on: the panel goes on to view 2 inside the wall view, without going back to the plan.
  const next = page.getByTestId('wall-views-dock');
  await expect(next.getByTestId('import-dock-sheet')).toContainText('Vy 2 av 2');
  await next.getByTestId('elevation-sheet-open').click();

  // View 1 made the kitchen 3 500 deep, and the wall it stands on went along (6d2cce87), so the hall's 1 800 is 2 300 now.
  // View 2 draws that wall 2 000 long: the length question, both said, and how to check on site.
  const question = wallDock.getByTestId('elevation-length-question');
  await expect(question).toBeVisible({ timeout: 30000 });
  await expect(wallDock.getByTestId('import-dock-title')).toContainText('Väggvyn säger 2 000, planen 2 300');
  const check = wallDock.getByTestId('elevation-length-check');
  await expect(check).toContainText('mät väggen från hörn till hörn vid golvet');
  await expect(check).toContainText('skiljer 300 mm');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/D2-e2e-krock.png` });
  await wallDock.getByTestId('elevation-length-measured').click();
  await expect(wallDock.getByTestId('elevation-length-typed')).toBeFocused();
  // The footer's buttons are on screen, not clipped below the panel.
  const apply = (await wallDock.getByTestId('elevation-import-apply').boundingBox())!;
  expect(apply.y + apply.height).toBeLessThanOrEqual(900);

  // Skip it: the sheet is done, and the panel says so with the way on.
  await wallDock.getByTestId('elevation-import-skip').click();
  await expect(next.getByTestId('elevation-sheet-title')).toContainText('klara');
  await expect(next.getByTestId('elevation-sheet-outcomes')).toContainText('Vy 1 ligger på');
  await next.getByTestId('import-dock-continue-primary').click();
  // Back on the plan, where the folder goes on (the floor sheet, if it came after the views).
  await expect(page.locator('[data-elevation-objects]')).toBeHidden({ timeout: 10000 });
  await expect(page.getByTestId('elevation-sheet-view')).toBeHidden();
});
