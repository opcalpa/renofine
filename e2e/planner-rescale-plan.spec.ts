/**
 * "Planen är ritad i fel skala" (kalibrera-om-hela-planen): the whole drawing
 * is rescaled from one known measure, in one Ångra, from the wall's length box
 * and from Sätt skalan (K), with or without a picture under the plan. A typed
 * 4 000 on a wall that reads 3 200 inside ends up 4 000 inside.
 */
import { test, expect, type Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

type Dim = { text: string; x: number; y: number };
type Shape = { id: string; type: string; area?: number; coordinates: { points?: { x: number; y: number }[]; x?: number; width?: number; x1?: number; x2?: number; y1?: number; y2?: number } };

const shapes = (page: Page) => page.evaluate(() => window.__rfEditorDebug!.getShapes() as unknown as Shape[]);
const dims = (page: Page) =>
  page.evaluate(() => {
    type Node = { name: () => string; text: () => string; getClientRect: () => { x: number; y: number; width: number; height: number }; isVisible: () => boolean };
    const stage = (window as unknown as { Konva: { stages: Array<{ find: (s: string) => Node[] }> } }).Konva.stages[0];
    return stage
      .find('Text')
      .filter((n) => n.isVisible() && n.name().startsWith('dim:'))
      .map((n) => {
        const r = n.getClientRect();
        return { text: n.text().replace(/\s/g, ' '), x: r.x + r.width / 2, y: r.y + r.height / 2 };
      });
  }) as Promise<Dim[]>;
const room = async (page: Page) => (await shapes(page)).find((s) => s.type === 'room')!;
const roomSize = async (page: Page) => {
  const pts = (await room(page)).coordinates.points ?? [];
  const xs = pts.map((p) => p.x * 10), ys = pts.map((p) => p.y * 10);
  return { w: Math.round(Math.max(...xs) - Math.min(...xs)), d: Math.round(Math.max(...ys) - Math.min(...ys)) };
};

async function drawRoom(page: Page) {
  const box = (await page.getByTestId('editor-v2-canvas').boundingBox())!;
  await page.keyboard.press('r');
  await page.mouse.click(box.x + 300, box.y + 150);
  await page.mouse.move(box.x + 420, box.y + 300, { steps: 5 });
  await page.keyboard.type('3200');
  await page.keyboard.press('Tab');
  await page.keyboard.type('2400');
  await page.keyboard.press('Enter');
  await page.keyboard.press('v');
  await expect.poll(async () => (await dims(page)).length).toBe(4);
  expect(await roomSize(page)).toEqual({ w: 3200, d: 2400 });
  return box;
}

/** A room's corner on screen. */
async function cornerOnScreen(page: Page, pick: 'nw' | 'ne') {
  return page.evaluate((pick) => {
    const v = window.__rfEditorDebug!.getView();
    const s = (window.__rfEditorDebug!.getShapes() as unknown as Shape[]).find((x) => x.type === 'room')!;
    const pts = s.coordinates.points!;
    const minY = Math.min(...pts.map((p) => p.y));
    const top = pts.filter((p) => Math.abs(p.y - minY) < 0.01).sort((a, b) => a.x - b.x);
    const p = pick === 'nw' ? top[0] : top[top.length - 1];
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + p.x * v.zoom + v.panX, y: r.top + p.y * v.zoom + v.panY };
  }, pick);
}

test('väggens måttruta: skriv 4 000 på 3 200-väggen och välj Skala om allt, ett Ångra tar tillbaka', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const box = await drawRoom(page);
  const areaBefore = (await room(page)).area!;
  const d = (await dims(page)).find((x) => x.text === '3 200 mm')!;
  await page.mouse.click(box.x + d.x, box.y + d.y);
  const input = page.getByTestId('wall-length-input');
  await expect(input).toHaveValue('3200');
  await input.fill('4000');
  const rescale = page.getByTestId('wall-length-rescale-plan');
  await expect(rescale).toContainText('Skala om allt');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/A-6-vaggruta.png` });
  await rescale.click();
  await expect.poll(async () => (await roomSize(page)).w).toBe(4000);
  // Everything grew by as much: the other side too, and the area with it.
  const after = await roomSize(page);
  expect(after.d).toBeGreaterThan(2950);
  expect(after.d).toBeLessThan(3050);
  await expect.poll(async () => (await room(page)).area!).toBeGreaterThan(areaBefore * 1.5);
  await expect(page.getByText(/Hela planen är omskalad/)).toBeVisible();
  // Walls as thick as before: the plan reads 4 000 where it read 3 200.
  await expect.poll(async () => (await dims(page)).map((x) => x.text)).toContain('4 000 mm');

  await page.keyboard.press('Meta+z');
  await expect.poll(async () => await roomSize(page)).toEqual({ w: 3200, d: 2400 });
});

test('Sätt skalan (K) utan bild: två hörn, skriv 4 000, rummet blir 4 000 invändigt', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  await drawRoom(page);
  await page.keyboard.press('k');
  await expect(page.getByText(/Klicka i två hörn du vet måttet mellan/)).toBeVisible();
  const a = await cornerOnScreen(page, 'nw');
  const b = await cornerOnScreen(page, 'ne');
  // A few pixels off the corners: they are caught.
  await page.mouse.click(a.x + 3, a.y + 2);
  await page.mouse.click(b.x - 2, b.y + 3);
  const editor = page.getByTestId('calibration-editor');
  await expect(editor).toHaveAttribute('data-mode', 'drawing');
  await expect(page.getByTestId('calibration-drawn-only')).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/A-6-kalibrera-utan-bild.png` });
  await page.getByTestId('calibration-input').fill('4000');
  await page.getByTestId('calibration-input').press('Enter');
  await expect.poll(async () => (await roomSize(page)).w).toBe(4000);
  await expect(page.getByText(/Sträckan du mätte är nu 4\s000 mm/)).toBeVisible();
  await page.keyboard.press('Meta+z');
  await expect.poll(async () => await roomSize(page)).toEqual({ w: 3200, d: 2400 });
});

test('med en bild under: rutan frågar bild eller allt ritat; Bara bilden lämnar väggarna, Skala om allt lämnar bilden', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  await drawRoom(page);
  // A picture under the plan, as an uploaded sketch lies.
  await page.evaluate(() => {
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    window.__rfEditorDebug!.execute('shape.add', {
      shape: { id: 'sketch', type: 'image', imageUrl: png, coordinates: { x: 0, y: 0, width: 600, height: 400 }, zIndex: -1 },
    });
  });
  const image = async () => (await shapes(page)).find((s) => s.id === 'sketch')!.coordinates;
  const walls = async () => JSON.stringify((await shapes(page)).filter((s) => s.type === 'wall').map((s) => s.coordinates));

  // Bara bilden: the walls stay, the picture changes.
  const wallsBefore = await walls();
  await page.keyboard.press('k');
  let a = await cornerOnScreen(page, 'nw');
  let b = await cornerOnScreen(page, 'ne');
  await page.mouse.click(a.x, a.y);
  await page.mouse.click(b.x, b.y);
  const editor = page.getByTestId('calibration-editor');
  await expect(editor).toBeVisible();
  // Measured on the drawn corners: "Skala om allt jag ritat" is where it starts.
  await expect(page.getByTestId('calibration-choice-drawing')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('calibration-choice-picture')).toContainText('Bara bilden');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/A-6-kalibrera-med-bild.png` });
  await page.getByTestId('calibration-choice-picture').click();
  await page.getByTestId('calibration-input').fill('4000');
  await page.getByTestId('calibration-input').press('Enter');
  await expect.poll(async () => (await image()).width).not.toBe(600);
  expect(await walls()).toBe(wallsBefore);

  // Skala om allt: the picture stays, the room becomes 4 000 inside.
  const imageBefore = JSON.stringify(await image());
  await page.keyboard.press('k');
  a = await cornerOnScreen(page, 'nw');
  b = await cornerOnScreen(page, 'ne');
  await page.mouse.click(a.x, a.y);
  await page.mouse.click(b.x, b.y);
  await expect(page.getByTestId('calibration-choice-drawing')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('calibration-input').fill('4000');
  await page.getByTestId('calibration-input').press('Enter');
  await expect.poll(async () => (await roomSize(page)).w).toBe(4000);
  expect(JSON.stringify(await image())).toBe(imageBefore);
  // Esc on a new measure leaves no dashed line behind.
  await page.keyboard.press('k');
  a = await cornerOnScreen(page, 'nw');
  b = await cornerOnScreen(page, 'ne');
  await page.mouse.click(a.x, a.y);
  await page.mouse.click(b.x, b.y);
  await page.getByTestId('calibration-input').press('Escape');
  await expect.poll(() => page.evaluate(() => (window.__rfEditorDebug as unknown as { getUi: () => { draftPoints?: unknown[] } }).getUi().draftPoints?.length ?? 0)).toBe(0);
});

test('vägens verktygsrad visar längden; därifrån skalas hela planen, och skåpet i hörnet står kvar i hörnet', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  await drawRoom(page);
  const north = await page.evaluate(() => {
    const ws = (window.__rfEditorDebug!.getShapes() as unknown as Shape[]).filter((s) => s.type === 'wall');
    return ws.sort((p, q) => Math.min(p.coordinates.y1!, p.coordinates.y2!) - Math.min(q.coordinates.y1!, q.coordinates.y2!))[0].id;
  });
  // A base cabinet flush in the north-west corner.
  const corner = await page.evaluate(() => {
    const s = (window.__rfEditorDebug!.getShapes() as unknown as Shape[]).find((x) => x.type === 'room')!;
    const pts = s.coordinates.points!;
    return { x: Math.min(...pts.map((p) => p.x)), y: Math.min(...pts.map((p) => p.y)) };
  });
  await page.evaluate((c) => window.__rfEditorDebug!.placeObject!('base_cabinet', { x: c.x + 25, y: c.y + 25 }), corner);
  type Rel = { distanceFromWallStart: number; width: number; wallId: string };
  const cabinet = async () => (await shapes(page)).find((s) => (s as unknown as { wallRelative?: Rel }).wallRelative) as unknown as { wallRelative: Rel };
  await expect.poll(async () => !!(await cabinet())).toBe(true);
  const gapToCorner = async () => {
    const roomPts = (await room(page)).coordinates.points!;
    const left = Math.min(...roomPts.map((p) => p.x));
    const placed = await page.evaluate(() => {
      const o = (window.__rfEditorDebug!.getShapes() as unknown as Array<{ metadata?: { placementX?: number }; wallRelative?: { width: number } }>).find((s) => s.wallRelative)!;
      return { x: o.metadata!.placementX!, w: o.wallRelative!.width };
    });
    return Math.round((placed.x - left) * 10 - placed.w / 2);
  };
  const gapBefore = await gapToCorner();

  await page.keyboard.press('Escape');
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), north);
  const lengthButton = page.getByTestId('selection-wall-length');
  await expect(lengthButton).toContainText('3 200');
  await lengthButton.click();
  await page.getByTestId('wall-length-input').fill('4000');
  await page.getByTestId('wall-length-rescale-plan').click();
  await expect.poll(async () => (await roomSize(page)).w).toBe(4000);
  await expect.poll(gapToCorner).toBe(gapBefore);
});
