/**
 * Köket lagar mat på tre sätt (kort kitchen-cooking-three-ways-2026-12-14), in an empty drawing through the palette's
 * own placement: (a) a row with a free-standing stove and "Överskåp över raden" (the hood over the stove, on the wall;
 * no wall cabinet over the stove); (b) a row with a hob over a gap, an oven put under it (it gets its base unit and
 * sits at its top), wall cabinets over the row and the hood switched to "I överskåpet" on its Detaljer.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ timeout: 150_000 });

interface Obj {
  id: string;
  def: string;
  wallId?: string;
  from: number;
  width: number;
  bottom: number;
  height: number;
  depth: number;
  hostId?: string;
  hoodMount?: string;
}

/** Every library object, as the wall view reads it: where it starts on its wall, its size and underside, mm. */
const objects = (page: Page) =>
  page.evaluate(() =>
    window.__rfEditorDebug!.getShapes().flatMap((s) => {
      const x = s as unknown as {
        id: string;
        wallRelative?: { wallId: string; distanceFromWallStart: number; width: number; depth: number };
        metadata?: { unifiedObjectId?: string; elevationBottom?: number; elevationHeight?: number; host?: { id?: string }; hoodMount?: string };
      };
      if (!x.metadata?.unifiedObjectId) return [];
      return [{
        id: x.id,
        def: x.metadata.unifiedObjectId,
        wallId: x.wallRelative?.wallId,
        from: Math.round(x.wallRelative?.distanceFromWallStart ?? NaN),
        width: Math.round(x.wallRelative?.width ?? NaN),
        bottom: Math.round(x.metadata.elevationBottom ?? 0),
        height: Math.round(x.metadata.elevationHeight ?? 0),
        depth: Math.round(x.wallRelative?.depth ?? NaN),
        hostId: x.metadata.host?.id,
        hoodMount: x.metadata.hoodMount,
      }];
    }),
  ) as Promise<Obj[]>;

async function place(page: Page, def: string, at: { x: number; y: number }) {
  await page.evaluate(
    ([def, at]) => (window.__rfEditorDebug as unknown as { placeObject: (d: string, p: { x: number; y: number }) => unknown }).placeObject(def, at),
    [def, at] as const,
  );
}

async function fillAbove(page: Page, ids: string[]) {
  await page.evaluate((ids) => window.__rfEditorDebug!.select!(ids), ids);
  await page.keyboard.press('Alt+KeyU');
  await page.keyboard.press('Escape');
}

test('spis i raden, häll med ugn under, fläkten på väggen och i överskåpet', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = (window.__rfEditorDebug as unknown as { getView: () => { panX: number; panY: number; zoom: number } }).getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: Math.round((r.width / 2 - v.panX) / v.zoom), y: Math.round((r.height / 2 - v.panY) / v.zoom) };
  });
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - 300, y: c.y - 200 }, { x: c.x + 300, y: c.y - 200 }, { x: c.x + 300, y: c.y + 200 }, { x: c.x - 300, y: c.y + 200 }, { x: c.x - 300, y: c.y - 200 }],
      thicknessMM: 120,
    });
  }, c);
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Kök');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();

  // (a) Against the bottom wall: base unit, stove, base unit.
  const y = c.y + 160;
  await place(page, 'base_cabinet', { x: c.x - 250, y });
  await place(page, 'stove', { x: c.x - 190, y });
  await place(page, 'base_cabinet', { x: c.x - 130, y });
  let all = await objects(page);
  const stove = all.find((o) => o.def === 'stove')!;
  expect(stove).toBeTruthy();
  expect([stove.bottom, stove.height, stove.width, stove.depth]).toEqual([0, 900, 600, 600]);
  const rowA = all.filter((o) => o.wallId === stove.wallId && o.bottom < 50);
  expect(rowA.map((o) => o.def).sort()).toEqual(['base_cabinet', 'base_cabinet', 'stove']);
  // Edge to edge: the stove stands in the row.
  const [l, , r] = [...rowA].sort((a, b) => a.from - b.from);
  expect(Math.abs(l.from + l.width - stove.from)).toBeLessThanOrEqual(1);
  expect(Math.abs(stove.from + stove.width - r.from)).toBeLessThanOrEqual(1);

  await fillAbove(page, rowA.map((o) => o.id));
  all = await objects(page);
  const upperA = all.filter((o) => o.wallId === stove.wallId && o.bottom >= 1300);
  const hoodA = upperA.find((o) => o.def === 'range_hood')!;
  expect(hoodA, 'a hood over the stove').toBeTruthy();
  expect(hoodA.from).toBe(stove.from);
  expect(hoodA.hoodMount ?? 'wall').toBe('wall');
  const cabsA = upperA.filter((o) => o.def === 'wall_cabinet');
  expect(cabsA).toHaveLength(2);
  expect(cabsA.every((o) => o.from + o.width <= stove.from + 1 || o.from >= stove.from + stove.width - 1), 'no wall cabinet over the stove').toBe(true);

  // (b) Against the top wall: base unit, a gap with the hob over it, base unit; then the oven under the hob.
  const yb = c.y - 160;
  await place(page, 'base_cabinet', { x: c.x + 100, y: yb });
  await place(page, 'base_cabinet', { x: c.x + 220, y: yb });
  await place(page, 'cooktop', { x: c.x + 160, y: yb });
  all = await objects(page);
  const hob = all.find((o) => o.def === 'cooktop')!;
  expect(hob.wallId, 'the hob on the wall').toBeTruthy();
  const before = all.length;
  await place(page, 'oven', { x: c.x + 160, y: yb });
  all = await objects(page);
  expect(all.length, 'the oven and the base unit made for it').toBe(before + 2);
  const oven = all.find((o) => o.def === 'oven')!;
  const housing = all.find((o) => o.id === oven.hostId);
  expect(housing?.def, 'the oven sits in a base unit').toBe('base_cabinet');
  expect([housing!.bottom, housing!.height, housing!.depth]).toEqual([0, 870, 600]);
  expect(oven.bottom + oven.height, 'top of the oven at the unit\'s top, under the worktop').toBe(870);
  expect(Math.abs(oven.from + oven.width / 2 - (hob.from + hob.width / 2))).toBeLessThanOrEqual(1);
  // Undo takes the oven and its unit together.
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+KeyZ' : 'Control+KeyZ');
  await expect.poll(async () => (await objects(page)).length).toBe(before);
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+Shift+KeyZ' : 'Control+KeyY');
  await expect.poll(async () => (await objects(page)).length).toBe(before + 2);

  all = await objects(page);
  const rowB = all.filter((o) => o.wallId === hob.wallId && o.bottom < 50 && o.def === 'base_cabinet');
  expect(rowB).toHaveLength(3);
  await fillAbove(page, rowB.map((o) => o.id));
  all = await objects(page);
  const hoodB = all.find((o) => o.def === 'range_hood' && o.wallId === hob.wallId)!;
  expect(hoodB, 'a hood over the hob').toBeTruthy();
  const cabB = all.filter((o) => o.def === 'wall_cabinet' && o.wallId === hob.wallId);
  expect(cabB).toHaveLength(2);

  // The hood's Detaljer: Sitter, I överskåpet; it takes the row's height, depth and underside.
  await page.evaluate((id) => window.__rfEditorDebug!.select!([id]), hoodB.id);
  await page.getByTestId('open-object-details').click();
  const panel = page.getByTestId('object-details-panel');
  await expect(panel).toBeVisible();
  await expect(page.getByTestId('row-object-hood-mount-value')).toHaveText('På väggen');
  await page.getByTestId('row-object-hood-mount-toggle').click();
  await page.getByTestId('hood-mount-cabinet').click();
  await expect(page.getByTestId('row-object-hood-mount-value')).toHaveText('I överskåpet');
  await expect
    .poll(async () => {
      const h = (await objects(page)).find((o) => o.id === hoodB.id)!;
      return [h.hoodMount, h.bottom, h.height, h.depth];
    })
    .toEqual(['cabinet', cabB[0].bottom, cabB[0].height, cabB[0].depth]);
  const hoodNow = (await objects(page)).find((o) => o.id === hoodB.id)!;
  expect(hoodNow.from).toBe(hoodB.from);
});
