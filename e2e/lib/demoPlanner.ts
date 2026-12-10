/**
 * Opening the demo planner, once, correctly.
 *
 * Three spec files each had their own copy of this, and all three shared the
 * same defect: they "dismissed" the demo guide with
 * `isVisible({ timeout: 5000 })`. Playwright's own types say that option is
 * ignored — isVisible returns immediately and never waits. The guide mounts a
 * moment later, its `fixed inset-0 z-50` backdrop swallows every click, and
 * 28 tests died looking like broken selectors for weeks.
 *
 * The rule this encodes: to WAIT for something, use waitFor/expect. isVisible
 * is a question about right now, not an instruction to be patient.
 */
import { expect, Page } from '@playwright/test';

interface EditorDebug {
  getShapes: () => Array<{ id: string; type: string; area?: number }>;
  execute: (name: string, params: Record<string, unknown>) => unknown;
  setView: (v: { zoom?: number; panX?: number; panY?: number }) => void;
  getSelection?: () => string[];
  select?: (ids: string[]) => void;
}

declare global {
  interface Window {
    __rfEditorDebug?: EditorDebug;
  }
}

/** Dismiss the demo page guide, waiting for it properly. */
export async function dismissDemoGuide(page: Page): Promise<void> {
  const guide = page.getByRole('alertdialog');
  const appeared = await guide
    .waitFor({ state: 'visible', timeout: 8000 })
    .then(() => true)
    .catch(() => false);
  if (!appeared) return;
  await guide.getByRole('button', { name: 'OK' }).click();
  await guide.waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {});
}

/**
 * Empty the plan so a test draws on a blank canvas.
 *
 * The demo ships a furnished flat, and most editor tests were written before
 * it did: they place a door on "the wall", or close a loop and expect "the
 * room". With the demo's own geometry present, snapping grabs the seed's walls
 * and the test measures the demo instead of the editor.
 *
 * Safe: the demo never persists anything (guests own no project — see
 * demo-planner-save.spec.ts), so this touches nothing beyond the tab.
 */
export async function clearPlan(page: Page): Promise<void> {
  // NOT via select-all + Delete: the demo's rooms are linked to room entities,
  // so the delete command correctly stops and asks "drawing + room, or drawing
  // only?". That guard is the product working; answering a dialog is not this
  // helper's job. The dev-only debug handle runs the same command with the
  // choice already made.
  await page.evaluate(() => {
    const dbg = window.__rfEditorDebug;
    if (!dbg) return;
    const ids = dbg.getShapes().map((s) => s.id);
    if (ids.length > 0) dbg.execute('shape.delete', { ids, confirmed: true });
  });
  await page
    .waitForFunction(() => (window.__rfEditorDebug?.getShapes().length ?? 0) === 0, undefined, {
      timeout: 10000,
    })
    .catch(() => {});
}

/**
 * Put the camera where the geometry tests assume it is.
 *
 * They click screen pixels and assert millimetres — "400 px across = 4 m" —
 * which is only true at zoom 1 with no pan. Loading the demo's plan fits the
 * view to its content, so those tests silently started measuring the camera.
 * At zoom 1 / pan 0, one screen pixel is one world unit again.
 */
export async function pinView(page: Page): Promise<void> {
  await page.evaluate(() => window.__rfEditorDebug?.setView({ zoom: 1, panX: 0, panY: 0 }));
  await page.waitForTimeout(100);
}

export async function openDemoPlanner(page: Page, opts: { blank?: boolean } = {}): Promise<void> {
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'sv'));
  // The demo's page guide can open late, after the waits below (6 dec: over the naming dialog in every 3D and wall-view
  // test, where its OK cannot be clicked). These tests are about the editor: every tab's guide counts as seen.
  await page.addInitScript(() => {
    const tabs = ['overview', 'spaceplanner', 'tasks', 'planning', 'purchases', 'budget', 'files', 'team', 'sharing', 'chat', 'inspections', 'table', 'timetracking'];
    sessionStorage.setItem('demo-page-guide-seen', JSON.stringify(['homeowner', 'contractor'].flatMap((r) => tabs.map((t) => `${r}-${t}`))));
  });
  await page.goto('/');
  await page.getByTestId('landing-open-demo').locator('visible=true').first().click();
  await page.waitForURL(/\/projects\//);
  // The URL is the stable contract — these tests are about the editor, not
  // about how the navigation happens to be worded this month.
  await page.goto(`${new URL(page.url()).pathname}?tab=spaceplanner&subtab=floorplan`);
  await expect(page.getByTestId('editor-v2-canvas')).toBeVisible({ timeout: 15000 });
  await page.waitForFunction(() => !!window.__rfEditorDebug);
  await waitForDemoPlan(page);
  // The legend stands open beside the plan and grows with the demo's floors (four rows since 4 nov); these tests
  // click fixed canvas points, so it is folded away instead of catching the first click.
  const legendToggle = page.getByTestId('legend-dock-toggle');
  if ((await legendToggle.count()) > 0 && (await legendToggle.getAttribute('aria-expanded')) === 'true') {
    await legendToggle.click();
  }
  if (opts.blank) {
    await clearPlan(page);
    await pinView(page);
  }
}

/**
 * The demo ships its own floor plan (walls, rooms, openings) and it hydrates
 * asynchronously. Assertions that count shapes must start after it lands, or
 * they race a moving baseline.
 */
export async function waitForDemoPlan(page: Page): Promise<void> {
  await page
    .waitForFunction(() => (window.__rfEditorDebug?.getShapes().length ?? 0) > 0, undefined, {
      timeout: 15000,
    })
    .catch(() => {});
}

/** How many shapes of a type the plan holds right now. */
export function countShapes(page: Page, type: string): Promise<number> {
  return page.evaluate(
    (t) => (window.__rfEditorDebug?.getShapes() ?? []).filter((s) => s.type === t).length,
    type
  );
}

/** The shape ids of a type, for finding what a gesture ADDED. */
export function shapeIds(page: Page, type: string): Promise<string[]> {
  return page.evaluate(
    (t) => (window.__rfEditorDebug?.getShapes() ?? []).filter((s) => s.type === t).map((s) => s.id),
    type
  );
}

/**
 * The selection row's ⋯, which is the right-click menu (fakta i raden, verb i menyn, 10 dec). `fold` opens a level
 * under it first: Mer, Bygg och ordna, Sätt in, or Markera.
 */
export async function openSelectionMore(page: Page, fold?: 'more' | 'build' | 'insert' | 'select'): Promise<void> {
  const menu = page.getByTestId('selection-more-menu');
  if (!(await menu.isVisible())) {
    await page.getByTestId('selection-toolbar').getByTestId('selection-more').click();
    await expect(menu).toBeVisible();
  }
  if (!fold) return;
  const opener = menu.getByTestId(fold === 'select' ? 'context-sub-select' : `context-fold-${fold}`);
  if ((await opener.getAttribute('aria-expanded')) !== 'true') await opener.click();
}

/** The rooms' "Namnge rummet" questions, answered with Behåll until none is left (they can come late and take the focus). */
export async function answerNaming(page: Page): Promise<void> {
  const naming = page.getByRole('dialog').filter({ hasText: 'Namnge rummet' });
  await naming.waitFor({ timeout: 2500 }).catch(() => {});
  await expect
    .poll(async () => {
      if (!(await naming.isVisible())) return true;
      await naming.getByRole('button', { name: /Hoppa över|Behåll/ }).first().click().catch(() => {});
      return false;
    }, { timeout: 8000, intervals: [600] })
    .toBe(true);
}

/** openDemoPlanner folds the legend away; a test that reads it opens it again, as a person would. */
export async function openLegend(page: Page): Promise<void> {
  const toggle = page.getByTestId('legend-dock-toggle');
  await expect(toggle).toBeVisible();
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
}
