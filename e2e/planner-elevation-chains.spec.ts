/**
 * Väggvyn som ritning (docs/vaggvyn-som-universellt-verktyg-2026-10.md):
 * - a chain along the floor units reads Jossi's way, 13 · 800 · 13 · 600, and
 *   the hung units get their own chain above the wall;
 * - "↑1.40 m" sits only under the selected object, not under every unit;
 * - a wall's new height is offered to the room's other walls (one undo step).
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

type Rel = { wallId: string; distanceFromWallStart: number; width: number; elevationBottom: number };
type Shape = { id: string; type: string; heightMM?: number; coordinates: { x1: number; y1: number; x2: number; y2: number }; wallRelative?: Rel };
// A Swedish browser: millimetres, the way Jossi's chains read (en-US would give feet).
test.use({ locale: 'sv-SE' });

const U = 0.1; // world units per mm in the demo
const W = 3200;
const D = 2400;
const O = 100;

// The wall view unmounts the plan's debug hook; the test keeps a copy.
const shapes = (page: Page) =>
  page.evaluate(
    () => ((window as unknown as { __keepDbg?: typeof window.__rfEditorDebug }).__keepDbg ?? window.__rfEditorDebug)!.getShapes() as unknown as Shape[]
  );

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
  await expect.poll(async () => (await shapes(page)).length).toBe(before.length + 1);
  return (await shapes(page)).find((s) => !before.includes(s.id))!.id;
}

/** Put a unit at an exact place on its wall: start along the wall and width, mm. */
async function place(page: Page, id: string, start: number, width: number) {
  await page.evaluate(
    ({ id, start, width }) => {
      const s = window.__rfEditorDebug!.getShapes().find((x) => x.id === id) as unknown as { wallRelative: Rel };
      window.__rfEditorDebug!.execute('shape.update', { id, updates: { wallRelative: { ...s.wallRelative, distanceFromWallStart: start, width } } });
    },
    { id, start, width },
  );
}

/** Texts drawn in a named Konva group of the wall view. */
const textsIn = (page: Page, name: string) =>
  page.evaluate((name) => {
    type N = { find: (sel: string) => { text: () => string }[] };
    const stages = (window as unknown as { Konva: { stages: { findOne: (sel: string) => N | undefined }[] } }).Konva.stages;
    for (const st of stages) {
      const g = st.findOne(`.${name}`);
      if (g) return g.find('Text').map((t) => t.text());
    }
    return null;
  }, name);

const heightLabels = (page: Page) =>
  page.evaluate(() => {
    type T = { text: () => string };
    const stages = (window as unknown as { Konva: { stages: { find: (sel: string) => T[] }[] } }).Konva.stages;
    return stages.flatMap((st) => st.find('Text').map((t) => t.text())).filter((t) => t.startsWith('↑')).length;
  });

test('väggvyn: måttkedja längs skåpen, höjdetikett bara på valt, samma höjd i resten av rummet', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const h = 60;
  await page.evaluate(
    (pts) => window.__rfEditorDebug!.execute('wall.draw', { points: pts, thicknessMM: 120 }),
    [[-h, -h], [W + h, -h], [W + h, D + h], [-h, D + h], [-h, -h]].map(([x, y]) => ({ x: O + x * U, y: O + y * U })),
  );
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Kök');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();

  // Floor row on the north wall: 800 and 600 with a 13 mm gap; two hung units above.
  const a = await drop(page, 'base_cabinet', 500, 300);
  const b = await drop(page, 'base_cabinet', 1500, 300);
  const u1 = await drop(page, 'wall_cabinet', 500, 200);
  const u2 = await drop(page, 'wall_cabinet', 1300, 200);
  const all = await shapes(page);
  const rel = (id: string) => all.find((s) => s.id === id)!.wallRelative!;
  expect(new Set([a, b, u1, u2].map((id) => rel(id).wallId)).size).toBe(1);
  // The wall view looks from the room: measure along the wall the way the view draws it.
  // Along the wall's centre line, which starts h mm outside the room's corner.
  await place(page, a, h + 13, 800);
  await place(page, b, h + 826, 600);
  await place(page, u1, h + 13, 800);
  await place(page, u2, h + 826, 600);

  // Open the north wall's view from Väggdetaljer.
  await page.keyboard.press('Escape');
  await page.evaluate(() => { (window as unknown as { __keepDbg: unknown }).__keepDbg = window.__rfEditorDebug; });
  const onWall = await page.evaluate(({ x, y }) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + x * v.zoom + v.panX, y: r.top + y * v.zoom + v.panY };
  }, { x: O + 2600 * U, y: O - h * U });
  await page.mouse.dblclick(onWall.x, onWall.y);
  await page.getByTestId('wall-details-show-elevation').click();
  await expect(page.locator('[data-elevation-objects]')).toHaveAttribute('data-elevation-objects', '4');

  // Both chains read the units' widths; the floor one is the joiner's 800 · 600.
  // Every span says its number since F404 (våg 6), the 13 mm gaps too: the chain sums to the wall.
  await expect.poll(() => textsIn(page, 'chain-floor')).toEqual(['13', '800', '13', '600', '1\u00a0774']);
  await expect.poll(() => textsIn(page, 'chain-wall')).toEqual(['13', '800', '13', '600', '1\u00a0774']);
  // No "↑" label under the hung units until one is picked.
  expect(await heightLabels(page)).toBe(0);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/chains-elevation.png` });
});

test('Väggdetaljer: ny höjd erbjuds rummets andra väggar och sätts i ett steg', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  await page.evaluate(
    (pts) => window.__rfEditorDebug!.execute('wall.draw', { points: pts, thicknessMM: 120 }),
    [[0, 0], [W, 0], [W, D], [0, D], [0, 0]].map(([x, y]) => ({ x: O + x * U, y: O + y * U })),
  );
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Badrum');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();

  const north = (await shapes(page)).filter((s) => s.type === 'wall').sort((p, q) => p.coordinates.y1 + p.coordinates.y2 - q.coordinates.y1 - q.coordinates.y2)[0];
  const onWall = await page.evaluate(({ x, y }) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + x * v.zoom + v.panX, y: r.top + y * v.zoom + v.panY };
  }, { x: O + 1600 * U, y: O });
  await page.keyboard.press('Escape');
  await page.mouse.dblclick(onWall.x, onWall.y);
  await expect(page.getByTestId('wall-details-panel')).toBeVisible();

  const toggle = page.getByTestId('row-wall-size-toggle');
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
  const field = page.getByTestId('wall-details-height');
  await field.fill('2250');
  await field.press('Enter');
  await expect(page.getByTestId('sibling-offer')).toContainText('Samma höjd på 3 till väggar i Badrum?');
  await page.getByTestId('sibling-offer-yes').click();
  await expect.poll(async () => (await shapes(page)).filter((s) => s.type === 'wall').map((s) => s.heightMM)).toEqual([2250, 2250, 2250, 2250]);

  // One undo step takes the other three back; the first wall keeps its own change.
  await page.keyboard.press('Escape');
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(async () => (await shapes(page)).filter((s) => s.type === 'wall' && s.heightMM === 2250).length).toBe(1);
});
