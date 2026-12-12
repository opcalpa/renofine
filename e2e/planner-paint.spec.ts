/**
 * Kulör som en post: a colour is the swatch the drawing shows plus the code,
 * make and product the painter buys by. Typed codes are tidied ("s 0502-y" →
 * "NCS S 0502-Y"), each field is one undo step, the wall's one-line colour
 * code follows the sides, and a colour used once is offered everywhere else
 * in the project ("Redan i projektet").
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

type Paint = { code?: string | null; brand?: string | null; product?: string | null };
type Wall = { sides?: { front?: { color?: string | null; paint?: Paint | null } }; treatmentColor?: string };
const wallOf = (page: Page, id: string) =>
  page.evaluate((id) => {
    const w = window.__rfEditorDebug!.getShapes().find((s) => s.id === id) as Wall | undefined;
    return { front: w?.sides?.front ?? null, treatmentColor: w?.treatmentColor ?? null };
  }, id);
const roomOf = (page: Page) =>
  page.evaluate(() => {
    const r = window.__rfEditorDebug!.getShapes().find((s) => s.type === 'room') as { wallSurfaceColor?: string | null; wallPaint?: Paint | null } | undefined;
    return { hex: r?.wallSurfaceColor ?? null, paint: r?.wallPaint ?? null };
  });

test('kulör: färgprov + NCS-kod + fabrikat på en väggsida, ett ångra-steg per fält, återanvänds i rummet', async ({ page }) => {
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

  const south = await page.evaluate((c) => {
    const w = window.__rfEditorDebug!.getShapes().find((s) => s.type === 'wall' && Math.abs((s.coordinates as { y1: number }).y1 - (c.y + 200)) < 0.5);
    return w!.id;
  }, c);
  const toPage = (wx: number, wy: number) =>
    page.evaluate(
      ({ wx, wy }) => {
        const v = window.__rfEditorDebug!.getView();
        const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
        return { x: r.left + wx * v.zoom + v.panX, y: r.top + wy * v.zoom + v.panY };
      },
      { wx, wy }
    );

  // 1. A wall side: white swatch, then code, make and product.
  const onWall = await toPage(c.x, c.y + 200);
  await page.mouse.dblclick(onWall.x, onWall.y);
  const wallPanel = page.getByTestId('wall-details-panel');
  await expect(wallPanel).toBeVisible();
  const front = page.getByTestId('wall-side-front');
  await expect(front.locator('h4')).toHaveText(/Mot Kök/);

  // The side you see opens with its colour row already open (useOpenRow's viewed side): no toggle first.
  await page.getByTestId('wall-front-paint-presets').click();
  await page.getByTestId('wall-front-paint-vit').click();
  const code = front.getByLabel('Kulörkod');
  await code.fill('s 0502-y');
  await code.press('Enter');
  // Make and product sit one click further: the colour and its code are what most people set.
  await page.getByTestId('wall-front-paint-make').click();
  const brand = front.getByLabel('Fabrikat');
  await brand.fill('Alcro');
  await brand.press('Enter');
  const product = front.getByLabel('Produkt', { exact: true });
  await product.fill('Bestå matt');
  await product.press('Enter');

  await expect.poll(() => wallOf(page, south)).toEqual({
    front: { color: '#f4f3ef', paint: { code: 'NCS S 0502-Y', brand: 'Alcro', product: 'Bestå matt' } },
    treatmentColor: 'NCS S 0502-Y · Alcro Bestå matt',
  });
  await expect(page.getByTestId('row-wall-front-paint-value')).toContainText('NCS S 0502-Y · Alcro Bestå matt');

  // One field, one undo step — and the wall's code line follows.
  await wallPanel.locator('header h3').click();
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => wallOf(page, south)).toEqual({
    front: { color: '#f4f3ef', paint: { code: 'NCS S 0502-Y', brand: 'Alcro' } },
    treatmentColor: 'NCS S 0502-Y · Alcro',
  });
  await expect(wallPanel).toBeVisible();

  // 2. The room's walls: the colour already used is one click away.
  await page.getByTestId('wall-details-close').click();
  const inRoom = await toPage(c.x - 150, c.y + 100);
  await page.mouse.dblclick(inRoom.x, inRoom.y);
  await expect(page.getByTestId('room-floor-panel')).toBeVisible();
  await page.getByTestId('row-room-wall-paint-toggle').click();
  // The demo's Kök brings its own wall paint when the room is named, so pick ours by its exact words.
  const recent = page.getByTestId('room-wall-paint-recent').filter({ hasText: /^NCS S 0502-Y · Alcro$/ });
  await expect(recent).toHaveText('NCS S 0502-Y · Alcro');
  await recent.click();
  await expect.poll(() => roomOf(page)).toEqual({ hex: '#f4f3ef', paint: { code: 'NCS S 0502-Y', brand: 'Alcro' } });
  await expect(page.getByTestId('row-room-wall-paint-value')).toContainText('NCS S 0502-Y · Alcro');

  // 3. A code of the maker's own is kept as typed, with a note.
  await page.getByTestId('room-floor-panel').getByLabel('Kulörkod').fill('Alcro 1234');
  await page.getByTestId('room-floor-panel').getByLabel('Kulörkod').press('Enter');
  await expect.poll(async () => (await roomOf(page)).paint?.code).toBe('Alcro 1234');
  await expect(page.getByTestId('room-floor-panel')).toContainText('Sparas som skrivet');

  // 4. A hex typed in the code field is the drawing's colour; the code stays.
  await page.getByTestId('room-floor-panel').getByLabel('Kulörkod').fill('#336699');
  await page.getByTestId('room-floor-panel').getByLabel('Kulörkod').press('Enter');
  await expect.poll(() => roomOf(page)).toMatchObject({ hex: '#336699', paint: { code: 'Alcro 1234' } });
  await expect(page.getByTestId('room-floor-panel').getByLabel('Kulörkod')).toHaveValue('Alcro 1234');
  if (process.env.SHOT) await page.getByTestId('room-floor-panel').screenshot({ path: process.env.SHOT });
});
