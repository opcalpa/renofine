/**
 * Väggvyn snäpper som planen: a cabinet dragged in the wall view catches the
 * next cabinet's edge (and a blue guide shows where), and Cmd/Ctrl drags
 * freely. Measured as the gap between the two units in the stored
 * wallRelative, not in screen pixels.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

type Rel = { wallId: string; distanceFromWallStart: number; width: number };
const cabinets = (page: Page) =>
  page.evaluate(() =>
    // The wall view unmounts the plan's debug hook; the test keeps a copy.
    ((window as unknown as { __keepDbg?: typeof window.__rfEditorDebug }).__keepDbg ?? window.__rfEditorDebug)!
      .getShapes()
      .filter((s) => (s as { name?: string }).name === 'Underskåp')
      .map((s) => ({ id: s.id, rel: (s as unknown as { wallRelative?: Rel }).wallRelative ?? null }))
  );
/** The gap (mm) between the two units along their wall: 0 = flush. */
const gapOf = (a: Rel, b: Rel) =>
  a.distanceFromWallStart < b.distanceFromWallStart
    ? b.distanceFromWallStart - (a.distanceFromWallStart + a.width)
    : a.distanceFromWallStart - (b.distanceFromWallStart + b.width);

async function boxOf(page: Page, id: string) {
  return page.evaluate((id) => {
    type N = { getClientRect: () => { x: number; y: number; width: number; height: number }; getStage: () => { container: () => HTMLElement } };
    const stages = (window as unknown as { Konva: { stages: { findOne: (sel: string) => N | undefined }[] } }).Konva.stages;
    for (const st of stages) {
      const n = st.findOne(`.elev-obj-${id}`);
      if (n) {
        const r = n.getClientRect();
        const c = n.getStage().container().getBoundingClientRect();
        return { x: c.left + r.x, y: c.top + r.y, width: r.width, height: r.height };
      }
    }
    return null;
  }, id);
}

const guidesShown = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { Konva: { stages: { findOne: (sel: string) => unknown }[] } }).Konva.stages.some((st) => !!st.findOne('.elevation-snap-guides'))
  );

test('väggvyn: ett underskåp som dras intill ett annat fastnar kant i kant, Cmd drar fritt', async ({ page }) => {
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
  await expect(naming).toBeVisible();
  await naming.getByPlaceholder(/Vardagsrum/).fill('Kök');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();

  // Two base cabinets against the south wall, well apart.
  const drop = (wx: number, wy: number) =>
    page.evaluate(
      ({ wx, wy }) => {
        const v = window.__rfEditorDebug!.getView();
        const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
        const rect = container.getBoundingClientRect();
        const dt = new DataTransfer();
        dt.setData('application/x-renofine-object', 'base_cabinet');
        const at = { clientX: rect.left + wx * v.zoom + v.panX, clientY: rect.top + wy * v.zoom + v.panY };
        for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
      },
      { wx, wy }
    );
  await drop(c.x - 150, c.y + 160);
  await drop(c.x + 100, c.y + 160);
  await expect.poll(async () => (await cabinets(page)).filter((k) => k.rel).length).toBe(2);
  const [a, b] = await cabinets(page);
  expect(a.rel!.wallId).toBe(b.rel!.wallId);
  const before = gapOf(a.rel!, b.rel!);
  expect(before).toBeGreaterThan(500);

  // Open the south wall's view from Väggdetaljer.
  await page.keyboard.press('Escape');
  await page.evaluate(() => { (window as unknown as { __keepDbg: unknown }).__keepDbg = window.__rfEditorDebug; });
  const onWall = await page.evaluate((c) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + (c.x + 230) * v.zoom + v.panX, y: r.top + (c.y + 200) * v.zoom + v.panY };
  }, c);
  await page.mouse.dblclick(onWall.x, onWall.y);
  await page.getByTestId('wall-details-show-elevation').click();
  await expect(page.locator('[data-elevation-objects]')).toHaveAttribute('data-elevation-objects', '2');
  await page.keyboard.press('Escape');

  // Closing the panel widens the view and it re-lays out: measure once it is still.
  await expect
    .poll(async () => {
      const first = JSON.stringify(await boxOf(page, a.id));
      await page.waitForTimeout(150);
      return first === JSON.stringify(await boxOf(page, a.id));
    })
    .toBe(true);

  // Drag B toward A, stopping a few pixels short of touching it.
  const boxA = (await boxOf(page, a.id))!;
  const boxB = (await boxOf(page, b.id))!;
  const aIsLeft = boxA.x < boxB.x;
  const grab = { x: boxB.x + boxB.width / 2, y: boxB.y + boxB.height / 2 };
  const targetLeft = aIsLeft ? boxA.x + boxA.width + 4 : boxA.x - boxB.width - 4;
  const dx = targetLeft - boxB.x;
  await page.mouse.move(grab.x, grab.y);
  await page.mouse.down();
  await page.mouse.move(grab.x + dx / 2, grab.y, { steps: 5 });
  await page.mouse.move(grab.x + dx, grab.y, { steps: 5 });
  await expect.poll(() => guidesShown(page)).toBe(true);
  await page.mouse.up();
  await expect.poll(async () => {
    const [na, nb] = await cabinets(page);
    return Math.round(Math.abs(gapOf(na.rel!, nb.rel!)));
  }).toBe(0);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });

  // Cmd/Ctrl held: the same few pixels stay a gap.
  const boxB2 = (await boxOf(page, b.id))!;
  const away = aIsLeft ? 60 : -60;
  await page.keyboard.down('ControlOrMeta');
  await page.mouse.move(boxB2.x + boxB2.width / 2, boxB2.y + boxB2.height / 2);
  await page.mouse.down();
  await page.mouse.move(boxB2.x + boxB2.width / 2 + away / 2, boxB2.y + boxB2.height / 2, { steps: 4 });
  await page.mouse.move(boxB2.x + boxB2.width / 2 + away, boxB2.y + boxB2.height / 2, { steps: 4 });
  await page.mouse.move(boxB2.x + boxB2.width / 2 + (aIsLeft ? 4 : -4), boxB2.y + boxB2.height / 2, { steps: 6 });
  await page.mouse.up();
  await page.keyboard.up('ControlOrMeta');
  await expect.poll(async () => {
    const [na, nb] = await cabinets(page);
    return Math.abs(gapOf(na.rel!, nb.rel!));
  }).toBeGreaterThan(5);

  // The magnet beside the zoom: off means free without Cmd, and it is remembered.
  await page.getByTestId('snap-toggle-button').click();
  await expect(page.getByTestId('snap-toggle-button')).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate(() => localStorage.getItem('renofine.snap'))).toBe('{"walls":false,"objects":false}');
  const boxB3 = (await boxOf(page, b.id))!;
  const gx = boxB3.x + boxB3.width / 2, gy = boxB3.y + boxB3.height / 2;
  await page.mouse.move(gx, gy);
  await page.mouse.down();
  await page.mouse.move(gx + away / 2, gy, { steps: 4 });
  await page.mouse.move(gx + away, gy, { steps: 4 });
  await page.mouse.move(gx + (aIsLeft ? -2 : 2), gy, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => {
    const [na, nb] = await cabinets(page);
    return Math.abs(gapOf(na.rel!, nb.rel!));
  }).toBeGreaterThan(5);
  expect(await guidesShown(page)).toBe(false);

  // Its menu holds the two switches; objects back on snaps again.
  await page.getByTestId('snap-toggle-menu').click();
  await page.getByTestId('snap-objects').click();
  await expect(page.getByTestId('snap-toggle-button')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => localStorage.getItem('renofine.snap'))).toBe('{"walls":false,"objects":true}');
});
