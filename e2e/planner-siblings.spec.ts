/**
 * "Samma i resten av rummet?": after painting one wall of a room, the panel
 * offers the same on the room's other walls (all, or the ones ticked); the
 * same for the lower band, and for a cabinet's colour on the other cabinets of
 * that kind in the room. Accepting is one undo step for the whole group.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

type Side = { color?: string | null; lower?: { material: string; heightMM: number } | null };
const roomFaces = (page: Page) =>
  page.evaluate(() =>
    window
      .__rfEditorDebug!.getShapes()
      .filter((s) => s.type === 'wall')
      .map((w) => {
        const sides = (w as unknown as { sides?: { front?: Side; back?: Side } }).sides ?? {};
        return { front: sides.front ?? null, back: sides.back ?? null };
      })
  );
const paintedCount = (page: Page, hex: string) =>
  roomFaces(page).then((ws) => ws.filter((w) => w.front?.color === hex || w.back?.color === hex).length);
const bandCount = (page: Page) =>
  roomFaces(page).then((ws) => ws.filter((w) => w.front?.lower?.material === 'tile' || w.back?.lower?.material === 'tile').length);

test('samma i resten av rummet: färg (Välj), nedre del (Ja) och skåpskulör, ett ångra-steg per grupp', async ({ page }) => {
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

  const toPage = (wx: number, wy: number) =>
    page.evaluate(
      ({ wx, wy }) => {
        const v = window.__rfEditorDebug!.getView();
        const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
        return { x: r.left + wx * v.zoom + v.panX, y: r.top + wy * v.zoom + v.panY };
      },
      { wx, wy }
    );

  // 1. Paint the south wall sage: the offer names the room and the 3 others.
  const south = await toPage(c.x - 120, c.y + 200);
  await page.mouse.dblclick(south.x, south.y);
  const panel = page.getByTestId('wall-details-panel');
  await expect(panel).toBeVisible();
  const side = panel.locator('section').filter({ has: page.getByText(/Mot Kök/) }).first();
  const prefix = (await side.getAttribute('data-testid'))!.replace('wall-side-', 'wall-');
  // A double-click opens the side you see with its colour row open (2 dec): open it only when it is shut.
  const paintToggle = page.getByTestId(`row-${prefix}-paint-toggle`);
  if ((await paintToggle.getAttribute('aria-expanded')) !== 'true') await paintToggle.click();
  await page.getByTestId(`${prefix}-paint-presets`).click();
  await page.getByTestId(`${prefix}-paint-salvia`).click();
  const offer = page.getByTestId('sibling-offer');
  await expect(offer).toContainText('Samma färg på 3 till väggar i Kök?');

  // Välj: tick off one, the other two get it — one undo step for both.
  await page.getByTestId('sibling-offer-choose').click();
  await expect(page.getByTestId('sibling-offer-item')).toHaveCount(3);
  await expect(page.getByTestId('sibling-offer-item').first()).toContainText(/väggen · \d/);
  await page.getByTestId('sibling-offer-item').first().locator('input').uncheck();
  await page.getByTestId('sibling-offer-apply').click();
  await expect(offer).toBeHidden();
  await expect.poll(() => paintedCount(page, '#a8b59b')).toBe(3);
  await panel.locator('header h3').click();
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => paintedCount(page, '#a8b59b')).toBe(1);

  // 2. Tiles on this wall: "Ja, alla" puts them on all four.
  await page.getByTestId(`row-${prefix}-band-toggle`).click();
  await side.locator('select').selectOption('tile');
  await expect(offer).toContainText('Samma nedre del på 3 till väggar i Kök?');
  await page.getByTestId('sibling-offer-yes').click();
  await expect.poll(() => bandCount(page)).toBe(4);

  // The offer goes away on its own: × dismisses without changing anything.
  await page.getByTestId(`${prefix}-band-height`).fill('1200');
  await page.getByTestId(`${prefix}-band-height`).press('Enter');
  await expect(offer).toContainText('Samma nedre del');
  await page.getByTestId('sibling-offer-dismiss').click();
  await expect(offer).toBeHidden();
  await page.getByTestId('wall-details-close').click();

  // 3. Two base cabinets: colouring one offers the other.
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
  await drop(c.x - 150, c.y - 160);
  await drop(c.x + 100, c.y - 160);
  const cabinets = () =>
    page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => (s as { name?: string }).name === 'Underskåp').map((s) => (s as { color?: string }).color ?? null));
  await expect.poll(async () => (await cabinets()).length).toBe(2);
  const onCab = await toPage(c.x - 150, c.y - 165);
  await page.keyboard.press('Escape');
  await page.mouse.dblclick(onCab.x, onCab.y);
  await expect(page.getByTestId('object-details-panel')).toBeVisible();
  await page.getByTestId('row-object-look-toggle').click();
  await page.getByTestId('object-paint-presets').click();
  await page.getByTestId('object-paint-mörkgrön').click();
  await expect(offer).toContainText('Samma kulör på 1 till köksfronter i Kök?');
  if (process.env.SHOT) await page.getByTestId('object-details-panel').screenshot({ path: process.env.SHOT });
  await page.getByTestId('sibling-offer-yes').click();
  await expect.poll(async () => new Set(await cabinets()).size).toBe(1);

  // Carl 1 dec: a cabinet's colour reaches every kitchen front in the room, so the question names them.
  // 4. A code asks once; adding the make to that code does not ask again, both cabinets get it (panels, fynd 4).
  const brands = () =>
    page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => (s as { name?: string }).name === 'Underskåp').map((s) => ((s as { metadata?: { paint?: { brand?: string } } }).metadata?.paint?.brand ?? null)));
  const code = page.getByPlaceholder('NCS S 0502-Y, RAL 9010, #e8e4da');
  await code.fill('NCS S 0502-Y');
  await code.press('Enter');
  await expect(offer).toContainText('Samma kulör på 1 till köksfronter i Kök?');
  await page.getByTestId('sibling-offer-yes').click();
  await page.getByText('Fabrikat, produkt').click();
  const brand = page.getByPlaceholder('Alcro, Beckers…');
  await brand.fill('Alcro');
  await brand.press('Enter');
  await expect(page.getByText('Samma kulör på 1 till i rummet')).toBeVisible();
  await expect(offer).toHaveCount(0);
  await expect.poll(brands).toEqual(['Alcro', 'Alcro']);

  // 5. Handtag on every front (dom 3 dec § 4.2): a knob on one offers the room's other kitchen fronts, under Handtag.
  const handles = () =>
    page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => (s as { name?: string }).name === 'Underskåp').map((s) => ((s as { metadata?: { handle?: string } }).metadata?.handle ?? 'bar')));
  await page.getByTestId('object-handle-knob').click();
  await expect(offer).toContainText('Samma handtag på 1 till köksfronter i Kök?');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/handtag-fraga.png` });
  await page.getByTestId('sibling-offer-yes').click();
  await expect.poll(handles).toEqual(['knob', 'knob']);

  // 6. A width typed into the neighbour says so under the measures (panels, fynd 2).
  await expect(page.getByTestId('object-details-overlap')).toHaveCount(0);
  await page.getByTestId('row-object-size-toggle').click();
  await page.getByTestId('object-details-width').fill('3000');
  await page.getByTestId('object-details-width').press('Enter');
  await expect(page.getByTestId('object-details-overlap')).toContainText(/Går in i Underskåp [\d\s\u00a0]+ mm/);
});
