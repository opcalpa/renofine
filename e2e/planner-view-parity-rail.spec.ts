/**
 * The view is an angle, not a tool (beslut-fable-2026-11-30 § 4, view-parity-plan-wall-3d-2026-11-30): the plan's
 * rail stands in 3D and in the wall view too. Rum there takes you to the plan with the tool in hand, a line says why
 * with the way back, and Esc puts the tool down without changing the view. Objekt stays where you are, and since
 * beslut 3 dec so does Vägg in 3D: it draws on the floor there (e2e/planner-3d-wall-top.spec.ts).
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ locale: 'sv-SE' });
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.use({ viewport: { width: 1400, height: 900 } });

const tool = (page: Page) => page.evaluate(() => window.__rfEditorDebug?.getTool() ?? null);

async function room(page: Page) {
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - 250, y: c.y - 200 }, { x: c.x + 250, y: c.y - 200 }, { x: c.x + 250, y: c.y + 200 }, { x: c.x - 250, y: c.y + 200 }, { x: c.x - 250, y: c.y - 200 }],
      thicknessMM: 120,
    });
  }, c);
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Kök');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();
  return c;
}

test('Vägg ritar i 3D, Rum i 3D tar dig till planen med verktyget i handen, och tillbaka', async ({ page }) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await room(page);
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  const rail = page.getByTestId('editor-v2-toolbar');
  await expect(rail).toBeVisible();
  // The same rail as the plan: the same buttons in the same order.
  await expect(rail.getByRole('button')).toHaveCount(12);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/rail-3d.png` });
  // Objekt stays in 3D.
  await page.getByTestId('tool-objects').click();
  await page.keyboard.type('matta');
  await expect(page.getByText('Matta', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('editor-v2-canvas')).toHaveCount(0);

  // Vägg stays in 3D: it draws on the floor, and Esc puts it down.
  await page.getByTestId('tool-wall').click();
  await expect(page.getByTestId('3d-wall-draw-hint')).toBeVisible();
  // The hint stands outside the scene and shows a frame before the tool inside it listens: an Esc that early does
  // nothing (the tool in hand keeps the scene's own Esc away), so press until it is put down.
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('3d-wall-draw-hint')).toBeHidden({ timeout: 1000 });
  }).toPass({ timeout: 15000 });
  await expect(page.getByTestId('editor-v2-canvas')).toHaveCount(0);

  await page.getByTestId('tool-room').click();
  await expect(page.getByTestId('editor-v2-canvas')).toBeVisible();
  await expect.poll(() => tool(page)).toBe('room');
  const bar = page.getByTestId('plan-return-bar');
  await expect(bar).toContainText('Rum ritas uppifrån');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/rail-plan-bar.png` });
  // Esc puts the tool down and stays on the plan; the way back stays until the next click.
  await page.keyboard.press('Escape');
  await expect.poll(() => tool(page)).toBe('select');
  await expect(page.getByTestId('editor-v2-canvas')).toBeVisible();
  await expect(bar).toBeVisible();
  await page.getByTestId('plan-return-back').click();
  await expect(page.getByTestId('editor-v2-canvas')).toHaveCount(0);
  await expect(page.getByTestId('tool-objects')).toBeVisible();
  expect(errors).toEqual([]);
});

test('Rum i väggvyn tar dig till planen och tillbaka till samma väggvy', async ({ page }) => {
  test.setTimeout(120000);
  const c = await room(page);
  const onWall = await page.evaluate((c) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + (c.x + 100) * v.zoom + v.panX, y: r.top + (c.y + 200) * v.zoom + v.panY };
  }, c);
  await page.mouse.dblclick(onWall.x, onWall.y);
  await page.getByTestId('wall-details-show-elevation').click();
  const wallView = page.locator('[data-elevation-objects]');
  await expect(wallView).toBeVisible();
  await expect(page.getByTestId('editor-v2-toolbar')).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/rail-wall.png` });

  await page.getByTestId('tool-room').click();
  await expect(page.getByTestId('editor-v2-canvas')).toBeVisible();
  await expect.poll(() => tool(page)).toBe('room');
  await expect(page.getByTestId('plan-return-bar')).toContainText('Rum ritas uppifrån');
  await page.getByTestId('plan-return-back').click();
  await expect(wallView).toBeVisible();
  await expect(page.getByTestId('plan-return-bar')).toHaveCount(0);
});
