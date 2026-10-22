/**
 * Cmd+D lays the copy where a hand would put it (Cowork CW-F23, Code C-F29):
 * a run of cabinets continues along its wall, a free piece of furniture
 * lands beside itself — never diagonally on top of the original.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

type Rel = { wallId: string; distanceFromWallStart: number; width: number };
const cabinets = (page: Page) =>
  page.evaluate(() =>
    window.__rfEditorDebug!.getShapes()
      .filter((s) => (s as { name?: string }).name === 'Underskåp')
      .map((s) => ({ id: s.id, rel: (s as unknown as { wallRelative?: Rel }).wallRelative ?? null }))
  );

test('two cabinets copied with Cmd+D continue the row on the same wall', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - 300, y: c.y - 200 }, { x: c.x + 300, y: c.y - 200 }, { x: c.x + 300, y: c.y + 200 }, { x: c.x - 300, y: c.y + 200 }, { x: c.x - 300, y: c.y - 200 }],
      thicknessMM: 120,
    });
  }, c);
  const naming = page.getByRole('dialog');
  await expect(naming).toBeVisible();
  await naming.getByRole('button', { name: /behåll/i }).click();

  const drop = (wx: number, wy: number) =>
    page.evaluate(({ wx, wy }) => {
      const v = window.__rfEditorDebug!.getView();
      const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
      const rect = container.getBoundingClientRect();
      const dt = new DataTransfer();
      dt.setData('application/x-renofine-object', 'base_cabinet');
      const at = { clientX: rect.left + wx * v.zoom + v.panX, clientY: rect.top + wy * v.zoom + v.panY };
      for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
    }, { wx, wy });
  await drop(c.x - 200, c.y + 160);
  await drop(c.x - 50, c.y + 160);
  const two = await cabinets(page);
  expect(two).toHaveLength(2);
  expect(two.every((x) => x.rel && x.rel.wallId === two[0].rel!.wallId)).toBe(true);

  await page.keyboard.press('Escape');
  await page.evaluate((ids) => window.__rfEditorDebug!.select(ids), two.map((x) => x.id));
  await page.keyboard.press('ControlOrMeta+d');
  await expect.poll(async () => (await cabinets(page)).length).toBe(4);

  const all = (await cabinets(page)).map((x) => x.rel!);
  expect(all.every((r) => r && r.wallId === two[0].rel!.wallId)).toBe(true);
  // Four units, edge to edge, no overlaps: sorted along the wall, each starts where the last ended.
  const sorted = [...all].sort((a, b) => a.distanceFromWallStart - b.distanceFromWallStart);
  for (let i = 1; i < sorted.length; i++) {
    expect(sorted[i].distanceFromWallStart).toBeGreaterThanOrEqual(sorted[i - 1].distanceFromWallStart + sorted[i - 1].width - 1);
  }
});

test('a free table copied with Cmd+D lands beside itself, not on top', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const id = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    const c = { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
    return (window.__rfEditorDebug!.execute('object.place', { definitionId: 'furniture_dining_table', center: c }) as { id: string }).id;
  });
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), id);
  await page.keyboard.press('ControlOrMeta+d');
  const centres = await page.evaluate(() =>
    window.__rfEditorDebug!.getShapes()
      .filter((s) => (s as unknown as { metadata?: { unifiedObjectId?: string } }).metadata?.unifiedObjectId === 'furniture_dining_table')
      .map((s) => (s as unknown as { metadata: { placementX: number; placementY: number } }).metadata)
  );
  expect(centres).toHaveLength(2);
  expect(centres[1].placementY).toBeCloseTo(centres[0].placementY, 0);
  expect(Math.abs(centres[1].placementX - centres[0].placementX)).toBeGreaterThan(50);
});

test('a cabinet dropped near the corner goes flush into it, not 25 or 175 mm off (C-F17, CW-F18)', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - 300, y: c.y - 200 }, { x: c.x + 300, y: c.y - 200 }, { x: c.x + 300, y: c.y + 200 }, { x: c.x - 300, y: c.y + 200 }, { x: c.x - 300, y: c.y - 200 }],
      thicknessMM: 150,
    });
  }, c);
  const card = page.getByRole('dialog');
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: /behåll/i }).click();
  // Dropped with its left edge ~120 mm from the inner corner.
  await page.evaluate((c) => {
    const v = window.__rfEditorDebug!.getView();
    const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
    const rect = container.getBoundingClientRect();
    const dt = new DataTransfer();
    dt.setData('application/x-renofine-object', 'base_cabinet');
    const wx = c.x - 300 + 7.5 + 12 + 30, wy = c.y - 200 + 40;
    const at = { clientX: rect.left + wx * v.zoom + v.panX, clientY: rect.top + wy * v.zoom + v.panY };
    for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
  }, c);
  const rel = await page.evaluate(() => (window.__rfEditorDebug!.getShapes().find((s) => (s as { name?: string }).name === 'Underskåp') as unknown as { wallRelative: Rel }).wallRelative);
  // The inner corner sits half a wall (75 mm) in from the wall's start: flush = 75.
  expect(Math.round(rel.distanceFromWallStart)).toBe(75);
});

test('Option/Alt-drag leaves the table where it was and drags a copy; an Alt-click copies nothing', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const table = () =>
    page.evaluate(() =>
      window.__rfEditorDebug!.getShapes()
        .filter((s) => (s as unknown as { metadata?: { unifiedObjectId?: string } }).metadata?.unifiedObjectId === 'furniture_dining_table')
        .map((s) => ({ id: s.id, ...(s as unknown as { metadata: { placementX: number; placementY: number } }).metadata }))
    );
  const at = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    const c = { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
    window.__rfEditorDebug!.execute('object.place', { definitionId: 'furniture_dining_table', center: c });
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  const [original] = await table();

  // An Alt-click without a drag: still one table.
  await page.keyboard.down('Alt');
  await page.mouse.click(at.x, at.y);
  await page.keyboard.up('Alt');
  expect(await table()).toHaveLength(1);

  await page.keyboard.down('Alt');
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x + 80, at.y, { steps: 6 });
  await page.mouse.move(at.x + 200, at.y, { steps: 6 });
  await page.mouse.up();
  await page.keyboard.up('Alt');

  const after = await table();
  expect(after).toHaveLength(2);
  const kept = after.find((t) => t.id === original.id)!;
  const copy = after.find((t) => t.id !== original.id)!;
  expect(kept.placementX).toBeCloseTo(original.placementX, 3);
  expect(copy.placementX).toBeGreaterThan(original.placementX + 50);
  // The copy is what is selected, and one Ångra takes it away.
  expect(await page.evaluate(() => window.__rfEditorDebug!.getSelection())).toEqual([copy.id]);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(async () => (await table()).length).toBe(1);
});

test('Cmd+D on a cabinet whose wall is full goes round the corner, against the next wall (F409)', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const wallId = await page.evaluate(() => {
    const d = window.__rfEditorDebug!;
    const k = (d as unknown as { getScale: () => { pixelsPerMm: number } }).getScale().pixelsPerMm;
    const v = d.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    const x0 = (r.width / 2 - v.panX) / v.zoom - 1700 * k, y0 = (r.height / 2 - v.panY) / v.zoom - 1000 * k;
    const W = 3440 * k, H = 1900 * k, t = 120 * k;
    d.execute('wall.draw', {
      points: [{ x: x0, y: y0 }, { x: x0 + W + t, y: y0 }, { x: x0 + W + t, y: y0 + H + t }, { x: x0, y: y0 + H + t }, { x: x0, y: y0 }],
      thicknessMM: 120,
    });
    const placed = (d as unknown as { placeObject: (id: string, at: { x: number; y: number }) => { id: string; wallRelative: { wallId: string } } }).placeObject(
      'base_cabinet',
      { x: x0 + W + t / 2 - 280 * k, y: y0 + t / 2 + 320 * k }
    );
    const a = (d.execute('selection.duplicate', { ids: [placed.id] }) as string[])[0];
    d.execute('selection.duplicate', { ids: [a] });
    return placed.wallRelative.wallId;
  });
  const naming = page.getByRole('dialog');
  await expect(naming).toBeVisible();
  await naming.getByRole('button', { name: /behåll/i }).click();
  const row = await cabinets(page);
  expect(row.filter((c) => c.rel?.wallId === wallId)).toHaveLength(3);
  const last = [...row].sort((a, b) => b.rel!.distanceFromWallStart - a.rel!.distanceFromWallStart)[0];
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), last.id);
  await page.keyboard.press('ControlOrMeta+d');
  await expect.poll(async () => (await cabinets(page)).length).toBe(4);
  const copy = (await cabinets(page)).find((c) => !row.some((r) => r.id === c.id))!;
  expect(copy.rel).not.toBeNull();
  expect(copy.rel!.wallId).not.toBe(wallId);
});
