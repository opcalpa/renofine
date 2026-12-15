/**
 * A move moves (dom 8 dec, docs/beslut-fable-2026-12-08-placeringens-tre-fragor.md), in 3D with a real mouse, the way
 * Carl met the faults: his bed cabinet held by the lid and pushed into the wall stays one piece and stops at the wall;
 * a tall cabinet standing with its side to the wall is pushed into it and neither turns nor goes to the next room; an
 * Alt-drag copies the whole furniture; the arrows and Rotera 90° take the whole furniture.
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
const rotationOf = async (page: Page, id: string) => (await call<number>(page, 'rotationOf', id))!;
const screenAt = async (page: Page, p: [number, number, number]) => (await call<P2>(page, 'screenAt', ...p))!;

/** The parts' places among themselves, mm, from the first part. */
async function layout(page: Page, ids: string[]) {
  const s = await Promise.all(ids.map((id) => sizeOf(page, id)));
  return s.map((p) => ({ dx: Math.round(p.x - s[0].x), dz: Math.round(p.z - s[0].z), bottom: p.bottom }));
}

test('3D: sängskåpet hålls i locket och trycks mot väggen: det håller ihop och stannar vid väggen; skåpet med sidan mot väggen vrids inte och går inte igenom', async ({ page }) => {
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
    d.execute('selection.group', { ids: made, name: 'Sängskåp' });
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
  const lid = ids.parts[3];
  const l0 = await sizeOf(page, lid);
  const lookDown = () => page.evaluate(([x, z]) => (window as unknown as { __rf3d: Look }).__rf3d.look([x, 6500, z + 2500], [x, 0, z]), [(l0.x + eastFace) / 2, l0.z + 600] as const);
  await lookDown();
  await page.waitForTimeout(500);
  const box = (await page.locator('canvas').last().boundingBox())!;

  // 1. Click the lid: the whole furniture is selected. Then the hand on the lid pushes it 600 mm past the east wall.
  const before = await layout(page, ids.parts);
  await expect(async () => {
    const at = await screenAt(page, [l0.x, l0.bottom + l0.height, l0.z]);
    await page.mouse.click(box.x + at.x, box.y + at.y);
    await expect.poll(async () => ((await call<string[]>(page, 'selectedIds')) ?? []).length, { timeout: 2000 }).toBe(4);
  }).toPass({ timeout: 30000 });
  // The whole furniture gets its name, size and row, as one thing does (blind review 8 dec).
  await expect(page.getByTestId('3d-furniture-name')).toContainText('Sängskåp');
  await expect(page.getByTestId('3d-furniture-size')).toContainText('800 × 600 × 819 mm');
  const from = await screenAt(page, [l0.x, l0.bottom + l0.height, l0.z]);
  const to = await screenAt(page, [eastFace + 600, l0.bottom + l0.height, l0.z]);
  await page.mouse.move(box.x + from.x, box.y + from.y);
  await page.mouse.down();
  await page.mouse.move(box.x + to.x, box.y + to.y, { steps: 40 });
  await page.mouse.up();
  await expect.poll(async () => Math.round((await sizeOf(page, lid)).x)).not.toBe(Math.round(l0.x));
  expect(await layout(page, ids.parts)).toEqual(before);
  for (const id of ids.parts) expect(await rotationOf(page, id)).toBe(0);
  const right = await sizeOf(page, ids.parts[1]);
  // Against the wall, in this room: the right side's outer face on the wall face.
  expect(right.x + right.width / 2).toBeLessThanOrEqual(eastFace + 1);
  expect(right.x + right.width / 2).toBeGreaterThan(eastFace - 20);

  // 2. The arrows move the whole furniture, 100 mm with Shift, away from the wall.
  const beforeArrow = (await sizeOf(page, ids.parts[0])).x;
  await page.keyboard.press('Shift+ArrowLeft');
  await expect.poll(async () => Math.round(Math.abs((await sizeOf(page, ids.parts[0])).x - beforeArrow))).toBe(100);
  expect(await layout(page, ids.parts)).toEqual(before);

  // 3. Alt-drag on the lid: a whole copy (four boards), the original stays put.
  const origX = (await sizeOf(page, lid)).x;
  const l1 = await sizeOf(page, lid);
  const a = await screenAt(page, [l1.x, l1.bottom + l1.height, l1.z]);
  const b = await screenAt(page, [l1.x, l1.bottom + l1.height, l1.z + 1200]);
  await page.mouse.move(box.x + a.x, box.y + a.y);
  await page.keyboard.down('Alt');
  await page.mouse.down();
  await page.mouse.move(box.x + b.x, box.y + b.y, { steps: 25 });
  await page.mouse.up();
  await page.keyboard.up('Alt');
  const boardsNow = async () => ((await call<{ id: string }[]>(page, 'objects')) ?? []).map((o) => o.id).filter((id) => id !== ids.cab);
  await expect.poll(async () => (await boardsNow()).length).toBe(8);
  expect(Math.round((await sizeOf(page, lid)).x)).toBe(Math.round(origX));
  const copyIds = (await boardsNow()).filter((id) => !ids.parts.includes(id));
  const copyGroups = new Set(await Promise.all(copyIds.map((id) => call<string>(page, 'groupOf', id))));
  expect(copyGroups.size).toBe(1);
  expect([...copyGroups][0]).not.toBe(await call<string>(page, 'groupOf', ids.parts[0]));
  expect(copyIds).toHaveLength(4);

  // 4. Rotera 90° in the furniture's row turns the whole furniture (the original, not the copy that was selected).
  await page.keyboard.press('Escape');
  await expect.poll(async () => ((await call<string[]>(page, 'selectedIds')) ?? []).length).toBe(0);
  await expect(page.getByTestId('3d-furniture-name')).toBeHidden();
  await expect(async () => {
    const l = await sizeOf(page, lid);
    const at = await screenAt(page, [l.x, l.bottom + l.height, l.z]);
    await page.mouse.click(box.x + at.x, box.y + at.y);
    await expect.poll(async () => ((await call<string[]>(page, 'selectedIds')) ?? []).slice().sort(), { timeout: 2000 }).toEqual(ids.parts.slice().sort());
  }).toPass({ timeout: 30000 });
  await expect(page.getByTestId('3d-furniture-name').getByTestId('3d-row-rotate')).toBeVisible();
  await page.getByTestId('3d-furniture-name').getByTestId('3d-row-rotate').click();
  await expect.poll(async () => Promise.all(ids.parts.map((id) => rotationOf(page, id)))).toEqual([90, 90, 90, 90]);

  // 5. The tall cabinet, its side to the east wall, pushed 800 mm past it: no turn, stops at the face in this room.
  await page.keyboard.press('Escape');
  const c0 = await sizeOf(page, ids.cab);
  const r0 = await rotationOf(page, ids.cab);
  await page.evaluate(([x, z]) => (window as unknown as { __rf3d: Look }).__rf3d.look([x, 6500, z + 2500], [x, 0, z]), [(c0.x + eastFace) / 2, c0.z] as const);
  await page.waitForTimeout(500);
  await expect(async () => {
    const at = await screenAt(page, [c0.x, c0.bottom + c0.height, c0.z]);
    await page.mouse.click(box.x + at.x, box.y + at.y);
    await expect.poll(() => call<string[]>(page, 'selectedIds'), { timeout: 2000 }).toEqual([ids.cab]);
  }).toPass({ timeout: 30000 });
  const cf = await screenAt(page, [c0.x, c0.bottom + c0.height, c0.z]);
  const ct = await screenAt(page, [eastFace + 800, c0.bottom + c0.height, c0.z]);
  await page.mouse.move(box.x + cf.x, box.y + cf.y);
  await page.mouse.down();
  await page.mouse.move(box.x + ct.x, box.y + ct.y, { steps: 40 });
  await page.mouse.up();
  await expect.poll(async () => Math.round((await sizeOf(page, ids.cab)).x)).not.toBe(Math.round(c0.x));
  expect(await rotationOf(page, ids.cab)).toBe(r0);
  const c1 = await sizeOf(page, ids.cab);
  const halfX = r0 % 180 === 0 ? c1.width / 2 : c1.depth / 2;
  expect(c1.x + halfX).toBeLessThanOrEqual(eastFace + 1);
  expect(c1.x + halfX).toBeGreaterThan(eastFace - 20);
});
