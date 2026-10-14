/**
 * A room is measured to its walls' inner faces, and keeps its identity when
 * walls change (decided 2026-10-12): a wall that splits it leaves the name
 * with the part holding the label and the floor with both; removing that wall
 * merges them again, and a different floor in the other part becomes a zone
 * where it lay.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

type Room = { id: string; name?: string; area?: number; surfaceLabel?: string | null; floorZones?: { label?: string | null; material?: string | null }[]; metadata?: { needsNaming?: boolean } };
const rooms = (page: Page) =>
  page.evaluate(() =>
    (window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'room') as unknown as Room[]).map((r) => ({
      id: r.id,
      name: r.name ?? null,
      area: r.area ?? null,
      floor: r.surfaceLabel ?? null,
      zones: (r.floorZones ?? []).map((z) => `${z.label}:${z.material}`),
    }))
  );

test('rummet mäts till väggarnas insida, delas och slås ihop utan att tappa golvet', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: Math.round((r.width / 2 - v.panX) / v.zoom), y: Math.round((r.height / 2 - v.panY) / v.zoom) };
  });
  const mmPerUnit = await page.evaluate(() => 1 / window.__rfEditorDebug!.getScale().pixelsPerMm);

  // 4 × 3 m, 120 mm walls → measured inside: 3.88 × 2.88 m.
  const w = 4000 / mmPerUnit;
  const h = 3000 / mmPerUnit;
  await page.evaluate(({ c, w, h }) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - w / 2, y: c.y - h / 2 }, { x: c.x + w / 2, y: c.y - h / 2 }, { x: c.x + w / 2, y: c.y + h / 2 }, { x: c.x - w / 2, y: c.y + h / 2 }, { x: c.x - w / 2, y: c.y - h / 2 }],
      thicknessMM: 120,
    });
  }, { c, w, h });
  const naming = page.getByRole('dialog');
  await expect(naming).toBeVisible();
  await naming.getByPlaceholder(/Vardagsrum/).fill('Vardagsrum');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();
  await expect.poll(async () => (await rooms(page))[0]?.area).toBeCloseTo(11.17, 1);

  // Parquet in the room, then a wall left of centre splits it.
  const living = (await rooms(page))[0];
  await page.evaluate((id) => window.__rfEditorDebug!.execute('shape.update', { id, updates: { surfaceLabel: 'parkett', surfacePattern: 'plank' } }), living.id);
  await page.evaluate(({ c, w, h }) => {
    window.__rfEditorDebug!.execute('wall.draw', { points: [{ x: c.x - w / 4, y: c.y - h / 2 }, { x: c.x - w / 4, y: c.y + h / 2 }], thicknessMM: 100 });
  }, { c, w, h });
  await expect.poll(async () => (await rooms(page)).length).toBe(2);
  const split = await rooms(page);
  const kept = split.find((r) => r.id === living.id)!;
  const other = split.find((r) => r.id !== living.id)!;
  expect(kept.name).toBe('Vardagsrum');
  // The label point (centre) lies in the right, larger part.
  expect(kept.area!).toBeGreaterThan(other.area!);
  expect(other.floor).toBe('parkett');
  // The new part asks for its name like any new room.
  await expect(naming).toBeVisible();
  await naming.getByPlaceholder(/Vardagsrum/).fill('Kök');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();

  // Tiles in the kitchen; remove the wall between → one room with a tile zone named Kök.
  await page.evaluate((id) => window.__rfEditorDebug!.execute('shape.update', { id, updates: { surfaceLabel: 'klinker', surfacePattern: null } }), other.id);
  const splitWall = await page.evaluate(({ x }) => {
    const wall = window.__rfEditorDebug!.getShapes().find((s) => s.type === 'wall' && Math.abs((s.coordinates as { x1: number }).x1 - x) < 1 && Math.abs((s.coordinates as { x2: number }).x2 - x) < 1);
    return wall!.id;
  }, { x: c.x - w / 4 });
  await page.evaluate((id) => window.__rfEditorDebug!.execute('shape.delete', { ids: [id] }), splitWall);
  // "Kök" was linked to the demo's own Kök (Cowork F115), so the merge asks before letting go of that record.
  const ask = page.getByRole('dialog');
  await expect(ask).toContainText('Kök');
  await ask.getByRole('button', { name: /bara ritningen/ }).click();
  await expect.poll(async () => (await rooms(page)).length).toBe(1);
  const merged = (await rooms(page))[0];
  expect(merged.id).toBe(living.id);
  expect(merged.floor).toBe('parkett');
  expect(merged.zones).toEqual(['Kök:klinker']);
  await expect.poll(async () => (await rooms(page))[0].area).toBeCloseTo(11.17, 1);

  // One undo brings the wall and both rooms back.
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(async () => (await rooms(page)).length).toBe(2);
});
