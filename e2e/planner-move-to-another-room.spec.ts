/**
 * Moving a thing into another room (dom 11 dec, BACKLOG move-thing-to-another-room-2026-12-11), with a real mouse, the
 * way Carl met it: a cabinet that had ended up in the living room would not go back into the bedroom. In 3D the hand on
 * the floor of the next room takes it there; Klipp ut and Klistra in put it where the pointer is.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ timeout: 240_000 });

type P2 = { x: number; y: number };
type Size = { width: number; depth: number; height: number; bottom: number; x: number; z: number };
type Look = { look: (from: [number, number, number], at: [number, number, number]) => void };

const call = <T,>(page: Page, method: string, ...args: unknown[]) =>
  page.evaluate(
    ([m, a]) => {
      const s = (window as unknown as { __rf3dScene?: Record<string, (...x: unknown[]) => unknown> }).__rf3dScene;
      return (s ? s[m as string](...(a as unknown[])) : null) as unknown;
    },
    [method, args] as const,
  ) as Promise<T | null>;
const sizeOf = async (page: Page, id: string) => (await call<Size>(page, 'sizeOf', id))!;
const screenAt = async (page: Page, p: [number, number, number]) => (await call<P2>(page, 'screenAt', ...p))!;

async function nameRoomIfAsked(page: Page, name: string) {
  const naming = page.getByRole('dialog');
  if (await naming.getByPlaceholder(/Vardagsrum/).isVisible().catch(() => false)) {
    await naming.getByPlaceholder(/Vardagsrum/).fill(name);
    await naming.getByRole('button', { name: 'Spara' }).click();
    await expect(naming).toBeHidden();
  }
}

test('3D: skåpet dras till golvet i rummet bredvid och hamnar där; Klipp ut + Klistra in lägger det där pekaren står', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const { c, ppm } = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    const ppm = (window.__rfEditorDebug!.getScale() as { pixelsPerMm: number }).pixelsPerMm;
    return { c: { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom }, ppm };
  });
  // Two rooms, 3 000 × 4 000 mm each, a wall between them at the middle (x = c), walls 120 thick.
  const h = { x: 3000 * ppm, y: 2000 * ppm };
  await page.evaluate(([c, h]) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - h.x, y: c.y - h.y }, { x: c.x + h.x, y: c.y - h.y }, { x: c.x + h.x, y: c.y + h.y }, { x: c.x - h.x, y: c.y + h.y }, { x: c.x - h.x, y: c.y - h.y }],
      thicknessMM: 120,
    });
  }, [c, h] as const);
  await nameRoomIfAsked(page, 'Vardagsrum');
  await page.evaluate(([c, h]) => {
    window.__rfEditorDebug!.execute('wall.draw', { points: [{ x: c.x, y: c.y - h.y }, { x: c.x, y: c.y + h.y }], thicknessMM: 120 });
  }, [c, h] as const);
  await nameRoomIfAsked(page, 'Sovrum');
  const rooms = await page.evaluate(() => (window.__rfEditorDebug!.getShapes() as unknown as { type: string }[]).filter((s) => s.type === 'room').length);
  expect(rooms, 'mellanväggen delar planen i två rum').toBe(2);
  const midMM = c.x / ppm;

  // A tall cabinet in the west room, 1 500 mm from the middle wall.
  const cab = await page.evaluate(([c, ppm]) => {
    const d = window.__rfEditorDebug!;
    const id = (d.placeObject('tall_cabinet', { x: c.x - 1500 * ppm, y: c.y }) as unknown as { id: string }).id;
    const s = (d.getShapes() as unknown as { id: string; metadata: Record<string, unknown> }[]).find((x) => x.id === id)!;
    d.execute('shape.update', { id, updates: { rotation: 0, wallRelative: undefined, metadata: { ...s.metadata, placementX: c.x - 1500 * ppm, placementY: c.y, rotation: 0 } } });
    d.select([]);
    return id;
  }, [c, ppm] as const);

  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect.poll(() => call(page, 'counts'), { timeout: 60000 }).toMatchObject({ objects: 1 });
  await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 30000 });
  const c0 = await sizeOf(page, cab);
  // From high above the middle wall: the sight line to the east room's floor passes over the wall.
  await page.evaluate(([x, z]) => (window as unknown as { __rf3d: Look }).__rf3d.look([x, 9000, z + 1500], [x, 0, z]), [midMM, c0.z] as const);
  await page.waitForTimeout(500);
  const box = (await page.locator('canvas').last().boundingBox())!;

  await expect(async () => {
    const at = await screenAt(page, [c0.x, c0.bottom + c0.height, c0.z]);
    await page.mouse.click(box.x + at.x, box.y + at.y);
    await expect.poll(() => call<string[]>(page, 'selectedIds'), { timeout: 2000 }).toEqual([cab]);
  }).toPass({ timeout: 30000 });

  // 1. The hand goes over the middle wall to the east room's floor, 1 500 mm past it: the cabinet goes there.
  const from = await screenAt(page, [c0.x, c0.bottom + c0.height, c0.z]);
  const to = await screenAt(page, [midMM + 1500, c0.bottom + c0.height, c0.z]);
  await page.mouse.move(box.x + from.x, box.y + from.y);
  await page.mouse.down();
  await page.mouse.move(box.x + to.x, box.y + to.y, { steps: 40 });
  await expect(page.getByText(/Flyttas till /)).toBeVisible();
  await page.mouse.up();
  const c1 = await sizeOf(page, cab);
  expect(c1.x - c1.width / 2, 'skåpet står i sovrummet, utanför mellanväggen').toBeGreaterThan(midMM + 60 - 1);
  expect(c1.x).toBeLessThan(midMM + 3000);

  // 2. Klipp ut, the pointer on the west room's floor, Klistra in: one cabinet, in the west room by the pointer.
  await page.keyboard.press('Meta+x');
  await expect.poll(async () => ((await call<{ id: string }[]>(page, 'objects')) ?? []).length).toBe(0);
  const spot = await screenAt(page, [midMM - 1200, 0, c0.z + 500]);
  await page.mouse.move(box.x + spot.x, box.y + spot.y, { steps: 5 });
  await page.keyboard.press('Meta+v');
  await expect.poll(async () => ((await call<{ id: string }[]>(page, 'objects')) ?? []).length).toBe(1);
  const pasted = ((await call<{ id: string }[]>(page, 'objects')) ?? [])[0].id;
  const c2 = await sizeOf(page, pasted);
  expect(c2.x + c2.width / 2, 'inklistrat i vardagsrummet').toBeLessThan(midMM - 60 + 1);
  expect(Math.abs(c2.x - (midMM - 1200))).toBeLessThan(400);
  expect(Math.abs(c2.z - (c0.z + 500))).toBeLessThan(400);
});
