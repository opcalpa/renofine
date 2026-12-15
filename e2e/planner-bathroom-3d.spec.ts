/**
 * The bathroom in 3D (object-host-ceiling-and-bath, F121 "badkar som låda i 3D"):
 * a vanity with its basin set into the top, a double vanity with two, a mirror
 * with its lamps, a wall-hung WC with the flush plate that comes with it, a
 * towel rail, a built-in tub, a shower and three downlights. Each hosted thing
 * is hosted, the scene draws every one without an error, and with SHOTS set
 * each object is photographed (SFX names the round: fore / efter).
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ locale: 'sv-SE' });
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.use({ viewport: { width: 1400, height: 900 } });

const U = 0.1;
const O = 100;
const W = 3000;
const D = 2400;
const h = 60;

type Shape = { id: string; type: string; metadata?: { host?: { id: string }; unifiedObjectId?: string } };
const shapes = (page: Page) => page.evaluate(() => window.__rfEditorDebug!.getShapes() as unknown as Shape[]);

async function drop(page: Page, defId: string, xMM: number, yMM: number): Promise<string> {
  const before = (await shapes(page)).map((s) => s.id);
  await page.evaluate(
    ({ defId, wx, wy }) => {
      const v = window.__rfEditorDebug!.getView();
      const c = document.querySelector('[data-testid="editor-v2-canvas"]')!;
      const r = c.getBoundingClientRect();
      const dt = new DataTransfer();
      dt.setData('application/x-renofine-object', defId);
      const at = { clientX: r.left + wx * v.zoom + v.panX, clientY: r.top + wy * v.zoom + v.panY };
      for (const t of ['dragover', 'drop']) c.dispatchEvent(new DragEvent(t, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
    },
    { defId, wx: O + xMM * U, wy: O + yMM * U },
  );
  await expect.poll(async () => (await shapes(page)).length).toBeGreaterThan(before.length);
  return (await shapes(page)).find((s) => !before.includes(s.id) && s.metadata?.unifiedObjectId === defId)!.id;
}

type Look = { look: (from: [number, number, number], at: [number, number, number]) => void };
const look = (page: Page, from: [number, number, number], at: [number, number, number]) =>
  page.evaluate(({ from, at }) => (window as unknown as { __rf3d: Look }).__rf3d.look(from, at), { from, at });
const sceneCount = (page: Page) =>
  page.evaluate(() => (window as unknown as { __rf3dScene?: { counts: () => { objects: number } } }).__rf3dScene?.counts().objects ?? null);

test('badrummet i 3D: kommoden med nedsänkta tvättställ, spegeln med lampor, WC:n med sin spolplatta, karet, duschen och tre downlights', async ({ page }) => {
  test.setTimeout(150000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openDemoPlanner(page, { blank: true });
  await page.evaluate(
    (pts) => window.__rfEditorDebug!.execute('wall.draw', { points: pts, thicknessMM: 120, heightMM: 2500 }),
    [[-h, -h], [W + h, -h], [W + h, D + h], [-h, D + h], [-h, -h]].map(([x, y]) => ({ x: O + x * U, y: O + y * U })),
  );
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Badrum');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();

  // North wall: the vanity (its basin comes with it), the mirror over it with two lamps, the WC, the towel rail.
  const vanity = await drop(page, 'plumbing_vanity', 600, 230);
  const mirror = await drop(page, 'plumbing_mirror', 600, 20);
  const lampL = await drop(page, 'wall_lamp', 420, 20);
  const lampR = await drop(page, 'wall_lamp', 780, 20);
  const wc = await drop(page, 'plumbing_toilet_wall_hung', 1400, 270);
  await drop(page, 'plumbing_towel_rail', 1850, 50);
  // West wall: the double vanity.
  const double = await drop(page, 'plumbing_vanity_double', 230, 1100);
  const westMirror = await drop(page, 'plumbing_mirror', 15, 1100);
  const bar = await drop(page, 'mirror_light', 15, 1100);
  // South: the built-in tub; the shower in the north-east corner.
  await drop(page, 'plumbing_bathtub_built_in', 1100, D - 375);
  await drop(page, 'plumbing_shower', W - 450, 450);
  // Three downlights in the ceiling.
  for (const x of [800, 1500, 2200]) await drop(page, 'downlight', x, 1300);

  const all = await shapes(page);
  const hostOf = (id: string) => all.find((s) => s.id === id)?.metadata?.host?.id ?? null;
  const basins = all.filter((s) => s.metadata?.unifiedObjectId === 'plumbing_basin_inset');
  expect(basins.filter((b) => b.metadata?.host?.id === vanity)).toHaveLength(1);
  expect(basins.filter((b) => b.metadata?.host?.id === double)).toHaveLength(2);
  const plate = all.find((s) => s.metadata?.unifiedObjectId === 'plumbing_flush_plate');
  expect(plate?.metadata?.host?.id).toBe(wc);
  expect(hostOf(lampL)).toBe(mirror);
  expect(hostOf(lampR)).toBe(mirror);
  expect(hostOf(bar)).toBe(westMirror);

  await page.keyboard.press('Escape');
  if (process.env.SHOTS) {
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${process.env.SHOTS}/B-0-plan-${process.env.SFX ?? 'efter'}.png` });
  }
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  // 14 dropped + 3 basins + the flush plate.
  await expect.poll(() => sceneCount(page), { timeout: 20000 }).toBe(18);
  await page.waitForTimeout(1500);
  expect(errors).toEqual([]);

  if (process.env.SHOTS) {
    const c = O / U;
    const sfx = process.env.SFX ?? 'efter';
    const shots: [string, [number, number, number], [number, number, number]][] = [
      ['rummet', [c + W - 200, 2100, c + D - 150], [c + W * 0.35, 700, c + 500]],
      ['kommod', [c + 650, 1700, c + 1500], [c + 600, 800, c + 150]],
      ['wc', [c + 1500, 1100, c + 1300], [c + 1400, 350, c + 200]],
      ['badkar', [c + 1500, 1900, c + 800], [c + 1100, 300, c + D - 375]],
      ['dusch', [c + W - 1500, 1700, c + 1700], [c + W - 450, 700, c + 450]],
      ['handdukstork', [c + 2050, 1300, c + 1200], [c + 1850, 700, c + 50]],
      ['tak', [c + 1500, 900, c + D - 200], [c + 1500, 2500, c + 1000]],
      ['dubbelkommod', [c + 1700, 1600, c + 1400], [c + 230, 800, c + 1100]],
      ['spegel', [c + 650, 1550, c + 1700], [c + 600, 1450, c + 0]],
    ];
    let n = 1;
    for (const [name, from, at] of shots) {
      await look(page, from, at);
      await page.waitForTimeout(900);
      await page.screenshot({ path: `${process.env.SHOTS}/B-${n++}-3d-${name}-${sfx}.png` });
    }
  }

  // The north wall's view: the basin's rim on the vanity's top, the lamps over the mirror, the plate over the WC.
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-plan').click();
  await expect.poll(() => page.evaluate(() => !!window.__rfEditorDebug)).toBe(true);
  const onWall = await page.evaluate(({ x, y }) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + x * v.zoom + v.panX, y: r.top + y * v.zoom + v.panY };
  }, { x: O + 1100 * U, y: O - h * U });
  await page.mouse.dblclick(onWall.x, onWall.y);
  await page.getByTestId('wall-details-show-elevation').click();
  await expect(page.locator('[data-elevation-objects]')).toBeVisible();
  if (process.env.SHOTS) {
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${process.env.SHOTS}/B-10-vagg-norr-${process.env.SFX ?? 'efter'}.png` });
  }
  expect(errors).toEqual([]);
});
