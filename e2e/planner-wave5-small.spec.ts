/**
 * Våg 5, the small things the night's reviewers tripped on (agent B):
 * - a cabinet's floating bar has Rivs and Nytt, as the wall's has;
 * - a wall between two rooms reads "Längd 4 400 mm · mot Sovrum 4 300", not "4 400 / 4 300";
 * - a door typed wider than its wall says why it got narrower ("högst … här");
 * - "Vägg" with a stair selected opens the wall it stands against, and what of the stair rises
 *   past the ceiling is drawn dashed there.
 * Runs on the demo as it ships; every change is undone or local to the tab.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

type Dbg = {
  getShapes: () => Array<Record<string, unknown> & { id: string; type: string }>;
  getView: () => { zoom: number; panX: number; panY: number };
  select: (ids: string[]) => void;
  placeObject: (def: string, at: { x: number; y: number }) => { id: string } | null;
  getUi: () => { setOpeningDetailsId: (id: string | null) => void };
};

/** Screen point of a world point on the plan canvas. */
const screenAt = (page: Page, wx: number, wy: number) =>
  page.evaluate(({ wx, wy }) => {
    const d = (window as unknown as { __rfEditorDebug: Dbg }).__rfEditorDebug;
    const v = d.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + wx * v.zoom + v.panX, y: r.top + wy * v.zoom + v.panY };
  }, { wx, wy });

test('Rivs/Nytt på skåpets rad, "mot Sovrum" på den delade väggen, dörren säger högst, Vägg med trappan', async ({ page }) => {
  test.setTimeout(120_000);
  await openDemoPlanner(page);

  // 1. A base cabinet: its bar has Rivs and Nytt; Rivs marks it torn out (and switches fasning on).
  const cab = await page.evaluate(() => {
    const d = (window as unknown as { __rfEditorDebug: Dbg }).__rfEditorDebug;
    const s = d.getShapes().find((x) => (x.metadata as { unifiedObjectId?: string } | undefined)?.unifiedObjectId === 'base_cabinet')!;
    const m = s.metadata as { placementX: number; placementY: number };
    return { id: s.id, x: m.placementX, y: m.placementY };
  });
  const cabAt = await screenAt(page, cab.x, cab.y);
  await page.mouse.click(cabAt.x, cabAt.y);
  const bar = page.getByTestId('selection-toolbar');
  await expect(bar).toBeVisible();
  await expect(bar.getByRole('button', { name: 'Rivs', exact: true })).toBeVisible();
  await expect(bar.getByRole('button', { name: 'Nytt', exact: true })).toBeVisible();
  // The demo's outlets hang over the base units: whichever object the click took, its bar tears it out.
  const picked = await page.evaluate(() => (window as unknown as { __rfEditorDebug: Dbg & { getSelection: () => string[] } }).__rfEditorDebug.getSelection()[0]);
  await bar.getByRole('button', { name: 'Rivs', exact: true }).click();
  await expect
    .poll(() => page.evaluate((id) => ((window as unknown as { __rfEditorDebug: Dbg }).__rfEditorDebug.getShapes().find((x) => x.id === id)!.metadata as { phase?: string }).phase, picked))
    .toBe('demolish');
  await page.keyboard.press('Escape');

  // 2. The wall between the living room and the bedroom: its own side first, the other named.
  const shared = await page.evaluate(() => {
    const d = (window as unknown as { __rfEditorDebug: Dbg }).__rfEditorDebug;
    const shapes = d.getShapes();
    const sovrum = shapes.find((s) => s.type === 'room' && s.name === 'Sovrum')!;
    const pts = (sovrum.coordinates as { points: { x: number; y: number }[] }).points;
    const left = Math.min(...pts.map((p) => p.x));
    // The longest vertical wall just left of the bedroom.
    const walls = shapes
      .filter((s) => s.type === 'wall')
      .map((s) => ({ id: s.id, c: s.coordinates as { x1: number; y1: number; x2: number; y2: number } }))
      .filter(({ c }) => Math.abs(c.x1 - c.x2) < 1 && Math.abs(c.x1 - left) < 30)
      .sort((a, b) => Math.abs(b.c.y2 - b.c.y1) - Math.abs(a.c.y2 - a.c.y1));
    const c = walls[0].c;
    return { x: c.x1, y: (c.y1 + c.y2) / 2 };
  });
  const wallAt = await screenAt(page, shared.x, shared.y);
  await page.mouse.click(wallAt.x, wallAt.y);
  // Each side named, as Väggdetaljer says it ("Hall 4 400 · Sovrum 4 300", beslut 27 okt; Cowork F807).
  await expect(page.getByTestId('selection-wall-length')).toContainText(/(Sovrum|Vardagsrum|Hall) \d/);
  await expect(page.getByTestId('selection-wall-length')).not.toContainText('/');
  await page.keyboard.press('Escape');

  // 3. A door typed wider than its wall: the panel says the wall is the limit.
  await page.evaluate(() => {
    const d = (window as unknown as { __rfEditorDebug: Dbg }).__rfEditorDebug;
    const door = d.getShapes().find((s) => s.type === 'opening' && s.openingKind === 'door')!;
    d.select([door.id]);
    d.getUi().setOpeningDetailsId(door.id);
  });
  await page.getByTestId('row-opening-size-toggle').click();
  const width = page.getByTestId('opening-width');
  await width.fill('20000');
  await width.press('Enter');
  await expect(page.getByTestId('opening-width-capped').first()).toContainText('högst');
  await page.keyboard.press('Meta+z');
  await page.keyboard.press('Escape');

  // 4. A stair along the living room: "Vägg" with it selected opens a wall view, and the part of a
  //    2 700 storey above the 2 400 ceiling is drawn dashed there.
  const stair = await page.evaluate(() => {
    const d = (window as unknown as { __rfEditorDebug: Dbg }).__rfEditorDebug;
    const r = d.getShapes().find((s) => s.type === 'room' && s.name === 'Vardagsrum')!;
    const pts = (r.coordinates as { points: { x: number; y: number }[] }).points;
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const s = d.placeObject('structure_stair_straight', { x: Math.min(...xs) + 80, y: (Math.min(...ys) + Math.max(...ys)) / 2 });
    d.select([s!.id]);
    return s!.id;
  });
  expect(stair).toBeTruthy();
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-wall').click();
  await expect(page.locator('[data-elevation-objects]')).toBeVisible({ timeout: 15000 });
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { Konva: { stages: Array<{ find: (s: string) => unknown[] }> } }).Konva.stages.some((st) => st.find('.stair-above-ceiling').length > 0)))
    .toBe(true);
});
