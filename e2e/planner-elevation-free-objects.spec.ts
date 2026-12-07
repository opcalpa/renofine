/**
 * Väggvyn visar det som står mot väggen, inte det som står fritt i rummet
 * (how-each-kind-shows-in-each-view, Carl 7 dec): ett skrivbord ett par cm från
 * norra väggen syns, matbordet mitt i rummet och soffbordet vid södra väggen
 * syns inte norrut. Dubbelklick öppnar Objektdetaljer.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const SHOTS = process.env.RF_SHOTS;
const freeIds = (page: Page) =>
  page.evaluate(() => {
    type N = { attrs: { name?: string } };
    const out: string[] = [];
    for (const st of (window as unknown as { Konva: { stages: { find: (f: (n: N) => boolean) => N[] }[] } }).Konva.stages) {
      for (const n of st.find((n) => (n.attrs.name ?? '').startsWith('elev-free-'))) out.push(n.attrs.name!.slice('elev-free-'.length));
    }
    return out;
  });

test('väggvy: det som står mot väggen syns, matbordet mitt i rummet syns inte, dubbelklick öppnar Objektdetaljer', async ({ page }) => {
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
  await naming.getByPlaceholder(/Vardagsrum/).fill('Kök');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();

  const ids = await page.evaluate((c) => {
    const d = window.__rfEditorDebug!;
    const k = d.getScale().pixelsPerMm;
    // The north wall's inside face: centreline c.y - 200, half of 120 mm in. A 600 mm deep desk 40 mm from it.
    const deskY = c.y - 200 + (60 + 40 + 300) * k;
    const desk = d.execute('object.place', { definitionId: 'furniture_desk', center: { x: c.x - 100, y: deskY } }) as { id: string } | null;
    const mid = d.execute('object.place', { definitionId: 'furniture_dining_table', center: { x: c.x + 60, y: c.y } }) as { id: string } | null;
    const south = d.execute('object.place', { definitionId: 'furniture_coffee_table', center: { x: c.x + 120, y: c.y + 140 } }) as { id: string } | null;
    return { desk: desk?.id ?? null, mid: mid?.id ?? null, south: south?.id ?? null };
  }, c);
  expect(ids.desk).toBeTruthy();
  expect(ids.mid).toBeTruthy();

  // The north wall's view.
  const onNorth = await page.evaluate((c) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + (c.x - 180) * v.zoom + v.panX, y: r.top + (c.y - 200) * v.zoom + v.panY };
  }, c);
  await page.mouse.dblclick(onNorth.x, onNorth.y);
  await expect(page.getByTestId('wall-details-panel')).toBeVisible();
  await page.getByTestId('wall-details-show-elevation').click();
  await expect(page.locator('[data-elevation-objects]')).toBeVisible();
  await expect.poll(() => freeIds(page)).toEqual([ids.desk]);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/free-objects.png` });

  // Double-click: Objektdetaljer for the desk.
  const box = await page.evaluate((id) => {
    type N = { getClientRect: () => { x: number; y: number; width: number; height: number }; getStage: () => { container: () => HTMLElement } };
    for (const st of (window as unknown as { Konva: { stages: { findOne: (s: string) => N | undefined }[] } }).Konva.stages) {
      const n = st.findOne(`.elev-free-${id}`);
      if (n) {
        const r = n.getClientRect();
        const cr = n.getStage().container().getBoundingClientRect();
        return { x: cr.left + r.x + r.width / 2, y: cr.top + r.y + r.height / 2 };
      }
    }
    return null;
  }, ids.desk);
  await page.mouse.dblclick(box!.x, box!.y);
  await expect(page.getByTestId('object-details-panel')).toBeVisible();
});
