/**
 * Våg 1 A, planerarens grunder (planner-cad-basics-polish + user test 14 Oct):
 * hover outline, snap markers with shape, "markera likadana", the room's menu,
 * Ctrl + wheel with a Mac mouse, switches on the wall, the details button,
 * the rail's names and keys, the wall-drag hint and the palette's functions.
 * Each test reads the editor's own state through the dev handle and measures
 * a DELTA from where the demo started, never a total.
 */
import { test, expect, type Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

type Pt = { x: number; y: number };
type Shape = {
  id: string; type: string; name?: string; openingKind?: string; parentWallId?: string; hidden?: boolean;
  coordinates: { x1: number; y1: number; x2: number; y2: number; points?: Pt[] };
  metadata?: { unifiedObjectId?: string; placementX?: number; placementY?: number };
  wallRelative?: { wallId: string } | null;
};
type Ui = { hoverShapeId: string | null; snapGlyphs: { kind: string }[]; snapGuides: { kind?: string }[]; draftLabel: string | null; wallDetailsId: string | null; worktopDetailsIds: string[] | null };
type Dbg = {
  getShapes: () => Shape[]; getSelection: () => string[]; getUi: () => Ui; getTool: () => string;
  getView: () => { zoom: number; panX: number; panY: number }; setView: (v: Partial<{ zoom: number; panX: number; panY: number }>) => void;
  select: (ids: string[]) => void;
};
const dbg = <T,>(page: Page, fn: (d: Dbg) => T): Promise<T> =>
  page.evaluate(`(${fn.toString()})(window.__rfEditorDebug)`) as Promise<T>;

const shapes = (page: Page) => dbg(page, (d) => d.getShapes().map((s) => ({ id: s.id, type: s.type, name: s.name, openingKind: s.openingKind, coordinates: s.coordinates, metadata: s.metadata, wallRelative: s.wallRelative })));
const ui = (page: Page) => dbg(page, (d) => {
  const u = d.getUi();
  return { hoverShapeId: u.hoverShapeId, glyphs: u.snapGlyphs.map((g) => g.kind), guides: u.snapGuides.map((g) => g.kind ?? 'align'), draftLabel: u.draftLabel, wallDetailsId: u.wallDetailsId, worktopDetailsIds: u.worktopDetailsIds };
});

async function toScreen(page: Page, p: Pt): Promise<Pt> {
  const box = (await page.getByTestId('editor-v2-canvas').boundingBox())!;
  const v = await dbg(page, (d) => d.getView());
  return { x: box.x + p.x * v.zoom + v.panX, y: box.y + p.y * v.zoom + v.panY };
}
const wallMid = (w: Shape): Pt => ({ x: (w.coordinates.x1 + w.coordinates.x2) / 2, y: (w.coordinates.y1 + w.coordinates.y2) / 2 });
const centre = (s: Shape): Pt => ({ x: s.metadata!.placementX!, y: s.metadata!.placementY! });
/** A base cabinet that carries nothing (no sink or hob on top), so a click reaches the cabinet itself. */
const bareCabinet = (all: Shape[]) => {
  const others = all.filter((s) => s.metadata?.placementX !== undefined && s.metadata?.unifiedObjectId !== 'base_cabinet');
  const gap = (c: Shape) => Math.min(...others.map((o) => Math.hypot(centre(o).x - centre(c).x, centre(o).y - centre(c).y)));
  return all.filter((s) => s.metadata?.unifiedObjectId === 'base_cabinet').sort((a, b) => gap(b) - gap(a))[0];
};
/** The rightmost vertical wall (the bedroom's outer wall in the demo). */
const outerWall = (all: Shape[]) => all.filter((s) => s.type === 'wall' && Math.abs(s.coordinates.x1 - s.coordinates.x2) < 1).sort((a, b) => b.coordinates.x1 - a.coordinates.x1)[0];

test('hover: a cabinet under the pointer is outlined before the click, and nothing is selected', async ({ page }) => {
  await openDemoPlanner(page);
  const cab = bareCabinet(await shapes(page));
  const at = await toScreen(page, centre(cab));
  await page.mouse.move(at.x, at.y + 2, { steps: 4 });
  await expect.poll(async () => (await ui(page)).hoverShapeId).toBe(cab.id);
  expect(await dbg(page, (d) => d.getSelection())).toEqual([]);
  // Off the cabinet onto empty grid: the outline goes.
  await page.mouse.move(at.x, at.y + 600, { steps: 4 });
  await expect.poll(async () => (await ui(page)).hoverShapeId).toBeNull();
  // The outlet drawn over the cabinet row (27 nov) is still the outlet when the pointer is on it.
  const all = await shapes(page);
  const outlet = all
    .filter((s) => s.metadata?.unifiedObjectId === 'double_outlet')
    .sort((a, b) => Math.hypot(centre(a).x - centre(cab).x, centre(a).y - centre(cab).y) - Math.hypot(centre(b).x - centre(cab).x, centre(b).y - centre(cab).y))[0];
  const on = await toScreen(page, centre(outlet));
  await page.mouse.move(on.x, on.y, { steps: 4 });
  await expect.poll(async () => (await ui(page)).hoverShapeId).toBe(outlet.id);
});

test('snap markers: a wall end shows the square, its middle the triangle', async ({ page }) => {
  await openDemoPlanner(page);
  const all = await shapes(page);
  const w = all.filter((s) => s.type === 'wall' && Math.abs(s.coordinates.y1 - s.coordinates.y2) < 1).sort((a, b) => a.coordinates.y1 - b.coordinates.y1)[1];
  const m = await toScreen(page, wallMid(w));
  await page.keyboard.press('w');
  await page.mouse.click(m.x, m.y + 180);
  await page.mouse.move(m.x + 2, m.y + 2, { steps: 5 });
  await expect.poll(async () => (await ui(page)).glyphs).toContain('midpoint');
  const end = await toScreen(page, { x: w.coordinates.x2, y: w.coordinates.y2 });
  await page.mouse.move(end.x + 2, end.y - 2, { steps: 5 });
  await expect.poll(async () => (await ui(page)).glyphs).toContain('endpoint');
  await page.keyboard.press('Escape');
});

test('right-click a cabinet: "markera likadana" takes the base cabinets in its room', async ({ page }) => {
  await openDemoPlanner(page);
  const all = await shapes(page);
  const cabs = all.filter((s) => s.metadata?.unifiedObjectId === 'base_cabinet');
  expect(cabs.length).toBeGreaterThan(1);
  const at = await toScreen(page, centre(bareCabinet(all)));
  await page.mouse.click(at.x, at.y);
  await page.mouse.click(at.x, at.y, { button: 'right' });
  await page.getByTestId('context-sub-select').click();
  await page.getByTestId('context-select-similar-room').click();
  const selected = await dbg(page, (d) => d.getSelection());
  expect(selected.sort()).toEqual(cabs.map((c) => c.id).sort());
});

test('right-click a room: Väggvy opens its wall view', async ({ page }) => {
  await openDemoPlanner(page);
  const room = (await shapes(page)).find((s) => s.type === 'room' && s.name === 'Sovrum')!;
  const pts = room.coordinates.points!;
  // The demo's bedroom is furnished: find bare floor, where hovering outlines nothing (a bed's menu is the bed's).
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  let c: Pt | null = null;
  for (let fy = 0.2; fy <= 0.8 && !c; fy += 0.15) {
    for (let fx = 0.2; fx <= 0.8 && !c; fx += 0.15) {
      const at = await toScreen(page, { x: Math.min(...xs) + (Math.max(...xs) - Math.min(...xs)) * fx, y: Math.min(...ys) + (Math.max(...ys) - Math.min(...ys)) * fy });
      await page.mouse.move(at.x, at.y, { steps: 2 });
      await page.waitForTimeout(60);
      if ((await ui(page)).hoverShapeId === null) c = at;
    }
  }
  expect(c).not.toBeNull();
  await page.mouse.click(c!.x, c!.y, { button: 'right' });
  await expect(page.getByTestId('context-room-3d')).toBeVisible();
  await expect(page.getByTestId('context-room-walk')).toBeVisible();
  await page.getByTestId('context-room-wall-view').click();
  // The plan gives way to the room's wall view.
  await expect(page.getByTestId('tool-opening')).toBeVisible();
  await expect(page.getByTestId('editor-v2-canvas')).toBeHidden();
});

test('Ctrl + wheel with a Mac mouse (4 px a notch): five notches zoom clearly, about the pointer', async ({ page }) => {
  await openDemoPlanner(page);
  const box = (await page.getByTestId('editor-v2-canvas').boundingBox())!;
  const at = { x: box.x + box.width * 0.3, y: box.y + box.height * 0.6 };
  await page.mouse.move(at.x, at.y);
  const before = await dbg(page, (d) => d.getView());
  const worldBefore = { x: (at.x - box.x - before.panX) / before.zoom, y: (at.y - box.y - before.panY) / before.zoom };
  await page.keyboard.down('Control');
  for (let i = 0; i < 5; i++) {
    await page.mouse.wheel(0, -4.000244140625);
    await page.waitForTimeout(30);
  }
  await page.keyboard.up('Control');
  await expect.poll(async () => (await dbg(page, (d) => d.getView())).zoom / before.zoom).toBeGreaterThan(2);
  const after = await dbg(page, (d) => d.getView());
  const worldAfter = { x: (at.x - box.x - after.panX) / after.zoom, y: (at.y - box.y - after.panY) / after.zoom };
  expect(Math.abs(worldAfter.x - worldBefore.x)).toBeLessThan(1);
  expect(Math.abs(worldAfter.y - worldBefore.y)).toBeLessThan(1);
});

test('a switch dropped 40 cm from the hall wall lands on the wall', async ({ page }) => {
  await openDemoPlanner(page);
  await dbg(page, (d) => d.setView({ zoom: 0.61, panX: 520, panY: 100 }));
  const all = await shapes(page);
  const hall = all.find((s) => s.type === 'room' && s.name === 'Hall')!;
  const xs = hall.coordinates.points!.map((p) => p.x), ys = hall.coordinates.points!.map((p) => p.y);
  const at = await toScreen(page, { x: Math.min(...xs) + 40, y: (Math.min(...ys) + Math.max(...ys)) / 2 });
  await page.getByTestId('tool-objects').click();
  await page.getByPlaceholder(/Sök objekt/).fill('brytare');
  await page.getByRole('button', { name: /Strömbrytare/ }).first().click();
  await expect(page.getByPlaceholder(/Sök objekt/)).toBeHidden();
  await page.mouse.move(at.x, at.y, { steps: 5 });
  await page.mouse.click(at.x, at.y);
  const sw = (await shapes(page)).filter((s) => s.metadata?.unifiedObjectId === 'light_switch');
  expect(sw).toHaveLength(1);
  expect(sw[0].wallRelative?.wallId).toBeTruthy();
});

test('a selected wall has Detaljer in its row, and it opens the panel', async ({ page }) => {
  await openDemoPlanner(page);
  const w = outerWall(await shapes(page));
  const m = await toScreen(page, wallMid(w));
  await page.mouse.click(m.x, m.y);
  const button = page.getByTestId('open-wall-details');
  await expect(button).toBeVisible();
  await expect(button).toContainText('Detaljer');
  await button.click();
  await expect.poll(async () => (await ui(page)).wallDetailsId).toBe(w.id);
});

test('the rail names its tools with their keys; M moves, T measures, O opens the objects', async ({ page }) => {
  await openDemoPlanner(page);
  await page.getByTestId('tool-objects').hover();
  await expect(page.getByTestId('rail-tooltip').first()).toContainText('Objekt');
  await page.getByTestId('tool-wall').hover();
  await expect(page.getByTestId('rail-tooltip').first()).toContainText('Vägg');
  await page.mouse.move(700, 600);
  await page.keyboard.press('t');
  expect(await dbg(page, (d) => d.getTool())).toBe('measure');
  await page.keyboard.press('m');
  expect(await dbg(page, (d) => d.getTool())).toBe('select');
  await page.keyboard.press('o');
  await expect(page.getByPlaceholder(/Sök objekt/)).toBeVisible();
});

test('dragging a wall of a room shows that it moves straight out, and how far', async ({ page }) => {
  await openDemoPlanner(page);
  const w = outerWall(await shapes(page));
  const m = await toScreen(page, wallMid(w));
  await page.mouse.click(m.x, m.y);
  await page.mouse.down();
  await page.mouse.move(m.x + 40, m.y + 60, { steps: 6 });
  const during = await ui(page);
  expect(during.draftLabel).toContain('rakt ut');
  expect(during.guides).toContain('distance');
  await page.mouse.up();
  const after = (await shapes(page)).find((s) => s.id === w.id)!;
  // Across itself only: the wall stayed vertical.
  expect(Math.abs(after.coordinates.x1 - after.coordinates.x2)).toBeLessThan(0.01);
  expect((await ui(page)).draftLabel).toBeNull();
});

test('the palette finds "bänkskiva" and opens the worktop on the base cabinets', async ({ page }) => {
  await openDemoPlanner(page);
  await page.getByTestId('tool-objects').click();
  await page.getByPlaceholder(/Sök objekt/).fill('bänkskiva');
  await page.getByTestId('feature-worktop').click();
  await expect.poll(async () => ((await ui(page)).worktopDetailsIds ?? []).length).toBeGreaterThan(0);
});
