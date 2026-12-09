/**
 * Väggdetaljer: double-click a wall and one panel shows its size and, per
 * face, the paint and an optional lower band (tiles to 2 050 mm). The faces
 * are named after the rooms they face. The wall view paints the band and its
 * chip opens the same panel; every change is one undo step and undo keeps
 * the panel open.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

type Sides = { front?: { color?: string | null; lower?: { material: string; heightMM: number } | null }; back?: unknown };
const sidesOf = (page: Page, id: string) =>
  page.evaluate(
    // The wall view unmounts the plan's debug hook; the test keeps a copy.
    (id) => ((((window as unknown as { __keepDbg?: typeof window.__rfEditorDebug }).__keepDbg ?? window.__rfEditorDebug)!.getShapes().find((s) => s.id === id) as { sides?: Sides })?.sides ?? null),
    id
  );

test('dubbelklick på en vägg: färg och kakelband per sida, väggvyn ritar bandet, chipet öppnar panelen', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });

  // A closed room: the wall's faces get "Mot Rum 1" and "Utsida".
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
  const south = await page.evaluate((c) => {
    const w = window.__rfEditorDebug!.getShapes().find((s) => s.type === 'wall' && Math.abs((s.coordinates as { y1: number }).y1 - (c.y + 200)) < 0.5);
    return w!.id;
  }, c);

  const at = await page.evaluate((c) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + c.x * v.zoom + v.panX, y: r.top + (c.y + 200) * v.zoom + v.panY };
  }, c);
  await page.mouse.dblclick(at.x, at.y);
  const panel = page.getByTestId('wall-details-panel');
  await expect(panel).toBeVisible();
  // The inside on the room's side, and it says so (F406, beslut 27 okt); the centre line is 5 000.
  await expect(panel.locator('header')).toContainText('4 880 mm invändigt mot Rum 1');
  await expect(page.getByTestId('wall-side-front').locator('h4')).toHaveText(/Mot Rum/i);
  await expect(page.getByTestId('wall-side-back').locator('h4')).toHaveText(/Utsida/i);
  // wall-side-outside-says-so: the outside says what it is, and offers paint only when asked.
  await expect(page.getByTestId('wall-side-back-outside')).toContainText('Hör inte till något rum');
  await expect(page.getByTestId('row-wall-back-paint-toggle')).toHaveCount(0);
  await page.getByTestId('wall-side-back-paint-anyway').click();
  await expect(page.getByTestId('row-wall-back-paint-toggle')).toBeVisible();
  // The toolbar's own thickness/height inputs give way to the panel's.
  await expect(page.getByTestId('selection-toolbar').locator('input')).toHaveCount(0);

  // Tiles to 2 050 on the room side, sage paint above: two undo steps.
  // Closed, the panel reads as rows; a row opens its controls.
  await expect(page.getByTestId('row-wall-front-band-value')).toHaveText('målat hela vägen');
  await page.getByTestId('row-wall-front-band-toggle').click();
  await page.getByTestId('wall-front-band').selectOption('tile');
  await expect.poll(() => sidesOf(page, south)).toMatchObject({ front: { lower: { material: 'tile', heightMM: 2050 } } });
  await expect(page.getByTestId('row-wall-front-band-value')).toContainText('Kakel till 2 050');
  await page.getByTestId('row-wall-front-paint-toggle').click();
  await expect(page.getByTestId('wall-front-band')).toBeHidden();
  await page.getByTestId('wall-front-paint-presets').click();
  await page.getByTestId('wall-front-paint-salvia').click();
  await expect.poll(() => sidesOf(page, south)).toMatchObject({ front: { color: '#a8b59b' } });
  await panel.locator('header h3').click();
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(async () => (await sidesOf(page, south))?.front?.color ?? null).toBeNull();
  await expect(panel).toBeVisible();

  // The wall view, from the panel: the band is drawn and the chip reads it.
  await page.evaluate(() => { (window as unknown as { __keepDbg: unknown }).__keepDbg = window.__rfEditorDebug; });
  await page.getByTestId('wall-details-show-elevation').click();
  await expect(page.locator('[data-elevation-objects]')).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() =>
        (window as unknown as { Konva: { stages: { findOne: (f: (n: { attrs: { name?: string } }) => boolean) => unknown }[] } }).Konva.stages.some(
          (st) => !!st.findOne((n) => n.attrs.name === 'elevation-band')
        )
      )
    )
    .toBe(true);
  await expect(page.getByTestId('wall-surface-chip')).toContainText('Kakel 2 050');

  // Opening the wall view closed the plan's panel (126cf1f5: a hidden panel took the first Esc).
  await expect(panel).toBeHidden();
  // The band's top edge drags: down toward 1 200 it catches there, one undo step.
  const gripAt = () =>
    page.evaluate(() => {
      type N = { getClientRect: () => { x: number; y: number; width: number; height: number }; getStage: () => { container: () => HTMLElement } };
      const st = (window as unknown as { Konva: { stages: { findOne: (s: string) => N | undefined }[] } }).Konva.stages;
      for (const s of st) {
        const n = s.findOne('.elevation-band-grip');
        if (n) {
          const r = n.getClientRect();
          const c = n.getStage().container().getBoundingClientRect();
          return { x: c.left + r.x + r.width * 0.3, y: c.top + r.y + r.height / 2, width: r.width };
        }
      }
      return null;
    });
  await expect.poll(async () => {
    const a = JSON.stringify(await gripAt());
    await page.waitForTimeout(150);
    return a !== 'null' && a === JSON.stringify(await gripAt());
  }).toBe(true);
  const grip = (await gripAt())!;
  // The wall view draws the inside face (4 880 mm on this 5 000 mm wall), so the grip is that wide.
  const pxPerMm = grip.width / 4880;
  await page.mouse.move(grip.x, grip.y);
  await page.mouse.down();
  await page.mouse.move(grip.x, grip.y + 400 * pxPerMm, { steps: 4 });
  await page.mouse.move(grip.x, grip.y + 840 * pxPerMm, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => (await sidesOf(page, south))?.front?.lower?.heightMM).toBe(1200);
  await expect(page.getByTestId('wall-surface-chip')).toContainText('Kakel 1 200');
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(async () => (await sidesOf(page, south))?.front?.lower?.heightMM).toBe(2050);
  await page.getByTestId('wall-surface-chip').click();
  await expect(panel).toBeVisible();

  // Escape closes the panel, not the wall view; the chip brings it back.
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(page.locator('[data-elevation-objects]')).toBeVisible();
  await page.getByTestId('wall-surface-chip').click();
  await expect(panel).toBeVisible();
  await expect(page.getByTestId('wall-side-front').locator('h4')).toHaveText(/Mot Rum/i);
  // Opened from the wall view, the face you are looking at is first and marked.
  await expect(panel.locator('section').filter({ has: page.getByTestId('wall-side-viewed') })).toHaveCount(1);
  await expect(page.getByTestId('wall-side-viewed')).toHaveText('den du ser');
  // ...and its paint row is already open: the chip was a request to edit it.
  await expect(page.getByTestId('row-wall-front-paint')).toHaveAttribute('data-open', 'true');

  // A double-click on the wall face itself (clear of objects) opens it too.
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  const face = await page.evaluate(() => {
    type N = { getClientRect: () => { x: number; y: number; width: number; height: number }; getStage: () => { container: () => HTMLElement } };
    const st = (window as unknown as { Konva: { stages: { findOne: (f: (n: { attrs: { name?: string } }) => boolean) => N | undefined }[] } }).Konva.stages;
    for (const s of st) {
      const n = s.findOne((n) => n.attrs.name === 'elevation-wall-face');
      if (n) {
        const r = n.getClientRect();
        const c = n.getStage().container().getBoundingClientRect();
        // Upper part of the wall: above the band and the furniture.
        return { x: c.left + r.x + r.width * 0.5, y: c.top + r.y + r.height * 0.15 };
      }
    }
    return null;
  });
  expect(face).not.toBeNull();
  await page.mouse.dblclick(face!.x, face!.y);
  await expect(panel).toBeVisible();
  await expect(page.getByTestId('wall-side-viewed')).toBeVisible();
});
