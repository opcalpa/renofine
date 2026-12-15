/**
 * Shift + drag selects in a box in 3D, and Mät works in 3D (dom 11 dec, BACKLOG box-select-in-3d-2026-12-11; beslut
 * linjalen 10 dec), with a real mouse. Carl 11 dec: "ifall jag gjort 3 hyllplan mot en vägg, ska själva väggen
 * markeras? så är ju sällan fallet" and "mäta-knappen tar mig ur 3D".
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

test('3D: Shift + dra markerar skåpen i rutan och aldrig väggen bakom; Mät mäter mellan två hörn utan att lämna 3D', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const { c, ppm } = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    const ppm = (window.__rfEditorDebug!.getScale() as { pixelsPerMm: number }).pixelsPerMm;
    return { c: { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom }, ppm };
  });
  // A wall behind where the cabinets stand: the box will cover it too.
  await page.evaluate(([c, ppm]) => {
    window.__rfEditorDebug!.execute('wall.draw', { points: [{ x: c.x - 4000 * ppm, y: c.y - 1000 * ppm }, { x: c.x + 4000 * ppm, y: c.y - 1000 * ppm }], thicknessMM: 120 });
  }, [c, ppm] as const);

  // Three tall cabinets 1 000 mm apart, and a fourth further off that the box leaves out.
  const ids = await page.evaluate(([c, ppm]) => {
    const d = window.__rfEditorDebug!;
    return [-1000, 0, 1000, 3000].map((dx) => {
      const id = (d.placeObject('tall_cabinet', { x: c.x + dx * ppm, y: c.y }) as unknown as { id: string }).id;
      const s = (d.getShapes() as unknown as { id: string; metadata: Record<string, unknown> }[]).find((x) => x.id === id)!;
      d.execute('shape.update', { id, updates: { rotation: 0, wallRelative: undefined, metadata: { ...s.metadata, placementX: c.x + dx * ppm, placementY: c.y, rotation: 0 } } });
      return id;
    });
  }, [c, ppm] as const);
  await page.evaluate(() => window.__rfEditorDebug!.select([]));
  const wallId = await page.evaluate(() => (window.__rfEditorDebug!.getShapes() as unknown as { id: string; type: string }[]).find((s) => s.type === 'wall')!.id);

  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect.poll(() => call(page, 'counts'), { timeout: 60000 }).toMatchObject({ objects: 4 });
  await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 30000 });
  const sizes = await Promise.all(ids.map((id) => sizeOf(page, id)));
  const midX = sizes[1].x, z = sizes[1].z;
  await page.evaluate(([x, z]) => (window as unknown as { __rf3d: Look }).__rf3d.look([x + 500, 1600, z + 6000], [x + 500, 1000, z]), [midX, z] as const);
  await page.waitForTimeout(500);
  const box = (await page.locator('canvas').last().boundingBox())!;

  // 1. Shift + drag, left to right, around the first three cabinets (and over the wall behind them).
  const [a, b] = [sizes[0], sizes[2]];
  const topLeft = await screenAt(page, [a.x - a.width / 2 - 150, a.bottom + a.height + 300, z]);
  const bottomRight = await screenAt(page, [b.x + b.width / 2 + 150, -100, z + b.depth / 2]);
  await page.keyboard.down('Shift');
  await page.mouse.move(box.x + topLeft.x, box.y + topLeft.y);
  await page.mouse.down();
  await page.mouse.move(box.x + bottomRight.x, box.y + bottomRight.y, { steps: 20 });
  await expect(page.getByTestId('3d-select-box')).toBeVisible();
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await expect(page.getByTestId('3d-select-box')).toHaveCount(0);
  const picked = ((await call<string[]>(page, 'selectedIds')) ?? []).slice().sort();
  expect(picked, 'de tre skåpen, inte väggen och inte det fjärde').toEqual(ids.slice(0, 3).sort());
  expect(picked).not.toContain(wallId);

  // 2. Shift + click on one of them takes it away, as before: a click is still a click.
  // (A hand needs longer than this between two gestures; the click that ends a drag is swallowed for 250 ms.)
  await page.waitForTimeout(400);
  const top1 = await screenAt(page, [sizes[1].x, sizes[1].bottom + sizes[1].height / 2, z + sizes[1].depth / 2]);
  await page.keyboard.down('Shift');
  await page.mouse.click(box.x + top1.x, box.y + top1.y);
  await page.keyboard.up('Shift');
  await expect.poll(async () => ((await call<string[]>(page, 'selectedIds')) ?? []).slice().sort()).toEqual([ids[0], ids[2]].sort());

  // 3. Mät stays in 3D: from the first cabinet's top front corner to the second's, 1 000 mm.
  await page.getByTestId('tool-measure').click();
  await expect(page.getByTestId('3d-measure-hint')).toBeVisible();
  await expect(page.getByTestId('view-switch')).toHaveAttribute('data-view', '3d');
  for (const s of [sizes[0], sizes[1]]) {
    const p = await screenAt(page, [s.x - s.width / 2, s.bottom + s.height, z + s.depth / 2]);
    await page.mouse.move(box.x + p.x + 4, box.y + p.y + 2, { steps: 3 });
    await page.mouse.click(box.x + p.x + 4, box.y + p.y + 2);
  }
  await expect(page.getByTestId('3d-measure-length').first()).toHaveText(/^1\s000 mm$/);
  // Esc twice: the measures go, then the tool.
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('3d-measure-length')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('3d-measure-hint')).toBeHidden();
});
