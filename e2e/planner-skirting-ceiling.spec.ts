/**
 * Golvsockel per rum och taket som yta (skirting-as-room-surface,
 * surfaces-and-objects-in-all-three-views):
 * - 70 mm slät sockel slås på i Golvdetaljer; Mängder säger "Golvlist · 70 mm slät"
 * - "Ingen golvlist här" på en vägg drar av hela den väggen
 * - väggvyn ritar remsan längs golvet och stannar vid skåpen; klick på golvremsan öppnar
 *   Golvdetaljer, klick på takkanten öppnar Takfärg
 * - 3D bygger listen lika lång som mängden; taket döljs uppifrån, "Visa tak" lägger på det,
 *   och i Gå runt syns det i sin kulör
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const SHOTS = process.env.RF_SHOTS;

// 3D needs WebGL: SwiftShader gives Playwright's Chrome a software one (as planner-3d.spec.ts).
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ timeout: 120_000 });

type N = { attrs: { name?: string }; getClientRect: () => { x: number; y: number; width: number; height: number } };

async function drawRoom(page: Page, name: string) {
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
  await naming.getByPlaceholder(/Vardagsrum/).fill(name);
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();
  return c;
}

const screenAt = (page: Page, wx: number, wy: number) =>
  page.evaluate(({ wx, wy }) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + wx * v.zoom + v.panX, y: r.top + wy * v.zoom + v.panY };
  }, { wx, wy });

async function openRoomPanel(page: Page, c: { x: number; y: number }) {
  const spot = await screenAt(page, c.x - 100, c.y + 100);
  await page.mouse.dblclick(spot.x, spot.y);
  await expect(page.getByTestId('room-floor-panel')).toBeVisible();
}

async function skirtingOn70(page: Page) {
  await page.getByTestId('row-room-skirting-toggle').click();
  await page.getByTestId('skirting-on').click();
  await expect(page.getByTestId('skirting-height-70')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('skirting-kind-smooth')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('row-room-skirting-value')).toContainText('70 mm slät');
}

test('sockel: 70 mm slät runt rummet, bortvald på en vägg, ritad i väggvyn; golv och tak öppnar panelen', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await drawRoom(page, 'Vardagsrum');
  // Two base cabinets against the top wall: their own plinth, no skirting in front of them.
  for (const dx of [-150, -90]) {
    await page.evaluate(
      ({ wx, wy }) => {
        const v = window.__rfEditorDebug!.getView();
        const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
        const rect = container.getBoundingClientRect();
        const dt = new DataTransfer();
        dt.setData('application/x-renofine-object', 'base_cabinet');
        const at = { clientX: rect.left + wx * v.zoom + v.panX, clientY: rect.top + wy * v.zoom + v.panY };
        for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
      },
      { wx: c.x + dx, wy: c.y - 160 },
    );
  }
  await page.keyboard.press('Escape');

  await openRoomPanel(page, c);
  await skirtingOn70(page);
  // What the skirting covers sits behind the ⓘ beside Golvlist.
  await page.getByTestId('row-room-skirting-hint').click();
  await expect(page.getByTestId('skirting-what')).toContainText('utom vid dörrar');
  await page.getByTestId('row-room-skirting-hint').click();
  const metres = async () => Number((await page.getByTestId('row-room-skirting-value').textContent())!.match(/([\d,]+) m$/)![1].replace(',', '.'));
  const all = await metres();
  expect(all).toBeGreaterThan(10);
  await page.getByTestId('row-room-takeoff-toggle').click();
  await expect(page.getByTestId('room-takeoff-lines')).toContainText('Golvlist · 70 mm slät');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/B-1-sockel-panel-efter.png` });

  // The bottom wall: no skirting here. The panel's own wall row says so, and the metres drop by the wall.
  const wallSpot = await screenAt(page, c.x + 100, c.y + 200);
  await page.mouse.dblclick(wallSpot.x, wallSpot.y);
  await expect(page.getByTestId('wall-details-panel')).toBeVisible();
  const row = page.locator('[data-testid^="row-wall-"][data-testid$="-skirting"]');
  await expect(row).toHaveCount(1);
  await row.locator('[data-testid$="-skirting-toggle"]').click();
  await page.locator('[data-testid$="-skirting-none"]').click();
  await expect(row.locator('[data-testid$="-skirting-value"]')).toHaveText('ingen här');
  await openRoomPanel(page, c);
  await expect.poll(metres).toBeLessThan(all - 4);
  await page.getByTestId('row-room-takeoff-toggle').click();
  await expect(page.getByTestId('room-takeoff-lines')).toContainText('avdraget: där du valt bort den');

  // The wall view of the top wall: the strip runs along the floor and stops at the cabinets.
  const topWall = await page.evaluate((c) => window.__rfEditorDebug!.getShapes().find((s) => s.type === 'wall' && Math.abs((s as unknown as { coordinates: { y1: number; y2: number } }).coordinates.y1 - (c.y - 200)) < 0.5 && Math.abs((s as unknown as { coordinates: { y2: number } }).coordinates.y2 - (c.y - 200)) < 0.5)!.id, c);
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), topWall);
  await page.getByTestId('show-wall-view').click();
  await expect(page.locator('[data-elevation-objects]')).toBeVisible();
  const strip = () =>
    page.evaluate(() => {
      const stages = (window as unknown as { Konva: { stages: { find: (f: (n: N) => boolean) => N[] }[] } }).Konva.stages;
      for (const st of stages) {
        const face = st.find((n) => n.attrs.name === 'elevation-wall-face')[0];
        if (!face) continue;
        const runs = st.find((n) => n.attrs.name === 'elevation-skirting-run').map((n) => n.getClientRect());
        return { face: face.getClientRect(), runs };
      }
      return null;
    });
  await expect.poll(async () => (await strip())?.runs.length ?? 0).toBeGreaterThan(0);
  const seen = (await strip())!;
  const runWidth = seen.runs.reduce((n, r) => n + r.width, 0);
  // Two 600 cabinets of a ~4 880 wall: the strip covers clearly less than the face.
  expect(runWidth).toBeLessThan(seen.face.width * 0.85);
  for (const r of seen.runs) expect(Math.abs(r.y + r.height - (seen.face.y + seen.face.height))).toBeLessThan(3);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/B-2-sockel-vaggvy-efter.png` });

  // A click under the floor line opens Golvdetaljer; one on the ceiling edge opens the ceiling colour.
  const below = { x: seen.face.x + seen.face.width / 2, y: seen.face.y + seen.face.height + 6 };
  const toPage = await page.evaluate(() => {
    const el = (window as unknown as { Konva: { stages: { container: () => HTMLElement; find: (f: (n: N) => boolean) => N[] }[] } }).Konva.stages.find((s) => s.find((n) => n.attrs.name === 'elevation-wall-face').length)!.container().getBoundingClientRect();
    return { x: el.left, y: el.top };
  });
  // As a person does: the pointer comes to the floor first, then clicks.
  await page.mouse.move(toPage.x + below.x, toPage.y + below.y - 40);
  await page.mouse.move(toPage.x + below.x, toPage.y + below.y, { steps: 4 });
  await page.waitForTimeout(300);
  await page.mouse.click(toPage.x + below.x, toPage.y + below.y);
  await expect(page.getByTestId('room-floor-panel')).toBeVisible();
  await page.mouse.click(toPage.x + seen.face.x + 20, toPage.y + seen.face.y + 2);
  await expect(page.getByTestId('row-ceiling-paint')).toHaveAttribute('data-open', 'true');
});

test('taket: kulör i Taket-raden, dolt uppifrån i 3D, "Visa tak" lägger på det, i Gå runt syns det; listen lika lång som mängden', async ({ page }) => {
  test.setTimeout(120000);
  await openDemoPlanner(page, { blank: true });
  const c = await drawRoom(page, 'Sovrum');
  await openRoomPanel(page, c);
  await skirtingOn70(page);
  const skirtingMm = Math.round(Number((await page.getByTestId('row-room-skirting-value').textContent())!.match(/([\d,]+) m$/)![1].replace(',', '.')) * 1000);

  await page.getByTestId('row-ceiling-paint-toggle').click();
  await page.getByTestId('ceiling-paint-presets').click();
  await page.getByTestId('ceiling-paint-ljusgrå').click();
  await expect(page.getByTestId('row-ceiling-paint-value')).toHaveText('Ljusgrå');
  await expect(page.getByTestId('row-ceiling-height-value')).toContainText('mm');

  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 60000 });
  const surfaces = () =>
    page.evaluate(() => (window as unknown as { __rf3dSurfaces?: { skirting?: { lengthMm: number; heightMm: number; color: string }[]; ceilings?: { color: string; look: string }[] } }).__rf3dSurfaces ?? null);
  await expect.poll(async () => JSON.stringify(await surfaces()), { timeout: 30000 }).toContain("lengthMm");
  const s = (await surfaces())!;
  // The boards are the takeoff's runs: the same metres, to rounding.
  expect(Math.abs(s.skirting![0].lengthMm - skirtingMm)).toBeLessThan(60);
  expect(s.skirting![0].heightMm).toBe(70);
  expect(s.ceilings![0].color).toBe('#d4d4d0');
  expect(s.ceilings![0].look).toBe('hidden');

  await page.getByTestId('sheet-picker').click();
  await page.getByTestId('3d-show-ceiling').click();
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await surfaces())?.ceilings?.[0]?.look).toBe('fromAbove');
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-walk').click();
  await expect.poll(async () => (await surfaces())?.ceilings?.[0]?.look).toBe('shown');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/B-3-tak-ga-runt-efter.png` });
});

test('takhöjden skrivs i rummet: rummets väggar får höjden, ett Ångra tar tillbaka den (avskalningen kort 6)', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await drawRoom(page, 'Sovrum');
  await openRoomPanel(page, c);
  const heights = () =>
    page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall').map((s) => s.heightMM ?? null));

  await page.getByTestId('row-ceiling-height-toggle').click();
  const input = page.getByTestId('ceiling-height-input');
  await input.fill('2700');
  await input.press('Enter');
  await expect.poll(heights).toEqual([2700, 2700, 2700, 2700]);
  await expect(page.getByTestId('row-ceiling-height-value')).toHaveText('2 700 mm');

  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z');
  await expect.poll(async () => (await heights()).every((h) => h !== 2700)).toBe(true);
});
