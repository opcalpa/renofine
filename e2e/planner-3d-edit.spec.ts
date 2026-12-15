/**
 * Grips and several selected in 3D (planner-3d-edit-objects skiva 3,
 * planner-multiselect-bulk-actions-all-views skiva D), measured through the
 * scene and the shared store, not the pixels:
 * - one selected object shows its name and its grips; the right grip pulled
 *   out makes it wider with the other side still, the top grip higher; each
 *   drag is ONE Ångra
 * - a wall cabinet has a grip under it; right-click "Markera likadana" takes
 *   both wall cabinets, the grips go, and dragging one moves both along the
 *   wall; Shift-click adds another; a double-click opens the panel for all
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ timeout: 150_000 });

type P2 = { x: number; y: number };
type Size = { width: number; depth: number; height: number; bottom: number; x: number; z: number };
type Grip = { edge: string; at: [number, number, number] };
type Look = { look: (from: [number, number, number], at: [number, number, number]) => void };

const call = <T,>(page: Page, method: string, ...args: unknown[]) =>
  page.evaluate(
    ([m, a]) => {
      const s = (window as unknown as { __rf3dScene?: Record<string, (...x: unknown[]) => unknown> }).__rf3dScene;
      return (s ? s[m as string](...(a as unknown[])) : null) as unknown;
    },
    [method, args] as const,
  ) as Promise<T | null>;
const sizeOf = (page: Page, id: string) => call<Size>(page, 'sizeOf', id);
const screenAt = (page: Page, p: [number, number, number]) => call<P2>(page, 'screenAt', ...p);

/** Press a grip and pull it to where a scene point lies on the screen. */
/** `anchor`: the grip's own point when it is drawn beside it (the lift arrow over the top): the pointer moves by as much. */
async function pullGrip(page: Page, edge: string, to: [number, number, number], anchor?: [number, number, number]) {
  const grip = page.getByTestId(`3d-grip-${edge}`);
  // The view may still glide after a selection: press where the grip stands still.
  let from = (await grip.boundingBox())!;
  await expect.poll(async () => {
    await page.waitForTimeout(150);
    const now = await grip.boundingBox();
    const still = !!now && !!from && Math.abs(now.x - from.x) < 0.5 && Math.abs(now.y - from.y) < 0.5;
    if (now) from = now;
    return still;
  }).toBe(true);
  const canvas = (await page.locator('canvas').last().boundingBox())!;
  const target = (await screenAt(page, to))!;
  const fx = from.x + from.width / 2, fy = from.y + from.height / 2;
  const a = anchor ? (await screenAt(page, anchor))! : null;
  await page.mouse.move(fx, fy);
  await page.mouse.down();
  if (a) await page.mouse.move(fx + target.x - a.x, fy + target.y - a.y, { steps: 10 });
  else await page.mouse.move(canvas.x + target.x, canvas.y + target.y, { steps: 10 });
  await expect(page.getByTestId('3d-grip-readout')).toBeVisible();
  const readout = await page.getByTestId('3d-grip-readout').textContent();
  await page.mouse.up();
  return readout?.replace(/\s/g, ' ');
}

test('3D: greppen ändrar bredd och höjd, likadana markeras och flyttas tillsammans', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - 250, y: c.y - 200 }, { x: c.x + 250, y: c.y - 200 }, { x: c.x + 250, y: c.y + 200 }, { x: c.x - 250, y: c.y + 200 }, { x: c.x - 250, y: c.y - 200 }],
      thicknessMM: 120,
    });
  }, c);
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Kök');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();
  // Two base units and two wall cabinets on the south wall, 2 m apart.
  for (const [id, dx] of [['base_cabinet', -100], ['base_cabinet', 100], ['wall_cabinet', -100], ['wall_cabinet', 100]] as const) {
    await page.evaluate(([c, id, dx]) => {
      const v = window.__rfEditorDebug!.getView();
      const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
      const rect = container.getBoundingClientRect();
      const dt = new DataTransfer();
      dt.setData('application/x-renofine-object', id as string);
      const at = { clientX: rect.left + (c.x + (dx as number)) * v.zoom + v.panX, clientY: rect.top + (c.y + 175) * v.zoom + v.panY };
      for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
    }, [c, id, dx] as const);
  }
  const ids = await page.evaluate(() => {
    const shapes = window.__rfEditorDebug!.getShapes() as unknown as { id: string; metadata?: { unifiedObjectId?: string; placementX?: number } }[];
    const of = (kind: string) => shapes.filter((s) => s.metadata?.unifiedObjectId === kind).sort((a, b) => a.metadata!.placementX! - b.metadata!.placementX!).map((s) => s.id);
    return { base: of('base_cabinet'), wall: of('wall_cabinet') };
  });
  expect(ids.base).toHaveLength(2);
  expect(ids.wall).toHaveLength(2);
  const room = await page.evaluate(() => {
    const px = window.__rfEditorDebug!.getScale().pixelsPerMm || 0.1;
    const walls = window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall') as unknown as { coordinates: { x1: number; y1: number } }[];
    const xs = walls.map((w) => w.coordinates.x1 / px), ys = walls.map((w) => w.coordinates.y1 / px);
    return { x: (Math.min(...xs) + Math.max(...xs)) / 2, z: (Math.min(...ys) + Math.max(...ys)) / 2, maxZ: Math.max(...ys) };
  });
  await page.keyboard.press('Escape');

  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect.poll(() => call(page, 'counts'), { timeout: 60000 }).toMatchObject({ objects: 4 });
  await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 30000 });
  // From the room, looking at the south wall.
  await page.evaluate((m) => (window as unknown as { __rf3d: Look }).__rf3d.look([m.x, 1700, m.z - 1200], [m.x, 900, m.maxZ]), room);
  await page.waitForTimeout(500);
  const canvas = page.locator('canvas').last();

  // A click on the first base unit: its name, grips on its sides, front and top (none behind), and the lift arrow.
  const [base1, base2] = ids.base;
  await expect(async () => {
    const box = (await canvas.boundingBox())!;
    const front = (await call<P2>(page, 'frontOf', base1))!;
    await page.mouse.click(box.x + front.x, box.y + front.y);
    await expect.poll(() => call(page, 'selectedIds'), { timeout: 2000 }).toEqual([base1]);
  }).toPass({ timeout: 30000 });
  // The name, and under it the measures every sized thing has in 3D (Carl 3 dec: "bredd och alla justerbara dimensioner").
  await expect(page.getByTestId('3d-selection-name')).toContainText('Underskåp');
  await expect(page.getByTestId('3d-selection-size')).toContainText(' × ');
  for (const edge of ['left', 'right', 'front', 'top']) await expect(page.getByTestId(`3d-grip-${edge}`)).toBeVisible();
  await expect(page.getByTestId('3d-grip-back')).toHaveCount(0);
  await expect(page.getByTestId('3d-grip-bottom')).toHaveCount(1);
  await page.getByTestId('3d-help-open').click();
  await expect(page.getByTestId('3d-help')).toContainText('små rutorna');
  await page.getByTestId('3d-help-open').click();

  // The right grip 300 mm further out: 900 wide, the left side where it was.
  const before = (await sizeOf(page, base1))!;
  const grips = (await call<Grip[]>(page, 'gripsOf', base1))!;
  const left = grips.find((g) => g.edge === 'left')!.at, right = grips.find((g) => g.edge === 'right')!.at;
  const ux = (right[0] - left[0]) / before.width, uz = (right[2] - left[2]) / before.width;
  const readout = await pullGrip(page, 'right', [right[0] + ux * 300, right[1], right[2] + uz * 300]);
  expect(readout).toBe(`Bredd ${(before.width + 300).toLocaleString('sv-SE').replace(/\s/g, ' ')} mm`);
  await expect.poll(async () => (await sizeOf(page, base1))!.width).toBe(before.width + 300);
  const wider = (await sizeOf(page, base1))!;
  // The left side stands still: the new centre is half the new width from it, along the width
  // (the grip sits on the front corner, so straight-line distance would count half the depth too).
  expect(Math.abs((wider.x - left[0]) * ux + (wider.z - left[2]) * uz)).toBeCloseTo((before.width + 300) / 2, -1);
  expect(await call(page, 'selectedIds')).toEqual([base1]);

  // The top grip 200 mm up: about 200 mm higher, on the 50 mm step as in the wall view. Then two Ångra, one per drag.
  const top = grips.find((g) => g.edge === 'top')!.at;
  await pullGrip(page, 'top', [top[0] + wider.x - before.x, top[1] + 200, top[2] + wider.z - before.z]);
  await expect.poll(async () => (await sizeOf(page, base1))!.height).toBe(Math.round((before.height + 200) / 50) * 50);
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await sizeOf(page, base1))!.height).toBe(before.height);
  expect((await sizeOf(page, base1))!.width).toBe(before.width + 300);
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await sizeOf(page, base1))!).toEqual(before);
  if (process.env.SHOT_GRIPS) await page.screenshot({ path: process.env.SHOT_GRIPS });

  // A wall cabinet: the lift arrow over it too. Right-click, "Markera alla likadana i rummet (2)".
  const [wall1, wall2] = ids.wall;
  await expect(async () => {
    const box = (await canvas.boundingBox())!;
    const front = (await call<P2>(page, 'frontOf', wall1))!;
    await page.mouse.click(box.x + front.x, box.y + front.y);
    await expect.poll(() => call(page, 'selectedIds'), { timeout: 2000 }).toEqual([wall1]);
  }).toPass({ timeout: 30000 });
  await expect(page.getByTestId('3d-grip-bottom')).toBeVisible();
  await expect(page.getByTestId('3d-grip-front')).toHaveCount(0);
  // The arrow lowers it 300 mm, the readout says how high it hangs; Ångra lifts it back.
  const hungBefore = (await sizeOf(page, wall1))!;
  const under = (await call<Grip[]>(page, 'gripsOf', wall1))!.find((g) => g.edge === 'bottom')!.at;
  const lowered = await pullGrip(page, 'bottom', [under[0], under[1] - 300, under[2]], under);
  expect(lowered).toContain('över golvet');
  await expect.poll(async () => (await sizeOf(page, wall1))!.bottom).toBe(Math.round((hungBefore.bottom - 300) / 50) * 50);
  expect((await sizeOf(page, wall1))!.height).toBe(hungBefore.height);
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await sizeOf(page, wall1))!).toEqual(hungBefore);
  const box = (await canvas.boundingBox())!;
  const front1 = (await call<P2>(page, 'frontOf', wall1))!;
  await page.mouse.click(box.x + front1.x, box.y + front1.y, { button: 'right' });
  await expect(page.getByTestId('3d-object-menu')).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/objektmeny-3d.png` });
  // The menu fits the screen: Ta bort is in sight without scrolling (dom 6 dec).
  await expect(page.getByTestId('3d-object-menu').getByTestId('menu-remove')).toBeInViewport({ ratio: 1 });
  // Markera folds out as on the plan (one menu, dom 3 dec § 1.3).
  await page.getByTestId('3d-sub-select').click();
  await page.getByTestId('3d-select-similar-room').click();
  await expect(page.getByTestId('3d-object-menu')).toBeHidden();
  await expect.poll(async () => ((await call<string[]>(page, 'selectedIds')) ?? []).slice().sort()).toEqual([wall1, wall2].sort());
  // Several selected: no grips and ONE lift arrow for them all (beslut 2 dec kväll); the help line says what works on all.
  // The height grip of the one clicked last drags them all by as much (dom 15 dec § 1.1; the ceiling relation is
  // in tests/unit/heightsTogether.test.ts: a pull upward leaves the screen at the top).
  await expect(page.getByTestId('3d-grip-top')).toHaveCount(1);
  await expect(page.getByTestId('3d-grip-bottom')).toHaveCount(1);
  const both = [await sizeOf(page, wall1), await sizeOf(page, wall2)];
  const last = ((await call<string[]>(page, 'selectedIds')) ?? []).at(-1)!;
  const topAt = (await call<Grip[]>(page, 'gripsOf', last))!.find((g) => g.edge === 'top')!.at;
  await pullGrip(page, 'top', [topAt[0], topAt[1] - 200, topAt[2]], topAt);
  await expect.poll(async () => {
    const [a, b] = [(await sizeOf(page, wall1))!, (await sizeOf(page, wall2))!];
    const da = a.height - both[0]!.height, db = b.height - both[1]!.height;
    return da === db && da <= -100;
  }).toBe(true);
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await sizeOf(page, wall1))!).toEqual(both[0]);
  expect(await sizeOf(page, wall2)).toEqual(both[1]);
  await page.getByTestId('3d-help-open').click();
  await expect(page.getByTestId('3d-help')).toContainText('2 markerade');
  await page.getByTestId('3d-help-open').click();
  // The one arrow lowers both 200 mm; one Ångra lifts both back.
  const lift1 = (await sizeOf(page, wall1))!, lift2 = (await sizeOf(page, wall2))!;
  const grip = page.getByTestId('3d-grip-bottom');
  const gb = (await grip.boundingBox())!;
  const cb = (await canvas.boundingBox())!;
  // It stands over one of them (a little above its point on the screen): measure the drag from that one's.
  const unders = await Promise.all([wall1, wall2].map(async (id) => (await call<Grip[]>(page, 'gripsOf', id))!.find((g) => g.edge === 'bottom')!.at));
  const points = await Promise.all(unders.map((u) => screenAt(page, u)));
  const k = Math.abs(gb.x + gb.width / 2 - (cb.x + points[0]!.x)) <= Math.abs(gb.x + gb.width / 2 - (cb.x + points[1]!.x)) ? 0 : 1;
  const under1 = unders[k], p1 = points[k]!;
  const down = (await screenAt(page, [under1[0], under1[1] - 200, under1[2]]))!;
  await page.mouse.move(gb.x + gb.width / 2, gb.y + gb.height / 2);
  await page.mouse.down();
  await page.mouse.move(gb.x + gb.width / 2 + down.x - p1.x, gb.y + gb.height / 2 + down.y - p1.y, { steps: 10 });
  await page.mouse.up();
  await expect.poll(async () => (await sizeOf(page, wall1))!.bottom).toBe(lift1.bottom - 200);
  expect((await sizeOf(page, wall2))!.bottom).toBe(lift2.bottom - 200);
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await sizeOf(page, wall2))!.bottom).toBe(lift2.bottom);
  expect((await sizeOf(page, wall1))!.bottom).toBe(lift1.bottom);
  if (process.env.SHOT_MULTI) await page.screenshot({ path: process.env.SHOT_MULTI });

  // Dragging one moves both along the wall, by the same distance.
  const w1 = (await sizeOf(page, wall1))!, w2 = (await sizeOf(page, wall2))!;
  const along = { x: (w2.x - w1.x) / Math.hypot(w2.x - w1.x, w2.z - w1.z), z: (w2.z - w1.z) / Math.hypot(w2.x - w1.x, w2.z - w1.z) };
  const from = (await call<P2>(page, 'frontOf', wall1))!;
  const to = (await screenAt(page, [w1.x - along.x * 400, w1.bottom + w1.height / 2, w1.z - along.z * 400]))!;
  await page.mouse.move(box.x + from.x, box.y + from.y);
  await page.mouse.down();
  await page.mouse.move(box.x + to.x, box.y + to.y, { steps: 12 });
  await page.mouse.up();
  await expect.poll(async () => Math.round(Math.hypot((await sizeOf(page, wall1))!.x - w1.x, (await sizeOf(page, wall1))!.z - w1.z))).toBeGreaterThan(200);
  const m1 = (await sizeOf(page, wall1))!, m2 = (await sizeOf(page, wall2))!;
  expect(Math.round(m2.x - m1.x)).toBe(Math.round(w2.x - w1.x));
  expect(Math.round(m2.z - m1.z)).toBe(Math.round(w2.z - w1.z));
  expect(m1.bottom).toBe(w1.bottom);
  expect(((await call<string[]>(page, 'selectedIds')) ?? []).length).toBe(2);
  // One Ångra puts both back.
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await sizeOf(page, wall2))!.x).toBe(w2.x);
  expect((await sizeOf(page, wall1))!.x).toBe(w1.x);

  // Shift-click adds a base unit; a double-click on one of them opens the panel for all three.
  await expect(async () => {
    const b = (await canvas.boundingBox())!;
    const f = (await call<P2>(page, 'frontOf', base2))!;
    await page.keyboard.down('Shift');
    await page.mouse.click(b.x + f.x, b.y + f.y);
    await page.keyboard.up('Shift');
    await expect.poll(async () => ((await call<string[]>(page, 'selectedIds')) ?? []).length, { timeout: 2000 }).toBe(3);
  }).toPass({ timeout: 30000 });
  const f2 = (await call<P2>(page, 'frontOf', wall2))!;
  await page.mouse.dblclick(box.x + f2.x, box.y + f2.y);
  await expect(page.getByTestId('multi-details-panel')).toBeVisible();
  await expect(page.getByTestId('multi-details-title')).toContainText('3');
});
