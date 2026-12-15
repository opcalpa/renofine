/**
 * A board stops against a board (Carl 1 dec: "jag kan inte flytta denna skiva närmre ... utan att den hoppar in i
 * köksskåpet"; "då ska det väl ta stopp"): a board turned a quarter, dragged in 3D far into another board, snaps to its
 * side and stays there, never inside.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ timeout: 150_000 });
type P2 = { x: number; y: number };
type Size = { width: number; depth: number; height: number; bottom: number; x: number; z: number };
const call = <T,>(page: Page, m: string, ...a: unknown[]) => page.evaluate(([m, a]) => { const s = (window as unknown as { __rf3dScene: Record<string, (...x: unknown[]) => unknown> }).__rf3dScene; return s[m as string](...(a as unknown[])) as unknown; }, [m, a] as const) as Promise<T>;
test('3D: en skiva som dras mot en annan skiva tar stopp mot den', async ({ page }) => {
  const rot = 90;
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => { const v = window.__rfEditorDebug!.getView(); const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect(); return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom, ppm: window.__rfEditorDebug!.getScale().pixelsPerMm }; });
  await page.evaluate((c) => window.__rfEditorDebug!.execute('wall.draw', { points: [{ x: c.x - 250, y: c.y - 200 }, { x: c.x + 250, y: c.y - 200 }, { x: c.x + 250, y: c.y + 200 }, { x: c.x - 250, y: c.y + 200 }, { x: c.x - 250, y: c.y - 200 }], thicknessMM: 120 }), c);
  const naming = page.getByRole('dialog'); await naming.getByPlaceholder(/Vardagsrum/).fill('Kök'); await naming.getByRole('button', { name: 'Spara' }).click();
  const ppm = c.ppm;
  await page.evaluate(([c, ppm]) => window.__rfEditorDebug!.placeObject('custom_box', { x: c.x - 600 * ppm, y: c.y }), [c, ppm] as const);
  await page.evaluate(([c, ppm]) => window.__rfEditorDebug!.placeObject('custom_box', { x: c.x + 400 * ppm, y: c.y }), [c, ppm] as const);
  await page.keyboard.press('Escape');
  const ids = await page.evaluate(([c, ppm, ROT]) => {
    const d = window.__rfEditorDebug!;
    const shapes = d.getShapes() as unknown as { id: string; metadata?: Record<string, unknown>; wallRelative?: unknown }[];
    const boxes = shapes.filter((s) => s.metadata?.unifiedObjectId === 'custom_box');
    const cab = boxes[0]; const b = boxes[1];
    d.execute('shape.update', { id: cab.id, updates: { metadata: { ...cab.metadata, customWidthMM: 600, customDepthMM: 600, elevationHeight: 870, elevationBottom: 0 } } });
    d.execute('object.moveTo', { id: cab.id, center: { x: c.x - 600 * ppm, y: c.y - 200 + 360 * ppm }, rotation: 0, wallRelative: null });
    d.execute('shape.update', { id: b.id, updates: { metadata: { ...b.metadata, customWidthMM: 600, customDepthMM: 18, elevationHeight: 2100, elevationBottom: 0 } } });
    d.execute('object.moveTo', { id: b.id, center: { x: c.x + 0 * ppm, y: c.y - 200 + 360 * ppm }, rotation: ROT, wallRelative: null });
    d.select([]);
    return { cab: cab.id, board: b.id, cabRel: JSON.stringify(cab.wallRelative) };
  }, [c, ppm, rot] as const);
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await page.getByTestId('3d-loading').waitFor({ state: 'hidden', timeout: 60000 });
  await page.waitForFunction(() => !!(window as unknown as { __rf3dScene?: unknown }).__rf3dScene, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  const cab = await call<Size>(page, 'sizeOf', ids.cab); let b = await call<Size>(page, 'sizeOf', ids.board);
  await page.evaluate(([b]) => (window as unknown as { __rf3d: { look: (a: number[], t: number[]) => void } }).__rf3d.look([b.x + 200, 2500, b.z + 2000], [b.x - 300, 400, b.z]), [b] as const);
  await page.waitForTimeout(1500);
  const box = (await page.locator('canvas').last().boundingBox())!;
  await expect(async () => {
    const at = await call<P2>(page, 'frontOf', ids.board);
    await page.mouse.click(box.x + at.x, box.y + at.y);
    await expect.poll(() => call(page, 'selectedIds'), { timeout: 2000 }).toEqual([ids.board]);
  }).toPass({ timeout: 30000 });
  b = await call<Size>(page, 'sizeOf', ids.board);
  const cabRight = cab.x + cab.width / 2;
  const from = await call<P2>(page, 'frontOf', ids.board);
  const o = await call<P2>(page, 'screenAt', b.x, 450, b.z + b.depth / 2);
  await page.mouse.move(box.x + from.x, box.y + from.y); await page.mouse.down();
  const gaps: number[] = [];
  for (let mm = 0; mm <= 900; mm += 20) {
    const p = await call<P2>(page, 'screenAt', b.x - mm, 450, b.z + b.depth / 2);
    await page.mouse.move(box.x + from.x + p.x - o.x, box.y + from.y + p.y - o.y);
    const n = await call<Size>(page, 'sizeOf', ids.board);
    gaps.push(Math.round(n.x - 9 - cabRight));
    if (process.env.SHOTS && mm === 340) await page.screenshot({ path: `${process.env.SHOTS}/snap-face.png` });
  }
  await page.mouse.up();
  // It came up to the side and stopped there: never inside, and at the end against it.
  expect(Math.min(...gaps)).toBeGreaterThanOrEqual(-1);
  expect(gaps[gaps.length - 1]).toBe(0);
});

/**
 * A bookcase side standing across the wall keeps its turn when dragged to it (3D-ronden 8 dec, D2, b-35): before, the wall
 * caught it and laid it flat along itself. It comes up to the wall face with its end, never into it.
 */
test('3D: en hyllsida som står tvärs mot väggen behåller vridningen när den dras dit', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => { const v = window.__rfEditorDebug!.getView(); const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect(); return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom, ppm: window.__rfEditorDebug!.getScale().pixelsPerMm }; });
  await page.evaluate((c) => window.__rfEditorDebug!.execute('wall.draw', { points: [{ x: c.x - 250, y: c.y - 200 }, { x: c.x + 250, y: c.y - 200 }, { x: c.x + 250, y: c.y + 200 }, { x: c.x - 250, y: c.y + 200 }, { x: c.x - 250, y: c.y - 200 }], thicknessMM: 120 }), c);
  const naming = page.getByRole('dialog'); await naming.getByPlaceholder(/Vardagsrum/).fill('Vardagsrum'); await naming.getByRole('button', { name: 'Spara' }).click();
  const ppm = c.ppm;
  await page.evaluate(([c, ppm]) => window.__rfEditorDebug!.placeObject('custom_box', { x: c.x, y: c.y + 300 * ppm }), [c, ppm] as const);
  await page.keyboard.press('Escape');
  const id = await page.evaluate(([c, ppm]) => {
    const d = window.__rfEditorDebug!;
    const b = (d.getShapes() as unknown as { id: string; metadata?: Record<string, unknown> }[]).find((s) => s.metadata?.unifiedObjectId === 'custom_box')!;
    // 2 100 high, 300 out into the room, 19 thick: turned 90° its 300 runs toward the back wall.
    d.execute('shape.update', { id: b.id, updates: { metadata: { ...b.metadata, customWidthMM: 300, customDepthMM: 19, elevationHeight: 2100, elevationBottom: 0, boardMount: 'upright' } } });
    d.execute('object.moveTo', { id: b.id, center: { x: c.x, y: c.y + 300 * ppm }, rotation: 90, wallRelative: null });
    d.select([]);
    return b.id;
  }, [c, ppm] as const);
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await page.getByTestId('3d-loading').waitFor({ state: 'hidden', timeout: 60000 });
  await page.waitForFunction(() => !!(window as unknown as { __rf3dScene?: unknown }).__rf3dScene, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  let b = await call<Size>(page, 'sizeOf', id);
  await page.evaluate(([b]) => (window as unknown as { __rf3d: { look: (a: number[], t: number[]) => void } }).__rf3d.look([b.x + 900, 2800, b.z + 1100], [b.x, 300, b.z - 300]), [b] as const);
  await page.waitForTimeout(1500);
  const box = (await page.locator('canvas').last().boundingBox())!;
  await expect(async () => {
    const at = await call<P2>(page, 'frontOf', id);
    await page.mouse.click(box.x + at.x, box.y + at.y);
    await expect.poll(() => call(page, 'selectedIds'), { timeout: 2000 }).toEqual([id]);
  }).toPass({ timeout: 30000 });
  b = await call<Size>(page, 'sizeOf', id);
  const from = await call<P2>(page, 'frontOf', id);
  const o = await call<P2>(page, 'screenAt', b.x, 450, b.z);
  await page.mouse.move(box.x + from.x, box.y + from.y); await page.mouse.down();
  for (let mm = 0; mm <= 3200; mm += 40) {
    const p = await call<P2>(page, 'screenAt', b.x, 450, b.z - mm);
    await page.mouse.move(box.x + from.x + p.x - o.x, box.y + from.y + p.y - o.y);
  }
  await page.mouse.up();
  await page.waitForTimeout(500);
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-plan').click();
  await page.waitForFunction(() => !!window.__rfEditorDebug, null, { timeout: 30000 });
  const after = await page.evaluate(([id, c, ppm]) => {
    const s = (window.__rfEditorDebug!.getShapes() as unknown as { id: string; wallRelative?: unknown; metadata?: Record<string, number> }[]).find((x) => x.id === id)!;
    return { rotation: s.metadata!.rotation, onWall: !!s.wallRelative, nearEdgeMM: s.metadata!.placementY / ppm - 150, wallFaceMM: (c.y - 200) / ppm + 60 };
  }, [id, c, ppm] as const);
  expect(((after.rotation % 180) + 180) % 180).toBe(90);
  expect(after.onWall).toBe(false);
  // Up to the face, never into it.
  expect(after.nearEdgeMM).toBeGreaterThanOrEqual(after.wallFaceMM - 1);
  expect(after.nearEdgeMM - after.wallFaceMM).toBeLessThan(50);
});
