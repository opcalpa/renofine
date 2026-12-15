/**
 * Several loose boards selected in 3D with the mouse (Carl 9 dec): Shift-click adds a part and Shift-drag pans the view
 * without moving anything; a Shift-click that misses a part and lands on the floor or the wall behind leaves the
 * selection as it was.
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

test('3D: Shift-klick markerar lösa skivor en i taget; en miss på golvet eller väggen bakom ändrar inte markeringen', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const { c, ppm } = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    const ppm = (window.__rfEditorDebug!.getScale() as { pixelsPerMm: number }).pixelsPerMm;
    return { c: { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom }, ppm };
  });
  // A room 5 000 × 4 000 mm round the middle, walls 120 thick.
  const half = { x: 2500 * ppm, y: 2000 * ppm };
  await page.evaluate(([c, h]) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - h.x, y: c.y - h.y }, { x: c.x + h.x, y: c.y - h.y }, { x: c.x + h.x, y: c.y + h.y }, { x: c.x - h.x, y: c.y + h.y }, { x: c.x - h.x, y: c.y - h.y }],
      thicknessMM: 120,
    });
  }, [c, half] as const);
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Sovrum');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();
  const eastFace = (c.x / ppm) + 2500 - 60;

  // The bed cabinet: two sides, a shelf and a lid, made one furniture; a tall cabinet with its side to the east wall.
  const ids = await page.evaluate(([c, ppm]) => {
    const d = window.__rfEditorDebug!;
    const parts = [
      { x: -390.5, w: 19, h: 800, b: 0 },
      { x: 390.5, w: 19, h: 800, b: 0 },
      { x: 0, w: 762, h: 19, b: 300 },
      { x: 0, w: 800, h: 19, b: 800 },
    ];
    const at = { x: c.x - 800 * ppm, y: c.y - 600 * ppm };
    const made = parts.map((p) => {
      const id = (d.placeObject('custom_box', { x: at.x + p.x * ppm, y: at.y }) as unknown as { id: string }).id;
      const s = (d.getShapes() as unknown as { id: string; metadata: Record<string, unknown> }[]).find((x) => x.id === id)!;
      d.execute('shape.update', {
        id,
        updates: {
          rotation: 0,
          wallRelative: undefined,
          metadata: { ...s.metadata, placementX: at.x + p.x * ppm, placementY: at.y, rotation: 0, customWidthMM: p.w, customDepthMM: 600, elevationHeight: p.h, elevationBottom: p.b },
        },
      });
      return id;
    });
    const cab = (d.placeObject('tall_cabinet', { x: c.x + 800 * ppm, y: c.y + 1500 * ppm }) as unknown as { id: string }).id;
    const s = (d.getShapes() as unknown as { id: string; metadata: Record<string, unknown> }[]).find((x) => x.id === cab)!;
    d.execute('shape.update', { id: cab, updates: { rotation: 0, wallRelative: undefined, metadata: { ...s.metadata, placementX: c.x + 800 * ppm, placementY: c.y + 1500 * ppm, rotation: 0 } } });
    d.select([]);
    return { parts: made, cab };
  }, [c, ppm] as const);
  expect(ids.parts.every(Boolean) && !!ids.cab).toBe(true);

  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect.poll(() => call(page, 'counts'), { timeout: 60000 }).toMatchObject({ objects: 5 });
  await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 30000 });
  const l0 = await sizeOf(page, ids.parts[3]);
  await page.evaluate(([x, z]) => (window as unknown as { __rf3d: Look }).__rf3d.look([x, 2600, z + 2600], [x, 400, z]), [l0.x, l0.z] as const);
  await page.waitForTimeout(500);
  const box = (await page.locator('canvas').last().boundingBox())!;
  const sel = async () => ((await call<string[]>(page, 'selectedIds')) ?? []).slice().sort();
  const clickOn = async (p: [number, number, number], shift: boolean) => {
    const at = await screenAt(page, p);
    if (shift) await page.keyboard.down('Shift');
    await page.mouse.click(box.x + at.x, box.y + at.y);
    if (shift) await page.keyboard.up('Shift');
  };
  // The lid, then the shelf with Shift: both selected, nothing moved.
  const shelf = await sizeOf(page, ids.parts[2]);
  await clickOn([l0.x, l0.bottom + l0.height, l0.z], false);
  await expect.poll(sel).toEqual([ids.parts[3]]);
  await page.waitForTimeout(400);
  await clickOn([shelf.x, shelf.bottom + shelf.height, shelf.z + 200], true);
  await expect.poll(sel).toEqual([ids.parts[2], ids.parts[3]].sort());
  // A Shift-click that misses: on the floor beside the furniture, and on the north wall behind it.
  await page.waitForTimeout(400);
  await clickOn([l0.x + 900, 0, l0.z + 400], true);
  await page.waitForTimeout(400);
  const north = (c.y / ppm) - 2000 + 60;
  await clickOn([l0.x - 900, 1500, north], true);
  await page.waitForTimeout(600);
  expect(await sel()).toEqual([ids.parts[2], ids.parts[3]].sort());
  expect(Math.round((await sizeOf(page, ids.parts[3])).x)).toBe(Math.round(l0.x));
});
