/**
 * Slå ihop väggarna (Carl 27 okt, CLAUDE.md "Väggmodellen"): an import draws a wall in
 * pieces at every stem; Se över ritningen says so in ONE row, and Rätta makes each row one
 * wall without moving a door, a window or a room. Two walls drawn for one, side by side,
 * become the longer one with the door moved onto it.
 */
import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import { openDemoPlanner } from './lib/demoPlanner';

type S = { id: string; type: string; parentWallId?: string; positionOnWall?: number; area?: number; metadata?: { detached?: boolean }; coordinates: { x1: number; y1: number; x2: number; y2: number } };

/** The wall lengths written on the plan, as they read. */
const lengths = (page: Page) =>
  page.evaluate(() => {
    type Node = { text: () => string; isVisible: () => boolean };
    const stage = (window as unknown as { Konva: { stages: Array<{ find: (s: string) => Node[] }> } }).Konva.stages[0];
    return stage.find('Text').filter((n) => n.isVisible() && /^[\d\s]+ mm$/.test(n.text().replace(/\s/g, ' '))).map((n) => n.text().replace(/\s/g, ' ')).sort();
  });

/** Walls, openings with their place in the room (world), and rooms with their area. */
const plan = (page: Page) =>
  page.evaluate(() => {
    const shapes = window.__rfEditorDebug!.getShapes() as unknown as S[];
    const walls = shapes.filter((s) => s.type === 'wall');
    const openings = shapes
      .filter((s) => s.type === 'opening')
      .map((o) => {
        const w = walls.find((x) => x.id === o.parentWallId)!;
        const c = w.coordinates, t = o.positionOnWall ?? 0.5;
        return { id: o.id, x: Math.round(c.x1 + (c.x2 - c.x1) * t), y: Math.round(c.y1 + (c.y2 - c.y1) * t) };
      })
      .sort((a, b) => a.id.localeCompare(b.id));
    const rooms = shapes.filter((s) => s.type === 'room' && !s.metadata?.detached).map((r) => Math.round((r.area ?? 0) * 10)).sort();
    return { walls: walls.length, openings, rooms };
  });

test('en import med väggar i bitar: en rad, Rätta gör varje rad till en vägg, dörrar och rum står kvar, Ångra tar tillbaka', async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openDemoPlanner(page, { blank: true });
  await page.getByTestId('tool-import-drawing').click();
  await page.getByTestId('underlay-picker-file').setInputFiles('e2e/fixtures/vektorplan-tre-rum.pdf');
  await page.getByTestId('vector-import-confirm').click({ timeout: 30000 });
  await expect(page.getByTestId('vector-import-dialog')).toBeHidden({ timeout: 15000 });

  const review = page.getByTestId('plan-review');
  await expect(review).toBeVisible({ timeout: 15000 });
  await review.getByTestId('plan-review-toggle').click();
  const row = review.getByTestId('plan-review-item').filter({ hasText: 'ritade i bitar' });
  await expect(row).toHaveCount(1);
  const before = await plan(page);

  const figuresBefore = await lengths(page);
  await row.getByTestId('plan-review-fix').click();
  await expect(page.getByText(/väggar färre/)).toBeVisible();
  const after = await plan(page);
  // Each room keeps its own length along the wall that is now one (blind designer 31 okt: "9 140" over the kitchen).
  const figuresAfter = await lengths(page);
  for (const f of ['3 500 mm', '3 000 mm']) expect(figuresAfter.filter((x) => x === f).length).toBe(figuresBefore.filter((x) => x === f).length);
  expect(after.walls).toBeLessThan(before.walls);
  expect(after.openings).toEqual(before.openings);
  expect(after.rooms).toEqual(before.rooms);
  await expect(page.getByTestId('plan-review-item').filter({ hasText: 'ritade i bitar' })).toHaveCount(0);

  await page.locator('[data-sonner-toast]').getByRole('button', { name: 'Ångra' }).first().click();
  await expect.poll(async () => (await plan(page)).walls).toBe(before.walls);
  expect((await plan(page)).openings).toEqual(before.openings);
});

test('samma vägg ritad två gånger, lite vid sidan: Rätta gör dem till en och dörren flyttar över', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const ids = await page.evaluate(() => {
    const dbg = window.__rfEditorDebug!;
    const k = (dbg.getScale() as { pixelsPerMm: number }).pixelsPerMm;
    const p = (x: number, y: number) => ({ x: (2000 + x) * k, y: (2000 + y) * k });
    const [long] = dbg.execute('wall.draw', { points: [p(0, 0), p(4000, 0)], thicknessMM: 120 }) as { id: string }[];
    // Drawing refuses a wall on top of another; an import does not, so it is added as one.
    const a = p(0, 60), b = p(2500, 60);
    const short = dbg.execute('shape.add', { shape: { type: 'wall', thicknessMM: 120, heightMM: 2400, coordinates: { x1: a.x, y1: a.y, x2: b.x, y2: b.y } } }) as { id: string };
    const door = dbg.execute('opening.add', { wallId: short.id, kind: 'door', t: 0.6 }) as { id: string };
    return { long: long.id, short: short.id, door: door.id };
  });
  const before = await plan(page);

  const review = page.getByTestId('plan-review');
  await review.getByTestId('plan-review-toggle').click();
  const row = review.getByTestId('plan-review-item').filter({ hasText: 'Samma vägg ritad två gånger' });
  await expect(row).toHaveCount(1);
  await row.getByTestId('plan-review-fix').click();
  await expect(page.getByText('Väggarna är en vägg nu')).toBeVisible();

  const after = await page.evaluate((ids) => {
    const shapes = window.__rfEditorDebug!.getShapes() as unknown as S[];
    return { walls: shapes.filter((s) => s.type === 'wall').map((s) => s.id), host: shapes.find((s) => s.id === ids.door)?.parentWallId };
  }, ids);
  expect(after.walls).toEqual([ids.long]);
  expect(after.host).toBe(ids.long);
  // Along the room the door stands where it stood; across, it is on the kept wall's line now.
  const door = (await plan(page)).openings[0];
  expect(Math.abs(door.x - before.openings[0].x)).toBeLessThanOrEqual(1);
});

test('en vägg ritad rakt på en annan blir samma vägg; två olika väggar frågar vilken som gäller', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const ids = await page.evaluate(() => {
    const dbg = window.__rfEditorDebug!;
    const k = (dbg.getScale() as { pixelsPerMm: number }).pixelsPerMm;
    const p = (x: number, y: number) => ({ x: (2000 + x) * k, y: (2000 + y) * k });
    const [first] = dbg.execute('wall.draw', { points: [p(0, 0), p(2000, 0)], thicknessMM: 120 }) as { id: string }[];
    const on = dbg.execute('wall.draw', { points: [p(2000, 0), p(3500, 0)], thicknessMM: 120 }) as { id: string }[];
    // Same line, other thickness: never grown on its own.
    const [thick] = dbg.execute('wall.draw', { points: [p(3500, 0), p(5000, 0)], thicknessMM: 200 }) as { id: string }[];
    return { first: first.id, on: on.map((w) => w.id), thick: thick.id };
  });
  expect(ids.on).toEqual([ids.first]);
  const walls = () => page.evaluate(() => (window.__rfEditorDebug!.getShapes() as unknown as S[]).filter((s) => s.type === 'wall').map((s) => ({ id: s.id, t: (s as unknown as { thicknessMM: number }).thicknessMM, len: Math.round(Math.abs(s.coordinates.x2 - s.coordinates.x1) / (window.__rfEditorDebug!.getScale() as { pixelsPerMm: number }).pixelsPerMm) })));
  expect((await walls()).sort((a, b) => b.len - a.len)).toEqual([{ id: ids.first, t: 120, len: 3500 }, { id: ids.thick, t: 200, len: 1500 }]);

  await page.evaluate((ids) => window.__rfEditorDebug!.select([ids.first, ids.thick]), ids);
  await page.getByTestId('merge-walls').click();
  await expect(page.getByText('Väggarna är olika. Vilken ska gälla?')).toBeVisible();
  await page.getByTestId('merge-walls-shorter').click();
  await expect(page.getByText(/En vägg nu/)).toBeVisible();
  expect(await walls()).toEqual([{ id: ids.first, t: 200, len: 5000 }]);
});

test('Cowork F601: Rätta på väggar i bitar flyttar inget rum som inte följer väggarna (Furusundsgatans Layout.pdf)', async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openDemoPlanner(page, { blank: true });
  const rows = JSON.parse(fs.readFileSync('e2e/fixtures/f601-layout-rows.json', 'utf8'));
  const result = await page.evaluate(async (rows) => {
    const { rowToShape } = await import('/src/components/floormap/utils/shapeRow.ts');
    const { useFloorMapStore } = await import('/src/components/floormap/store.ts');
    const { planReview } = await import('/src/components/floormap/editor/review/planReview.ts');
    const { fixFinding } = await import('/src/components/floormap/editor/review/reviewActions.ts');
    const planId = useFloorMapStore.getState().currentPlanId;
    useFloorMapStore.setState({ shapes: rows.map((r: never) => ({ ...rowToShape(r), planId })) });
    type R = { type: string; name?: string; area?: number; metadata?: { detached?: boolean; boundToWalls?: boolean } };
    const rooms = () => (useFloorMapStore.getState().shapes as R[]).filter((s) => s.type === 'room' && !s.metadata?.detached).map((s) => ({ name: s.name, area: s.area ?? 0, bound: !!s.metadata?.boundToWalls }));
    const before = rooms();
    const row = planReview(useFloorMapStore.getState().shapes, planId).find((f) => f.kind === 'inline');
    if (!row) return { before, after: before, merged: false };
    fixFinding(row);
    return { before, after: rooms(), merged: true };
  }, rows);
  expect(result.merged).toBe(true);
  for (const r of result.before) {
    const now = result.after.find((a) => a.name === r.name)!;
    // A free room keeps its shape; a room following walls moves only as far as straightened walls do.
    if (!r.bound) expect(now.area, r.name).toBe(r.area);
    else expect(Math.abs(now.area - r.area), r.name).toBeLessThan(0.2);
  }
});
