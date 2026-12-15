/**
 * Stairs and plan codes in the library (library-stairs-and-recurring-objects-2026-10-19):
 * a straight stair from the palette tells its steps in the panel ("15 steg à 180 mm"),
 * turns with the selection's own Rotera 90° and comes back with undo, like every other
 * object; the code SK typed in the search shows the pantry first.
 * Counts are deltas against the demo: the plan is emptied, the view pinned.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

// 3D needs WebGL: SwiftShader gives Playwright's Chrome a software one (as planner-3d.spec.ts).
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });

const stairs = (page: Page) =>
  page.evaluate(() =>
    window.__rfEditorDebug!.getShapes()
      .filter((s) => (s as { metadata?: { unifiedObjectId?: string } }).metadata?.unifiedObjectId === 'structure_stair_straight')
      .map((s) => ({ id: s.id, rotation: (s as { rotation?: number }).rotation ?? 0 })),
  );

test('en rak trappa från biblioteket: 15 steg à 180 mm, roteras och ångras som allt annat', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const before = (await stairs(page)).length;

  await page.getByTestId('tool-objects').click();
  await page.getByPlaceholder(/Sök objekt/).fill('trappa');
  await page.getByTitle('Rak trappa', { exact: true }).first().click();
  const canvas = page.getByTestId('editor-v2-canvas');
  const box = (await canvas.boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.5);
  await expect.poll(async () => (await stairs(page)).length).toBe(before + 1);
  const placed = (await stairs(page))[0];

  // Select it and open its details: the stair says how it walks.
  // A click right after Escape is now and then taken before the select tool is back: click until the row shows.
  await expect(async () => {
    await page.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.5);
    await expect(page.getByTestId("selection-toolbar")).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 15000 });
  await page.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.5);
  // Two quick clicks are a double-click and open the details themselves.
  const details = page.getByRole('button', { name: /Detaljer|Details/ }).first();
  if (await details.isVisible()) await details.click();
  await expect(page.getByRole('button', { name: /15 steg à 180 mm/ })).toBeVisible();
  await page.getByRole('button', { name: /15 steg à 180 mm/ }).click();
  await expect(page.getByTestId('object-stair-hint')).toContainText('Stegdjup 270 mm');
  await page.getByTestId('row-object-stair-hint').click();
  await expect(page.getByTestId('row-object-stair-hint-text')).toContainText('snittet');
  await page.getByTestId('row-object-stair-hint').click();

  // Carl 30 okt: shorter means fewer steps at the same going, and the panel offers the run that fits the storey.
  await page.evaluate((id) => {
    const s = window.__rfEditorDebug!.getShapes().find((x) => x.id === id) as unknown as { metadata: Record<string, unknown> };
    window.__rfEditorDebug!.execute('shape.update', { id, updates: { metadata: { ...s.metadata, customDepthMM: 2430 } } });
  }, placed.id);
  await expect(page.getByRole('button', { name: /9 steg à 300 mm/ })).toBeVisible();
  if (process.env.RF_SHOTS) await page.screenshot({ path: `${process.env.RF_SHOTS}/stair-short.png` });
  await page.getByTestId('object-stair-fit').click();
  await expect(page.getByRole('button', { name: /15 steg à 180 mm/ })).toBeVisible();
  await expect(page.getByTestId('object-stair-fit')).toHaveCount(0);

  // The selection's own Rotera 90°, then undo puts it back.
  const bar = page.getByTestId('selection-toolbar');
  const barBefore = await bar.boundingBox();
  await page.getByTitle('Rotera 90°').first().click();
  await expect.poll(async () => (((await stairs(page))[0].rotation - placed.rotation) + 360) % 360).toBe(90);
  // The row stays under the pointer (blind review: it jumped and the next click hit the kitchen).
  expect(await bar.boundingBox()).toEqual(barBefore);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(async () => (await stairs(page))[0].rotation).toBe(placed.rotation);
  expect((await stairs(page)).length).toBe(before + 1);
});

test.describe('L-trappan i hallen', () => {
  test.describe.configure({ timeout: 120_000 });

  test('L-trappa i hallen: längs rummet, inne i väggarna, 15 steg à 180 mm; byt sort till U, 3D visar vilplanet', async ({ page }) => {
    await openDemoPlanner(page, { blank: true });
    // A hall 6 m × 3 m, long side across the screen.
    const c = await page.evaluate(() => {
      const v = window.__rfEditorDebug!.getView();
      const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
      return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
    });
    await page.evaluate((c) => {
      window.__rfEditorDebug!.execute('wall.draw', {
        points: [{ x: c.x - 300, y: c.y - 150 }, { x: c.x + 300, y: c.y - 150 }, { x: c.x + 300, y: c.y + 150 }, { x: c.x - 300, y: c.y + 150 }, { x: c.x - 300, y: c.y - 150 }],
        thicknessMM: 120,
      });
    }, c);
    const naming = page.getByRole('dialog');
    await naming.getByPlaceholder(/Vardagsrum/).fill('Hall');
    await naming.getByRole('button', { name: 'Spara' }).click();
    await expect(naming).toBeHidden();

    // From the library, clicked near the top wall: it lands inside the walls.
    await page.getByTestId('tool-objects').click();
    await page.getByPlaceholder(/Sök objekt/).fill('trappa');
    await page.getByTitle('L-trappa, vilplan', { exact: true }).first().click();
    const at = await page.evaluate((c) => {
      const v = window.__rfEditorDebug!.getView();
      const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
      return { x: r.left + (c.x - 200) * v.zoom + v.panX, y: r.top + (c.y - 140) * v.zoom + v.panY };
    }, c);
    await page.mouse.move(at.x, at.y);
    await page.mouse.click(at.x, at.y);
    const placed = () =>
      page.evaluate(() => {
        const s = window.__rfEditorDebug!.getShapes().find((x) => /structure_stair/.test(String((x as { metadata?: { unifiedObjectId?: string } }).metadata?.unifiedObjectId ?? '')));
        const m = (s as { metadata?: Record<string, unknown> } | undefined)?.metadata;
        return s ? { id: s.id, def: m?.unifiedObjectId as string, x: m?.placementX as number, y: m?.placementY as number } : null;
      });
    await expect.poll(async () => (await placed())?.def).toBe('structure_stair_l_landing');
    const p = (await placed())!;
    // 2 750 × 2 750 mm = 275 world units: its top edge is at or below the hall's.
    expect(p.y - 137.5).toBeGreaterThanOrEqual(c.y - 150);

    await page.keyboard.press('Escape');
    await page.evaluate((id) => window.__rfEditorDebug!.getUi().setObjectDetailsId(id), p.id);
    await expect(page.getByRole('button', { name: /15 steg à 180 mm/ })).toBeVisible();
    await page.getByRole('button', { name: /15 steg à 180 mm/ }).click();
    await expect(page.getByTestId('object-stair-through-wall')).toHaveCount(0);

    // It does not fit as an L: make it a U.
    await page.getByTestId('object-stair-kind-structure_stair_u').click();
    await expect.poll(async () => (await placed())?.def).toBe('structure_stair_u');
    await expect(page.getByRole('button', { name: /15 steg à 180 mm/ })).toBeVisible();

    await page.evaluate(() => window.__rfEditorDebug!.getUi().setObjectDetailsId(null));
    await page.getByTestId('view-switch').click();
    await page.getByTestId('view-3d').click();
    await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 60000 });
    const stairIn3d = () =>
      page.evaluate((id) => (window as unknown as { __rf3dScene?: { stairOf: (id: string) => { form: string; landing: boolean; rail: number } | null } }).__rf3dScene?.stairOf(id) ?? null, p.id);
    await expect.poll(stairIn3d, { timeout: 20000 }).toEqual(expect.objectContaining({ form: 'u', landing: true }));
    expect((await stairIn3d())!.rail).toBeGreaterThan(2);
  });
});

test('sök på koden SK: skafferiet först', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  await page.getByTestId('tool-objects').click();
  const search = page.getByPlaceholder(/Sök objekt/);
  await search.fill('SK');
  // The library panel around the search field; its object tiles are the buttons with a title.
  const panel = search.locator('xpath=ancestor::div[contains(@class, "h-full")][1]');
  const first = panel.locator('button[title]').first();
  await expect(first).toHaveAttribute('title', 'Skafferi');
});
