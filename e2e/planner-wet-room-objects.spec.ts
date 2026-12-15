/**
 * Våtrummets objekt och elementen (Carl 2026-10-13, Jossi's bathroom): the
 * first batch through the library's intake flow. Each lands on its wall at its
 * own height, the wall view draws the four on the north wall, and the library
 * has a Värme & ventilation shelf.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });

const U = 0.1;
const O = 100;
const W = 3000;
const D = 2400;

async function drop(page: Page, defId: string, xMM: number, yMM: number): Promise<string> {
  const before = await page.evaluate(() => window.__rfEditorDebug!.getShapes().map((s) => s.id));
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
  // A unit may bring what it comes with (the wall-hung WC its flush plate): the dropped one is the first new id.
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug!.getShapes().length)).toBeGreaterThan(before.length);
  const after = await page.evaluate(() => window.__rfEditorDebug!.getShapes().map((s) => s.id));
  return after.find((id) => !before.includes(id))!;
}

type Look = { look: (from: [number, number, number], at: [number, number, number]) => void };
const sceneCounts = (page: Page) =>
  page.evaluate(() => {
    const s = (window as unknown as { __rf3dScene?: { counts: () => { objects: number } } }).__rf3dScene;
    return s ? s.counts().objects : null;
  });

const placed = (page: Page, id: string) =>
  page.evaluate((id) => {
    const s = window.__rfEditorDebug!.getShapes().find((x) => x.id === id)!;
    return { wallId: s.wallRelative?.wallId ?? null, bottom: s.wallRelative?.elevationBottom ?? null };
  }, id);

test('våtrummet: vägghängd WC, spolplatta, handdukstork, spegel, duschset, takdusch, inbyggt kar, element', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const h = 60;
  await page.evaluate(
    (pts) => window.__rfEditorDebug!.execute('wall.draw', { points: pts, thicknessMM: 120 }),
    [[-h, -h], [W + h, -h], [W + h, D + h], [-h, D + h], [-h, -h]].map(([x, y]) => ({ x: O + x * U, y: O + y * U })),
  );
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Badrum');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();

  // North wall: the WC with its flush plate above, the towel rail, the lit mirror.
  // The wall-hung WC comes with its flush plate, hosted by it (object-host-ceiling-and-bath).
  const wc = await drop(page, 'plumbing_toilet_wall_hung', 500, 270);
  const plate = await page.evaluate(
    (wc) => window.__rfEditorDebug!.getShapes().find((s) => (s as { metadata?: { host?: { id: string } } }).metadata?.host?.id === wc)!.id,
    wc,
  );
  const rail = await drop(page, 'plumbing_towel_rail', 1300, 50);
  const mirror = await drop(page, 'plumbing_mirror_lit', 2200, 20);
  // The rest of the room.
  const radiator = await drop(page, 'hvac_radiator', W - 50, 700);
  const cover = await drop(page, 'hvac_radiator_cover', W - 100, 1800);
  const tub = await drop(page, 'plumbing_bathtub_built_in', 1100, D - 375);
  const set = await drop(page, 'plumbing_shower_set', 40, 1200);
  const head = await drop(page, 'plumbing_rain_shower', 200, 1200);

  const north = (await placed(page, wc)).wallId;
  expect(north).not.toBeNull();
  for (const id of [plate, rail, mirror]) expect((await placed(page, id)).wallId).toBe(north);
  // Each at its own height above the floor.
  expect(await placed(page, wc)).toMatchObject({ bottom: 100 });
  expect(await placed(page, plate)).toMatchObject({ bottom: 1000 });
  expect(await placed(page, rail)).toMatchObject({ bottom: 300 });
  expect(await placed(page, mirror)).toMatchObject({ bottom: 1150 });
  expect(await placed(page, radiator)).toMatchObject({ bottom: 150 });
  for (const id of [cover, tub, set, head]) expect((await placed(page, id)).wallId).not.toBeNull();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/wet-plan.png` });

  // 3D: all nine stand in the model; looked at from the south, inside the room.
  await page.keyboard.press('Escape');
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect.poll(() => sceneCounts(page), { timeout: 20000 }).toBe(9);
  if (process.env.SHOTS) {
    // Plan world units / pixelsPerMm: the room's corner sits at O / U = 1 000 mm.
    const c = O / U;
    await page.evaluate(
      ({ c, w, d }) => (window as unknown as { __rf3d: Look }).__rf3d.look([c + w - 150, 1700, c + d - 150], [c + w * 0.3, 600, c + 300]),
      { c, w: W, d: D },
    );
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${process.env.SHOTS}/wet-3d.png` });
  }
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-plan').click();

  // The north wall's view draws the four.
  const onWall = await page.evaluate(({ x, y }) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + x * v.zoom + v.panX, y: r.top + y * v.zoom + v.panY };
  }, { x: O + 2800 * U, y: O - h * U });
  await page.mouse.dblclick(onWall.x, onWall.y);
  await page.getByTestId('wall-details-show-elevation').click();
  await expect(page.locator('[data-elevation-objects]')).toHaveAttribute('data-elevation-objects', '4');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/wet-elevation.png` });
});

test('biblioteket: Värme & ventilation finns, och "Saknar du ett objekt?" tar med det man sökte', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  await page.getByTestId('tool-objects').click();
  const search = page.getByPlaceholder('Sök objekt...');
  await search.fill('elementskydd');
  await expect(page.getByRole('button', { name: 'Elementskydd' })).toBeVisible();
  await expect(page.getByText('Värme & ventilation')).toBeVisible();
  await search.fill('vinkyl');
  await expect(page.getByText('Inga objekt hittades')).toBeVisible();
  await page.getByTestId('library-missing-object').click();
  // The form opens with what was searched for; sending is the feedback inbox, not exercised here.
  await expect(page.getByTestId('library-missing-form').locator('textarea')).toHaveValue('vinkyl');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/library-missing.png` });
});
