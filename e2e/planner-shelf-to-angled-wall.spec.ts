/**
 * Carl 17 dec: "dra en hylla med böcker på en vägg och dra den till en ... 45 gradig bruten vägg så kan hyllan och
 * böckerna snappas alltså vridas enligt den nya önskade väggens riktning", and "placerade ett skrivbord i en
 * platsbyggd bokhylla, och jag kan inte längre justera djupet på skrivbordet".
 * What sat with its back to a wall turns to the next wall it is brought to across the room, alone, as an Alt-drag
 * copy, and as several shelves with their books. The selected thing's grips lie over everything: a chair at the
 * desk's front no longer covers its depth grip.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

type Shape = { id: string; metadata?: Record<string, unknown>; wallRelative?: { wallId: string; elevationBottom?: number; perpendicularOffset: number } | null };
const U = 0.1;
const O = 100;
const shapes = (page: Page) => page.evaluate(() => window.__rfEditorDebug!.getShapes() as unknown as Shape[]);
const screen = (page: Page, mm: { x: number; y: number }) =>
  page.evaluate(({ x, y }) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + x * v.zoom + v.panX, y: r.top + y * v.zoom + v.panY };
  }, { x: O + mm.x * U, y: O + mm.y * U });
const at = (s: Shape) => ({ x: (Number(s.metadata?.placementX) - O) / U, y: (Number(s.metadata?.placementY) - O) / U });
const turn = (s: Shape) => ((Math.round(Number(s.metadata?.rotation ?? 0)) % 360) + 360) % 360;

async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }, alt = false) {
  const a = await screen(page, from);
  const b = await screen(page, to);
  await page.mouse.move(a.x, a.y);
  if (alt) await page.keyboard.down('Alt');
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(a.x + ((b.x - a.x) * i) / 12, a.y + ((b.y - a.y) * i) / 12);
  await page.mouse.up();
  if (alt) await page.keyboard.up('Alt');
}

async function room(page: Page, pts: number[][]) {
  await openDemoPlanner(page, { blank: true });
  await page.evaluate((p) => window.__rfEditorDebug!.execute('wall.draw', { points: p, thicknessMM: 120 }), pts.map(([x, y]) => ({ x: O + x * U, y: O + y * U })));
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Kontor');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden({ timeout: 15000 });
}

test('hyllan till 45-gradersväggen: ensam, som Alt-kopia och tre hyllor med böcker, vridna mot väggen', async ({ page }) => {
  test.setTimeout(180000);
  // A room whose far corner is cut at 45°: the line x + y = 6 000 mm.
  await room(page, [[0, 0], [4000, 0], [4000, 2000], [3000, 3000], [0, 3000], [0, 0]]);
  const diagonal = (await shapes(page)).find((s) => (s as { type?: string }).type === 'wall' && JSON.stringify(s).includes(`"x1":${O + 4000 * U}`) && JSON.stringify(s).includes(`"y2":${O + 3000 * U}`));
  await page.evaluate(({ x, y }) => window.__rfEditorDebug!.placeObject!('board_shelf', { x, y }), { x: O + 1000 * U, y: O + 200 * U });
  await expect.poll(async () => (await shapes(page)).filter((s) => s.metadata?.unifiedObjectId === 'board_shelf').length).toBe(1);
  const shelf = (await shapes(page)).find((s) => s.metadata?.unifiedObjectId === 'board_shelf')!;
  expect(shelf.wallRelative?.wallId).toBeTruthy();
  await page.keyboard.press('Escape');

  // Alone, by the plain drag: onto the angled wall, its back to it.
  await drag(page, at(shelf), { x: 3420, y: 2420 });
  await expect.poll(async () => (await shapes(page)).find((s) => s.id === shelf.id)!.wallRelative?.wallId ?? null).not.toBe(shelf.wallRelative!.wallId);
  const moved = (await shapes(page)).find((s) => s.id === shelf.id)!;
  if (diagonal) expect(moved.wallRelative?.wallId).toBe(diagonal.id);
  expect(moved.wallRelative?.wallId).toBeTruthy();
  expect(turn(moved) % 45).toBe(0);
  expect(turn(moved) % 90).not.toBe(0);
  expect(moved.wallRelative?.elevationBottom).toBe(1200);
  const angled = moved.wallRelative!.wallId;
  const angle = turn(moved);
  await page.keyboard.press('Meta+z');
  await expect.poll(async () => (await shapes(page)).find((s) => s.id === shelf.id)!.wallRelative?.wallId).toBe(shelf.wallRelative!.wallId);

  // An Alt-drag copy goes there turned; the original stays.
  await page.keyboard.press('Escape');
  await drag(page, at(shelf), { x: 3420, y: 2420 }, true);
  await expect.poll(async () => (await shapes(page)).filter((s) => s.metadata?.unifiedObjectId === 'board_shelf').length).toBe(2);
  const copy = (await shapes(page)).find((s) => s.metadata?.unifiedObjectId === 'board_shelf' && s.id !== shelf.id)!;
  expect(copy.wallRelative?.wallId).toBe(angled);
  expect(turn(copy)).toBe(angle);
  expect((await shapes(page)).find((s) => s.id === shelf.id)!.wallRelative?.wallId).toBe(shelf.wallRelative!.wallId);
  await page.keyboard.press('Meta+z');
  await expect.poll(async () => (await shapes(page)).filter((s) => s.metadata?.unifiedObjectId === 'board_shelf').length).toBe(1);

  // Three shelves stacked on the left wall, each with its books, moved together: all on the angled wall, turned, at
  // their heights, the books on their shelves.
  await page.keyboard.press('Escape');
  const stack: string[] = await page.evaluate(async ({ O, U }) => {
    const size = await import('/src/components/floormap/editor/objects/objectSize.ts');
    const books = await import('/src/components/floormap/editor/objects/shelfBooks.ts');
    const dbg = window.__rfEditorDebug!;
    const ids: string[] = [];
    for (const h of [900, 1250, 1600]) {
      const before = new Set((dbg.getShapes() as unknown as { id: string }[]).map((s) => s.id));
      dbg.placeObject!('board_shelf', { x: O + 200 * U, y: O + 2000 * U });
      const all = dbg.getShapes() as unknown as { id: string }[];
      const made = all.find((s) => !before.has(s.id))!;
      const up = size.objectSizeUpdates(made as never, { bottom: h }, all as never);
      if (up) dbg.execute('shape.update', { id: made.id, updates: up });
      const now = dbg.getShapes() as unknown as { id: string }[];
      books.setBooks(now.find((s) => s.id === made.id) as never, true, now as never);
      ids.push(made.id);
    }
    const all = dbg.getShapes() as unknown as { id: string; metadata?: { onShelf?: string } }[];
    return [...ids, ...all.filter((s) => ids.includes(s.metadata?.onShelf ?? '')).map((s) => s.id)];
  }, { O, U });
  expect(stack).toHaveLength(6);
  await page.evaluate((ids) => window.__rfEditorDebug!.select(ids), stack);
  const first = (await shapes(page)).find((s) => s.id === stack[0])!;
  await drag(page, at(first), { x: 3700, y: 2250 });
  await expect.poll(async () => (await shapes(page)).find((s) => s.id === stack[0])!.wallRelative?.wallId).toBe(angled);
  const after = (await shapes(page)).filter((s) => stack.includes(s.id));
  for (const s of after) expect(turn(s), s.metadata?.unifiedObjectId as string).toBe(angle);
  const shelves = after.filter((s) => s.metadata?.unifiedObjectId === 'board_shelf');
  expect(shelves.map((s) => s.wallRelative?.wallId)).toEqual([angled, angled, angled]);
  expect(shelves.map((s) => s.wallRelative?.elevationBottom).sort()).toEqual([1250, 1600, 900].sort());
  for (const b of after.filter((s) => s.metadata?.unifiedObjectId === 'decor_books')) {
    const own = shelves.find((s) => s.id === b.metadata?.onShelf)!;
    expect(Number(b.metadata?.elevationBottom ?? (b.wallRelative?.elevationBottom))).toBe((own.wallRelative!.elevationBottom ?? 0) + 18);
  }
});

test('skrivbordet med en stol framför: djupgreppet ligger över stolen och drar djupet', async ({ page }) => {
  test.setTimeout(120000);
  await room(page, [[0, 0], [4000, 0], [4000, 3000], [0, 3000], [0, 0]]);
  await page.evaluate(({ x, y }) => window.__rfEditorDebug!.placeObject!('furniture_desk', { x, y }), { x: O + 2000 * U, y: O + 400 * U });
  await expect.poll(async () => (await shapes(page)).filter((s) => s.metadata?.unifiedObjectId === 'furniture_desk').length).toBe(1);
  const desk = (await shapes(page)).find((s) => s.metadata?.unifiedObjectId === 'furniture_desk')!;
  const front = at(desk).y + 300;
  // A chair pushed in at the desk's front, over the middle of the front edge, placed after the desk.
  await page.evaluate(({ id, x, y }) => {
    const dbg = window.__rfEditorDebug!;
    const d = (dbg.getShapes() as unknown as { id: string }[]).find((s) => s.id === id)!;
    dbg.execute('shape.add', { shape: { ...JSON.parse(JSON.stringify(d)), id: undefined, planId: undefined, wallRelative: undefined, metadata: { isUnifiedObject: true, unifiedObjectId: 'furniture_chair', placementX: x, placementY: y, rotation: 180 } } as never });
  }, { id: desk.id, x: O + at(desk).x * U, y: O + front * U });
  await expect.poll(async () => (await shapes(page)).filter((s) => s.metadata?.unifiedObjectId === 'furniture_chair').length).toBe(1);
  await page.keyboard.press('Escape');
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), desk.id);
  // The front grip sits a few pixels out from the front edge's middle, right over the chair.
  const grip = await screen(page, { x: at(desk).x, y: front + 30 });
  await page.mouse.move(grip.x, grip.y);
  await page.mouse.down();
  await page.mouse.move(grip.x, grip.y + 10, { steps: 4 });
  await page.mouse.move(grip.x, grip.y + 20, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => Number((await shapes(page)).find((s) => s.id === desk.id)!.metadata?.customDepthMM ?? 0)).toBeGreaterThan(600);
  // The press took the desk's grip, not the chair under it.
  expect(await page.evaluate(() => window.__rfEditorDebug!.getSelection())).toEqual([desk.id]);
});
