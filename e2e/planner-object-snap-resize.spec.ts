/**
 * Objects against walls and against each other (the kitchen case): a cabinet
 * dropped by a wall stands on the side it was dropped, with its back on the
 * wall's FACE (not its centre line) and turned to face the room; along the
 * wall it stops at the corner wall's face and snaps edge to edge with the
 * next unit, with blue distance guides while dragging; and the grips on its
 * sides resize it in 50 mm steps, the other side staying put, as one undo.
 *
 * Geometry: one 6 m wall (120 mm thick) running +x, and a 200 mm wall across
 * its left end — so the corner face is 100 mm in from the wall's start.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

interface Rel {
  wallId: string;
  distanceFromWallStart: number;
  perpendicularOffset: number;
  width: number;
  depth: number;
}
type Obj = { id: string; rotation?: number; wallRelative?: Rel; metadata?: { unifiedObjectId?: string } };

const objects = (page: Page) =>
  page.evaluate(
    () =>
      window
        .__rfEditorDebug!.getShapes()
        .filter((s) => (s as Obj).metadata?.unifiedObjectId) as unknown as Obj[]
  );
const relOf = async (page: Page, id: string) => (await objects(page)).find((o) => o.id === id)!.wallRelative!;

/** World → client px on the plan canvas. */
async function toScreen(page: Page, p: { x: number; y: number }) {
  return page.evaluate((p) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + p.x * v.zoom + v.panX, y: r.top + p.y * v.zoom + v.panY };
  }, p);
}

async function drop(page: Page, definitionId: string, world: { x: number; y: number }) {
  const at = await toScreen(page, world);
  await page.evaluate(
    ({ definitionId, at }) => {
      const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
      const dt = new DataTransfer();
      dt.setData('application/x-renofine-object', definitionId);
      for (const type of ['dragover', 'drop']) {
        container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, clientX: at.x, clientY: at.y }));
      }
    },
    { definitionId, at }
  );
  await page.keyboard.press('Escape');
  const all = await objects(page);
  return all[all.length - 1].id;
}

test('skåp mot vägg: rätt sida, bakkant mot väggytan, kant i kant och handtag i 50 mm-steg', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });

  // Walls around the middle of the view (world units: 0.1 per mm).
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  await page.evaluate((c) => {
    const d = window.__rfEditorDebug!;
    d.execute('wall.draw', { points: [{ x: c.x - 300, y: c.y }, { x: c.x + 300, y: c.y }], thicknessMM: 120 });
    d.execute('wall.draw', { points: [{ x: c.x - 300, y: c.y - 200 }, { x: c.x - 300, y: c.y + 200 }], thicknessMM: 200 });
  }, c);

  // Below the wall is its + side, above its − side.
  const below = await drop(page, 'base_cabinet', { x: c.x - 150, y: c.y + 40 });
  const above = await drop(page, 'base_cabinet', { x: c.x - 150, y: c.y - 40 });
  const b = await relOf(page, below);
  const a = await relOf(page, above);
  expect(b.perpendicularOffset, 'back on the face (60 = 120/2), not the centre line').toBeCloseTo(60, 0);
  expect(a.perpendicularOffset, 'other side: its front edge is stored').toBeCloseTo(-60 - a.depth, 0);
  const aboveShape = (await objects(page)).find((o) => o.id === above)!;
  expect(((aboveShape.rotation ?? 0) % 360 + 360) % 360, 'turned to face its room').toBeCloseTo(180, 0);

  // A second unit dropped further along, then dragged to ~20 mm from the first: it snaps flush.
  const next = await drop(page, 'base_cabinet', { x: c.x + 50, y: c.y + 40 });
  const n0 = await relOf(page, next);
  const from = await toScreen(page, { x: c.x + 50, y: c.y + 40 });
  const gapEnd = b.distanceFromWallStart + b.width + 20;
  const shiftWorld = (gapEnd - n0.distanceFromWallStart) * 0.1;
  const to = await toScreen(page, { x: c.x + 50 + shiftWorld, y: c.y + 40 });
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(from.x + ((to.x - from.x) * i) / 8, from.y);
  const guides = await page.evaluate(() => window.__rfEditorDebug!.getUi().snapGuides);
  expect(guides.some((g) => (g as { kind?: string }).kind === 'distance'), 'blue distance guide while dragging').toBe(true);
  await page.mouse.up();
  const n1 = await relOf(page, next);
  expect(n1.distanceFromWallStart, 'edge to edge with the first unit').toBeCloseTo(b.distanceFromWallStart + b.width, 3);

  // Pushed into the corner, the first unit stops at the cross wall's face
  // (200/2 = 100 mm in), not inside that wall.
  const bStart = await toScreen(page, { x: c.x - 150, y: c.y + 40 });
  const corner = await toScreen(page, { x: c.x - 290, y: c.y + 40 });
  await page.mouse.move(bStart.x, bStart.y);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(bStart.x + ((corner.x - bStart.x) * i) / 8, bStart.y);
  await page.mouse.up();
  expect((await relOf(page, below)).distanceFromWallStart).toBeCloseTo(100, 0);

  // A door at 4 500 mm on the wall (4 050–4 950): the second unit dragged onto
  // it stops at the frame, never over it; the toolbar is out of the way meanwhile.
  await page.evaluate((wallId) => window.__rfEditorDebug!.execute('opening.add', { wallId, t: 0.75, kind: 'door', widthMM: 900 }), b.wallId);
  const n2 = await relOf(page, next);
  const nFrom = await toScreen(page, { x: c.x - 300 + (n2.distanceFromWallStart + n2.width / 2) * 0.1, y: c.y + 40 });
  const nTo = await toScreen(page, { x: c.x - 300 + 420, y: c.y + 40 }); // centre at 4 200: inside the door
  await page.mouse.move(nFrom.x, nFrom.y);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(nFrom.x + ((nTo.x - nFrom.x) * i) / 8, nFrom.y);
  await expect(page.getByTestId('selection-toolbar')).toHaveCount(0);
  await page.mouse.up();
  const n3 = await relOf(page, next);
  expect(n3.distanceFromWallStart + n3.width, 'stops at the door frame').toBeLessThanOrEqual(4050 + 1);
  expect(n3.distanceFromWallStart + n3.width).toBeGreaterThan(4050 - 1);
  await expect(page.getByTestId('selection-toolbar')).toHaveCount(1);

  // The right grip of the corner unit (room beside it): 50 mm steps, its start stays, one undo.
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), below);
  const grip = await page.evaluate((id) => {
    const st = (window as unknown as { Konva: { stages: { findOne: (f: (n: { attrs: { name?: string } }) => boolean) => { getClientRect: () => { x: number; y: number; width: number; height: number } } | undefined; container: () => HTMLElement }[] } }).Konva.stages[0];
    const n = st.findOne((x) => x.attrs.name === `objresize:${id}:right`);
    if (!n) return null;
    const r = n.getClientRect();
    const box = st.container().getBoundingClientRect();
    return { x: box.left + r.x + r.width / 2, y: box.top + r.y + r.height / 2 };
  }, below);
  expect(grip, 'width grip drawn on the selected unit').toBeTruthy();
  const zoom = await page.evaluate(() => window.__rfEditorDebug!.getView().zoom);
  const before = await relOf(page, below);
  await page.mouse.move(grip!.x, grip!.y);
  await page.mouse.down();
  for (let i = 1; i <= 6; i++) await page.mouse.move(grip!.x + (17 * zoom * i) / 6, grip!.y);
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug!.getUi().draftLabel)).toMatch(/mm$/);
  await page.mouse.up();
  const after = await relOf(page, below);
  expect(after.width).toBeGreaterThan(before.width);
  expect(after.width % 50).toBe(0);
  expect(after.distanceFromWallStart).toBeCloseTo(before.distanceFromWallStart, 3);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(async () => (await relOf(page, below)).width).toBe(before.width);
});
