/**
 * "Hämta kakel och skåp från en ritning": an architect's wall view laid onto
 * the wall that is open in the wall view.
 *
 * The plan comes from the vector import's fixture (SOVRUM's north wall is
 * 3 500 mm inside); the wall view from evals/fixtures/make-elevation-pdf.mjs:
 * one kitchen elevation 3 500 mm wide at 1:20 with four 600 mm base cabinets
 * (80–880), four wall cabinets (1 500–2 300), a worktop, and tiles at one end
 * only (a kitchen's splash end, not a wet room: no band, no mirrors).
 * Runs as a guest on the demo; nothing is stored.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';
import { clickWallAboveSovrum } from './lib/sovrumWall';

interface Shape {
  id: string;
  type: string;
  coordinates: { x1?: number; y1?: number; x2?: number; y2?: number };
  wallRelative?: { wallId: string; elevationBottom: number; height: number; width: number };
  sides?: { front?: { lower?: unknown }; back?: { lower?: unknown } };
  metadata?: { unifiedObjectId?: string; source?: string };
}

const shapes = (page: import('@playwright/test').Page) =>
  page.evaluate(() => (window.__rfEditorDebug?.getShapes() ?? []) as unknown as Shape[]);

test('a kitchen elevation puts its cabinets on the open wall at their drawn size, and one Ångra takes them away', async ({ page }) => {
  test.setTimeout(120000);
  await openDemoPlanner(page, { blank: true });
  await page.getByTestId('tool-import-drawing').click();
  await expect(page.getByTestId('underlay-picker')).toBeVisible({ timeout: 15000 });
  await page.getByTestId('underlay-picker-file').setInputFiles('e2e/fixtures/vektorplan-tre-rum.pdf');
  await expect(page.getByTestId('vector-import-suggestion')).toContainText('1:50', { timeout: 30000 });
  await page.getByTestId('vector-import-confirm').click();
  await expect(page.getByTestId('vector-import-dialog')).toBeHidden({ timeout: 15000 });

  // SOVRUM's north wall: the topmost horizontal wall on the left.
  const wallId = await page.evaluate(() => {
    const walls = (window.__rfEditorDebug?.getShapes() ?? []).filter((s) => s.type === 'wall') as unknown as Shape[];
    const flat = walls.filter((w) => Math.abs((w.coordinates.y1 ?? 0) - (w.coordinates.y2 ?? 0)) < 1);
    const top = Math.min(...flat.map((w) => w.coordinates.y1 ?? 0));
    return flat.filter((w) => Math.abs((w.coordinates.y1 ?? 0) - top) < 1).sort((a, b) => Math.min(a.coordinates.x1!, a.coordinates.x2!) - Math.min(b.coordinates.x1!, b.coordinates.x2!))[0].id;
  });
  await clickWallAboveSovrum(page, wallId);
  // The plan canvas (and its debug handle) unmounts behind the wall view.
  await page.evaluate(() => { (window as unknown as { __keepDbg: unknown }).__keepDbg = window.__rfEditorDebug; });
  await page.getByTestId('show-wall-view').click();
  await page.getByTestId('elevation-import-open').click();
  // Seen, not just mounted: the wall view is a full-screen layer, and a dialog
  // under it reads fine to a locator while the user sees nothing happen.
  const onTop = await page.getByTestId('elevation-import-dialog').evaluate((el) => {
    // A modal dialog turns pointer events off on the page behind it, and
    // elementFromPoint skips such elements; turn them back on to see the stack.
    const body = document.body.style.pointerEvents;
    document.body.style.pointerEvents = 'auto';
    const r = el.getBoundingClientRect();
    const hit = el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + 20));
    document.body.style.pointerEvents = body;
    return hit;
  });
  expect(onTop).toBe(true);
  await page.getByTestId('elevation-import-file').setInputFiles('e2e/fixtures/vaggvy-kok.pdf');
  const dialog = page.getByTestId('elevation-import-dialog');
  await expect(dialog.getByTestId('elevation-import-views')).toBeVisible({ timeout: 30000 });
  await expect(dialog).toContainText('3 500');
  await expect(dialog).toContainText('4 överskåp');
  await expect(dialog).toContainText('4 underskåp');
  // Tiles at one end only: said, not laid as a band over the whole wall.
  await expect(dialog.getByTestId('elevation-import-tiles')).toHaveCount(0);
  await expect(dialog).toContainText('läggs inte in');

  const before = await page.evaluate(() => ((window as unknown as { __keepDbg: { getShapes: () => unknown[] } }).__keepDbg.getShapes() as Shape[]).length);
  await page.getByTestId('elevation-import-apply').click();
  await expect(dialog).toBeHidden();

  const all = () => page.evaluate(() => (window as unknown as { __keepDbg: { getShapes: () => unknown[] } }).__keepDbg.getShapes() as Shape[]);
  const added = (await all()).filter((s) => s.metadata?.source === 'vector-pdf-elevation');
  const upper = added.filter((s) => s.metadata?.unifiedObjectId === 'wall_cabinet');
  const lower = added.filter((s) => s.metadata?.unifiedObjectId === 'base_cabinet');
  expect(upper).toHaveLength(4);
  expect(lower).toHaveLength(4);
  for (const u of upper) {
    expect(u.wallRelative?.width).toBeCloseTo(600, -1);
    expect(u.wallRelative?.elevationBottom).toBeCloseTo(1500, -1);
    expect(u.wallRelative?.height).toBeCloseTo(800, -1);
  }
  // Drawn 80–880: they stand on the floor, the gap under them their plinth (218db5b2).
  for (const b of lower) {
    expect(b.wallRelative?.elevationBottom).toBe(0);
    expect(b.wallRelative?.height).toBeCloseTo(880, -1);
    expect((b.metadata as { plinthMM?: number } | undefined)?.plinthMM).toBe(80);
  }
  // A kitchen wall: no mirrors.
  expect(added.some((s) => s.metadata?.unifiedObjectId === 'plumbing_mirror')).toBe(false);

  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(async () => (await all()).length).toBe(before);
});

test('the next revision of the same wall view: what it no longer draws goes, what it draws again stays one, and the toast says so', async ({ page }) => {
  test.setTimeout(150000);
  await openDemoPlanner(page, { blank: true });
  await page.getByTestId('tool-import-drawing').click();
  await page.getByTestId('underlay-picker-file').setInputFiles('e2e/fixtures/vektorplan-tre-rum.pdf');
  await expect(page.getByTestId('vector-import-suggestion')).toContainText('1:50', { timeout: 30000 });
  await page.getByTestId('vector-import-confirm').click();
  await expect(page.getByTestId('vector-import-dialog')).toBeHidden({ timeout: 15000 });
  const wallId = await page.evaluate(() => {
    const walls = (window.__rfEditorDebug?.getShapes() ?? []).filter((s) => s.type === 'wall') as unknown as Shape[];
    const flat = walls.filter((w) => Math.abs((w.coordinates.y1 ?? 0) - (w.coordinates.y2 ?? 0)) < 1);
    const top = Math.min(...flat.map((w) => w.coordinates.y1 ?? 0));
    return flat.filter((w) => Math.abs((w.coordinates.y1 ?? 0) - top) < 1).sort((a, b) => Math.min(a.coordinates.x1!, a.coordinates.x2!) - Math.min(b.coordinates.x1!, b.coordinates.x2!))[0].id;
  });
  await clickWallAboveSovrum(page, wallId);
  await page.evaluate(() => { (window as unknown as { __keepDbg: unknown }).__keepDbg = window.__rfEditorDebug; });
  await page.getByTestId('show-wall-view').click();
  const all = () => page.evaluate(() => (window as unknown as { __keepDbg: { getShapes: () => unknown[] } }).__keepDbg.getShapes() as Shape[]);
  const cabinets = async (kind: string) => (await all()).filter((s) => s.metadata?.unifiedObjectId === kind).length;
  const dialog = page.getByTestId('elevation-import-dialog');
  for (const file of ['e2e/fixtures/vaggvy-kok.pdf', 'e2e/fixtures/vaggvy-kok-rev-b.pdf']) {
    await page.getByTestId('elevation-import-open').click();
    await page.getByTestId('elevation-import-file').setInputFiles(file);
    await expect(dialog.getByTestId('elevation-import-views')).toBeVisible({ timeout: 30000 });
    await page.getByTestId('elevation-import-apply').click();
    await expect(dialog).toBeHidden();
  }
  expect(await cabinets('base_cabinet')).toBe(3);
  expect(await cabinets('wall_cabinet')).toBe(3);
  await expect(page.getByText('2 borttagna, finns inte i den här vyn', { exact: false })).toBeVisible();
});

/** The plan fixture imported, SOVRUM's north wall (3 500 mm inside) open in the wall view; the debug handle kept. */
async function openSovrumWall(page: import('@playwright/test').Page) {
  await openDemoPlanner(page, { blank: true });
  await page.getByTestId('tool-import-drawing').click();
  await page.getByTestId('underlay-picker-file').setInputFiles('e2e/fixtures/vektorplan-tre-rum.pdf');
  await expect(page.getByTestId('vector-import-suggestion')).toContainText('1:50', { timeout: 30000 });
  await page.getByTestId('vector-import-confirm').click();
  await expect(page.getByTestId('vector-import-dialog')).toBeHidden({ timeout: 15000 });
  const wallId = await page.evaluate(() => {
    const walls = (window.__rfEditorDebug?.getShapes() ?? []).filter((s) => s.type === 'wall') as unknown as Shape[];
    const flat = walls.filter((w) => Math.abs((w.coordinates.y1 ?? 0) - (w.coordinates.y2 ?? 0)) < 1);
    const top = Math.min(...flat.map((w) => w.coordinates.y1 ?? 0));
    return flat.filter((w) => Math.abs((w.coordinates.y1 ?? 0) - top) < 1).sort((a, b) => Math.min(a.coordinates.x1!, a.coordinates.x2!) - Math.min(b.coordinates.x1!, b.coordinates.x2!))[0].id;
  });
  await clickWallAboveSovrum(page, wallId);
  await page.evaluate(() => { (window as unknown as { __keepDbg: unknown }).__keepDbg = window.__rfEditorDebug; });
  await page.getByTestId('show-wall-view').click();
  const all = () => page.evaluate(() => (window as unknown as { __keepDbg: { getShapes: () => unknown[] } }).__keepDbg.getShapes() as (Shape & { area?: number })[]);
  return { wallId, all };
}

test('a wall view that draws the wall longer than the plan asks which length holds, the view chosen, and the wall, the room and the cabinets go in as one Ångra', async ({ page }) => {
  test.setTimeout(150000);
  const { wallId, all } = await openSovrumWall(page);
  const lengthOf = async () => {
    const w = (await all()).find((s) => s.id === wallId)!;
    return Math.hypot(w.coordinates.x2! - w.coordinates.x1!, w.coordinates.y2! - w.coordinates.y1!);
  };
  const roomArea = async () => (await all()).filter((s) => s.type === 'room').reduce((sum, r) => sum + (r.area ?? 0), 0);
  const sovrumWidth = async () => {
    const xs = ((await all()).find((r) => r.type === 'room' && (r as Shape & { name?: string }).name === 'SOVRUM')!.coordinates as unknown as { points: { x: number }[] }).points.map((q) => q.x);
    return Math.max(...xs) - Math.min(...xs);
  };
  const before = { shapes: (await all()).length, length: await lengthOf(), area: await roomArea(), sovrum: await sovrumWidth() };

  await page.getByTestId('elevation-import-open').click();
  await page.getByTestId('elevation-import-file').setInputFiles('e2e/fixtures/vaggvy-kok-langre.pdf');
  const dialog = page.getByTestId('elevation-import-dialog');
  const question = dialog.getByTestId('elevation-length-question');
  await expect(question).toBeVisible({ timeout: 30000 });
  await expect(question).toContainText('Väggvyn säger 3 800, planen 3 500');
  // The view is 1:20, the plan 1:50: the more detailed drawing is chosen, and the dialog says why.
  await expect(question.getByTestId('elevation-length-view')).toHaveAttribute('data-state', 'checked');
  await expect(question).toContainText('mer i detalj');
  await expect(question.getByTestId('elevation-length-effect')).toContainText('Väggen blir 3 800 mm');
  await page.getByTestId('elevation-import-apply').click();
  await expect(dialog).toBeHidden();

  await expect.poll(async () => (await all()).filter((s) => s.metadata?.source === 'vector-pdf-elevation').length).toBe(8);
  // SOVRUM's part of the face goes 3 500 → 3 800; the wall (on past KÖK and BAD) grows by the same 300 mm.
  const grew = ((await lengthOf()) - before.length) / before.sovrum;
  expect(grew).toBeGreaterThan(300 / 3500 - 0.01);
  expect(grew).toBeLessThan(300 / 3500 + 0.01);
  expect(await roomArea()).toBeGreaterThan(before.area + 0.5);
  await expect(page.getByText(/Väggen blev 3\s800\./)).toBeVisible();

  // One Ångra: the wall, the room and the cabinets all back.
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(async () => (await all()).length).toBe(before.shapes);
  expect(Math.abs((await lengthOf()) - before.length)).toBeLessThan(0.01);
  expect(Math.abs((await roomArea()) - before.area)).toBeLessThan(0.05);
});

test('the same wall view with "Planen" chosen leaves the wall as the plan has it', async ({ page }) => {
  test.setTimeout(150000);
  const { wallId, all } = await openSovrumWall(page);
  const wall = async () => (await all()).find((s) => s.id === wallId)!.coordinates;
  const was = await wall();
  await page.getByTestId('elevation-import-open').click();
  await page.getByTestId('elevation-import-file').setInputFiles('e2e/fixtures/vaggvy-kok-langre.pdf');
  const dialog = page.getByTestId('elevation-import-dialog');
  await expect(dialog.getByTestId('elevation-length-question')).toBeVisible({ timeout: 30000 });
  await dialog.getByTestId('elevation-length-plan').click();
  await expect(dialog.getByTestId('elevation-length-effect')).toContainText('Väggen står kvar på 3 500 mm');
  await page.getByTestId('elevation-import-apply').click();
  await expect(dialog).toBeHidden();
  expect(await wall()).toEqual(was);
});

test("a wall view as long as the plan's wall asks nothing about its length", async ({ page }) => {
  test.setTimeout(120000);
  await openSovrumWall(page);
  await page.getByTestId('elevation-import-open').click();
  await page.getByTestId('elevation-import-file').setInputFiles('e2e/fixtures/vaggvy-kok.pdf');
  const dialog = page.getByTestId('elevation-import-dialog');
  await expect(dialog.getByTestId('elevation-import-views')).toBeVisible({ timeout: 30000 });
  await expect(dialog.getByTestId('elevation-length-question')).toHaveCount(0);
});
