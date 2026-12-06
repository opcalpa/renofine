/**
 * Flermarkering, skiva B: "Ordna" for several objects. On one wall the row
 * runs along the wall: edge to edge, evenly spread, one undo step each. The
 * same actions sit on ⌥-keys and in the wall view's right-click menu, where
 * "samma höjd över golv" lines a raised unit up with the rest. Free-standing
 * objects line up in the plan's axes.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

type Dbg = NonNullable<typeof window.__rfEditorDebug>;
type Rel = { wallId: string; distanceFromWallStart: number; width: number; elevationBottom?: number; height?: number };
const keep = (page: Page) => page.evaluate(() => { (window as unknown as { __keepDbg: Dbg }).__keepDbg = window.__rfEditorDebug!; });
const rels = (page: Page, ids: string[]) =>
  page.evaluate(
    (ids) => {
      const d = (window as unknown as { __keepDbg?: Dbg }).__keepDbg ?? window.__rfEditorDebug!;
      return ids.map((id) => (d.getShapes().find((s) => s.id === id) as unknown as { wallRelative: Rel }).wallRelative);
    },
    ids
  );
/** Gaps (mm) between neighbours along the wall, in wall order. */
const gaps = (rs: Rel[]) => {
  const s = [...rs].sort((a, b) => a.distanceFromWallStart - b.distanceFromWallStart);
  return s.slice(1).map((r, i) => Math.round(r.distanceFromWallStart - (s[i].distanceFromWallStart + s[i].width)));
};

async function setup(page: Page) {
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
  await naming.getByPlaceholder(/Vardagsrum/).fill('Kök');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();
  return c;
}

const drop = (page: Page, wx: number, wy: number) =>
  page.evaluate(
    ({ wx, wy }) => {
      const v = window.__rfEditorDebug!.getView();
      const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
      const rect = container.getBoundingClientRect();
      const dt = new DataTransfer();
      dt.setData('application/x-renofine-object', 'base_cabinet');
      const at = { clientX: rect.left + wx * v.zoom + v.panX, clientY: rect.top + wy * v.zoom + v.panY };
      for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
    },
    { wx, wy }
  );
const cabinetIds = (page: Page) =>
  page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => (s as { name?: string }).name === 'Underskåp').map((s) => s.id));
const toPage = (page: Page, wx: number, wy: number) =>
  page.evaluate(({ wx, wy }) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + wx * v.zoom + v.panX, y: r.top + wy * v.zoom + v.panY };
  }, { wx, wy });

test('ordna på en vägg: kant i kant, fördela jämnt, ett ångra-steg, ⌥-tangenter och väggvyns meny', async ({ page }) => {
  const c = await setup(page);
  // Three base cabinets on the south wall, uneven gaps.
  await drop(page, c.x - 230, c.y + 160);
  await drop(page, c.x - 60, c.y + 160);
  await drop(page, c.x + 200, c.y + 160);
  await expect.poll(async () => (await cabinetIds(page)).length).toBe(3);
  const ids = await cabinetIds(page);
  await expect.poll(async () => new Set((await rels(page, ids)).map((r) => r?.wallId)).size).toBe(1);
  const before = await rels(page, ids);
  const firstStart = Math.min(...before.map((r) => r.distanceFromWallStart));
  expect(new Set(gaps(before)).size).toBeGreaterThan(1);

  // Right-click one of three selected: "Ordna" → Kant i kant.
  await page.keyboard.press('Escape');
  await page.evaluate((ids) => window.__rfEditorDebug!.select(ids), ids);
  const onCab = await toPage(page, c.x - 60, c.y + 160);
  await page.mouse.click(onCab.x, onCab.y, { button: 'right' });
  const menu = page.getByTestId('editor-context-menu');
  await menu.getByTestId('context-fold-build').click();
  await expect(menu.getByTestId('arrange-flush')).toBeVisible();
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await menu.getByTestId('arrange-flush').click();
  await expect.poll(async () => gaps(await rels(page, ids))).toEqual([0, 0]);
  expect(Math.round(Math.min(...(await rels(page, ids)).map((r) => r.distanceFromWallStart)))).toBe(Math.round(firstStart));

  // One undo step brings the old gaps back.
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(async () => gaps(await rels(page, ids))).toEqual(gaps(before));

  // ⌥H: evenly spread between the outer two.
  expect(await page.evaluate(() => window.__rfEditorDebug!.getSelection().length)).toBe(3);
  await page.keyboard.press('Alt+KeyH');
  await expect.poll(async () => { const g = gaps(await rels(page, ids)); return Math.abs(g[0] - g[1]) <= 1; }).toBe(true);

  // Raise one unit 200 mm, then in the wall view: right-click → "Samma höjd över golv".
  const raised = ids[1];
  await page.evaluate((id) => {
    const d = window.__rfEditorDebug!;
    const s = d.getShapes().find((x) => x.id === id) as unknown as { wallRelative: Rel; metadata: Record<string, unknown> };
    d.execute('shape.update', { id, updates: { wallRelative: { ...s.wallRelative, elevationBottom: 200 }, metadata: { ...s.metadata, elevationBottom: 200 } } });
  }, raised);
  await page.keyboard.press('Escape');
  await keep(page);
  const onWall = await toPage(page, c.x + 100, c.y + 200);
  await page.mouse.dblclick(onWall.x, onWall.y);
  await page.getByTestId('wall-details-show-elevation').click();
  await expect(page.locator('[data-elevation-objects]')).toHaveAttribute('data-elevation-objects', '3');
  await page.evaluate((ids) => (window as unknown as { __keepDbg: Dbg }).__keepDbg.select(ids), ids);
  const box = await page.evaluate((id) => {
    type N = { getClientRect: () => { x: number; y: number; width: number; height: number }; getStage: () => { container: () => HTMLElement } };
    for (const st of (window as unknown as { Konva: { stages: { findOne: (sel: string) => N | undefined }[] } }).Konva.stages) {
      const n = st.findOne(`.elev-obj-${id}`);
      if (n) { const r = n.getClientRect(); const k = n.getStage().container().getBoundingClientRect(); return { x: k.left + r.x + r.width / 2, y: k.top + r.y + r.height / 2 }; }
    }
    return null;
  }, ids[0]);
  await page.mouse.click(box!.x, box!.y, { button: 'right' });
  await page.getByTestId('3d-fold-build').click();
  await page.getByTestId('arrange-align-bottom').click();
  await expect.poll(async () => (await rels(page, ids)).map((r) => r.elevationBottom ?? 0)).toEqual([0, 0, 0]);

  // ⌥W in the wall view: same top edge (the raised one goes back up only if it was the highest).
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(async () => (await rels(page, [raised]))[0].elevationBottom).toBe(200);
  await page.mouse.click(10, 10); // a click outside the menu
  await page.keyboard.press('Alt+KeyW');
  await expect.poll(async () => (await rels(page, ids)).map((r) => r.elevationBottom ?? 0)).toEqual([200, 200, 200]);
});

test('ordna fritt: samma vänsterkant i planen, som den första tar mått och utseende', async ({ page }) => {
  const c = await setup(page);
  // Two free cabinets in the middle of the floor, different x.
  await drop(page, c.x - 80, c.y - 40);
  await drop(page, c.x + 60, c.y + 60);
  await expect.poll(async () => (await cabinetIds(page)).length).toBe(2);
  const ids = await cabinetIds(page);
  const placed = await page.evaluate((ids) => ids.map((id) => {
    const s = window.__rfEditorDebug!.getShapes().find((x) => x.id === id) as unknown as { wallRelative?: unknown; metadata: { placementX: number } };
    return { free: !s.wallRelative, x: s.metadata.placementX };
  }), ids);
  test.skip(placed.some((p) => !p.free), 'dropped against a wall; free arrange needs free objects');

  await page.keyboard.press('Escape');
  await page.evaluate((ids) => window.__rfEditorDebug!.select(ids), ids);
  await page.keyboard.press('Alt+KeyA');
  await expect.poll(() => page.evaluate((ids) => ids.map((id) => Math.round((window.__rfEditorDebug!.getShapes().find((x) => x.id === id) as unknown as { metadata: { placementX: number } }).metadata.placementX)), ids))
    .toEqual([Math.round(Math.min(...placed.map((p) => p.x))), Math.round(Math.min(...placed.map((p) => p.x)))]);

  // The second is made wider, then ⌥M makes it like the first again.
  await page.evaluate((id) => {
    const d = window.__rfEditorDebug!;
    const s = d.getShapes().find((x) => x.id === id) as unknown as { metadata: Record<string, unknown> };
    d.execute('shape.update', { id, updates: { metadata: { ...s.metadata, customWidthMM: 900, handle: 'knob' } } });
  }, ids[1]);
  await page.keyboard.press('Alt+KeyM');
  const meta = (id: string) =>
    page.evaluate((id) => (window.__rfEditorDebug!.getShapes().find((x) => x.id === id) as unknown as { metadata: { customWidthMM?: number; handle?: string } }).metadata, id);
  const firstHandle = (await meta(ids[0])).handle ?? null;
  await expect.poll(async () => { const m = await meta(ids[1]); return [m.customWidthMM !== 900, m.handle ?? null]; }).toEqual([true, firstHandle]);
});
