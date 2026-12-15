import { test, expect, type Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

/**
 * The planner's three views, always visible: Plan · Vägg · 3D (Carl 2026-10-21).
 * "Vägg" opens the selected room's first wall, the selected wall, or the wall
 * last shown; with nothing to point at it says so and stays on the plan.
 */
test.use({ viewport: { width: 1400, height: 900 } });

type Shape = { id: string; type: string; name?: string };
const debug = (page: Page) => page.evaluate(() => (window.__rfEditorDebug as unknown as { getShapes: () => Shape[] }).getShapes());
const select = (page: Page, ids: string[]) =>
  page.evaluate((i) => (window.__rfEditorDebug as unknown as { select: (ids: string[]) => void }).select(i), ids);

const wallView = (page: Page) => page.locator('[data-elevation-objects]');
const VIEW_OF: Record<string, string> = { 'view-plan': 'floor', 'view-wall': 'elevation', 'view-3d': '3d', 'view-walk': 'walk' };
const pressed = (page: Page, id: string) => expect(page.getByTestId('view-switch')).toHaveAttribute('data-view', VIEW_OF[id]);

test('Vägg opens the selected room, the back arrow returns, and Vägg remembers the wall', async ({ page }) => {
  await openDemoPlanner(page);
  // One button shows the view you are in; it opens the four.
  await expect(page.getByTestId('view-switch')).toContainText('Plan');
  await page.getByTestId('view-switch').click();
  await expect(page.getByTestId('view-plan')).toContainText('Plan');
  await expect(page.getByTestId('view-wall')).toContainText('Vägg');
  await expect(page.getByTestId('view-3d')).toContainText('3D');
  await expect(page.getByTestId('view-walk')).toContainText('Gå');
  await page.keyboard.press('Escape');
  await pressed(page, 'view-plan');

  const room = (await debug(page)).find((s) => s.type === 'room')!;
  await select(page, [room.id]);
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-wall').click();
  await expect(wallView(page)).toBeVisible({ timeout: 10000 });
  await pressed(page, 'view-wall');

  // The wall view is its own full-screen sheet; its back arrow returns to the plan.
  await wallView(page).getByRole('button', { name: 'Planritning', exact: true }).click();
  await expect(wallView(page)).toHaveCount(0);
  await pressed(page, 'view-plan');

  // Nothing selected now: the wall last shown comes back.
  await select(page, []);
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-wall').click();
  await expect(wallView(page)).toBeVisible({ timeout: 10000 });

  await wallView(page).getByRole('button', { name: 'Planritning', exact: true }).click();
  await expect(wallView(page)).toHaveCount(0);
  await pressed(page, 'view-plan');

  // 3D is one press away, and Plan returns from it.
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await pressed(page, 'view-3d');
  // The 3D surface (or, without WebGL, its notice) stands before the switch is opened again.
  await expect(page.getByTestId('three-d-unavailable').or(page.locator('canvas').last())).toBeVisible({ timeout: 30000 });
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-plan').click();
  await pressed(page, 'view-plan');
});

test('Vägg with nothing selected and no wall shown yet stays on the plan and says what to do', async ({ page }) => {
  await openDemoPlanner(page);
  await select(page, []);
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-wall').click();
  await expect(page.getByText('Peka på ett rum eller en vägg i planen först')).toBeVisible();
  await expect(wallView(page)).toHaveCount(0);
  await pressed(page, 'view-plan');
});

test('Vägg on a selected wall opens that wall', async ({ page }) => {
  await openDemoPlanner(page);
  const wall = (await debug(page)).find((s) => s.type === 'wall')!;
  await select(page, [wall.id]);
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-wall').click();
  await expect(wallView(page)).toBeVisible({ timeout: 10000 });
  await pressed(page, 'view-wall');
});

test('Vägg on the kitchen opens the wall with the kitchen run, not an empty wall', async ({ page }) => {
  await openDemoPlanner(page);
  const kitchen = (await debug(page)).find((s) => s.type === 'room' && /kök/i.test(s.name ?? ''))!;
  await select(page, [kitchen.id]);
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-wall').click();
  await expect(wallView(page)).toBeVisible({ timeout: 10000 });
  expect(Number(await wallView(page).getAttribute('data-elevation-objects'))).toBeGreaterThan(0);
});

test('the wall view keeps Plan · Vägg · 3D in the top bar: 3D in one press, Plan comes back with the wall you looked at marked', async ({ page }) => {
  await openDemoPlanner(page);
  const kitchen = (await debug(page)).find((s) => s.type === 'room' && /kök/i.test(s.name ?? ''))!;
  await select(page, [kitchen.id]);
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-wall').click();
  await expect(wallView(page)).toBeVisible({ timeout: 10000 });
  await pressed(page, 'view-wall');
  if (process.env.RF_SHOTS) await page.screenshot({ path: `${process.env.RF_SHOTS}/C-4-vaggvy-vyvaljare-efter.png` });

  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect(wallView(page)).toHaveCount(0);
  await pressed(page, 'view-3d');

  // Back to the plan, nothing marked, into the wall last shown, and Plan from the top bar:
  // the wall you looked at comes back marked.
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-plan').click();
  await select(page, []);
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-wall').click();
  await expect(wallView(page)).toBeVisible({ timeout: 10000 });
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-plan').click();
  await expect(wallView(page)).toHaveCount(0);
  await pressed(page, 'view-plan');
  const marked = await page.evaluate(() => (window.__rfEditorDebug as unknown as { getSelection: () => string[] }).getSelection());
  expect(marked).toHaveLength(1);
  expect((await debug(page)).find((s) => s.id === marked[0])?.type).toBe('wall');
});
