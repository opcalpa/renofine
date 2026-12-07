/**
 * Skåpfronten som rader (cabinet-front-as-rows): the Lådor chip writes three
 * drawers, "Anpassa raderna" makes it two drawers over a row of doors, the
 * joint between two rows is dragged in the wall view, and one Ångra takes the
 * drag back. Mängder counts the drawers.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const SHOTS = process.env.RF_SHOTS;

test('fronten: Lådor, anpassa raderna, dra skarven i väggvyn, ångra', async ({ page }) => {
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
  await page.evaluate(({ wx, wy }) => {
    const v = window.__rfEditorDebug!.getView();
    const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
    const rect = container.getBoundingClientRect();
    const dt = new DataTransfer();
    dt.setData('application/x-renofine-object', 'base_cabinet');
    const at = { clientX: rect.left + wx * v.zoom + v.panX, clientY: rect.top + wy * v.zoom + v.panY };
    for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
  }, { wx: c.x, wy: c.y - 160 });
  await page.keyboard.press('Escape');
  const cab = await page.evaluate(() => window.__rfEditorDebug!.getShapes().find((s) => s.metadata?.unifiedObjectId === 'base_cabinet')!.id);
  const front = () => page.evaluate((id) => window.__rfEditorDebug!.getShapes().find((s) => s.id === id)?.metadata?.front ?? null, cab);

  await page.evaluate((id) => window.__rfEditorDebug!.getUi().setObjectDetailsId(id), cab);
  await page.getByTestId('row-object-front-toggle').click();
  // A 600 base unit on the floor starts with drawers (the Nordic norm).
  await expect(page.getByTestId('object-front-drawers3')).toHaveAttribute('aria-checked', 'true');
  expect(await front()).toBeNull();

  // From the chip's three rows (shallow top drawer, two deep), the last becomes doors.
  await page.getByTestId('object-front-custom').click();
  await expect(page.getByTestId('front-row')).toHaveCount(3);
  await page.getByTestId('front-row-2-doors').click();
  await expect.poll(front).toEqual({ rows: [{ kind: 'drawer', heightMM: 150 }, { kind: 'drawer' }, { kind: 'doors' }] });
  // The chips no longer light: the rows are the user's own.
  await expect(page.getByTestId('object-front-drawers3')).toHaveAttribute('aria-checked', 'false');

  // Mängder counts the two drawers.
  await page.evaluate(() => window.__rfEditorDebug!.getUi().setObjectDetailsId(null));
  const roomId = await page.evaluate(() => window.__rfEditorDebug!.getShapes().find((s) => s.type === 'room')!.id);
  await page.evaluate((id) => window.__rfEditorDebug!.getUi().setRoomPanelId(id), roomId);
  await page.getByTestId('row-room-takeoff-toggle').click();
  await expect(page.getByTestId('room-takeoff-lines')).toContainText(/Lådor i skåpen\s*2 st/);
  await page.evaluate(() => window.__rfEditorDebug!.getUi().setRoomPanelId(null));

  // In the wall view, the selected cabinet's joints can be dragged.
  const wallId = await page.evaluate((cy) => window.__rfEditorDebug!.getShapes().find((s) => s.type === 'wall' && Math.abs((s.coordinates as { y1: number }).y1 - cy) < 0.5)!.id, c.y - 200);
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), wallId);
  await page.evaluate(() => { (window as unknown as { __keepDbg: unknown }).__keepDbg = window.__rfEditorDebug; });
  await page.getByTestId('show-wall-view').click();
  await expect(page.locator('[data-elevation-objects]')).toBeVisible();
  const keep = (id: string) =>
    page.evaluate((id) => (window as unknown as { __keepDbg: typeof window.__rfEditorDebug }).__keepDbg!.getShapes().find((s) => s.id === id)?.metadata?.front ?? null, id);
  // Select the cabinet in the wall view by clicking it.
  const cabBox = await page.evaluate((id) => {
    type N = { attrs: { name?: string }; getClientRect: () => { x: number; y: number; width: number; height: number } };
    const st = (window as unknown as { Konva: { stages: { find: (f: (n: N) => boolean) => N[]; container: () => HTMLElement }[] } }).Konva.stages.find((s) => s.find((n) => n.attrs.name === 'elevation-wall-face').length)!;
    const node = st.find((n) => (n.attrs.name ?? '').includes(id))[0];
    const r = node.getClientRect();
    const b = st.container().getBoundingClientRect();
    return { x: b.left + r.x + r.width / 2, y: b.top + r.y + r.height / 2 };
  }, cab);
  await page.mouse.click(cabBox.x, cabBox.y);
  const joint = await page.evaluate(() => {
    type N = { attrs: { name?: string }; getClientRect: () => { x: number; y: number; width: number; height: number } };
    const st = (window as unknown as { Konva: { stages: { find: (f: (n: N) => boolean) => N[]; container: () => HTMLElement }[] } }).Konva.stages.find((s) => s.find((n) => n.attrs.name === 'elev-front-joint-0').length);
    if (!st) return null;
    const r = st.find((n) => n.attrs.name === 'elev-front-joint-0')[0].getClientRect();
    const b = st.container().getBoundingClientRect();
    return { x: b.left + r.x + r.width / 2, y: b.top + r.y + r.height / 2 };
  });
  expect(joint).not.toBeNull();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/front-rows-elevation.png` });
  await page.mouse.move(joint!.x, joint!.y);
  await page.mouse.down();
  for (let i = 1; i <= 5; i++) await page.mouse.move(joint!.x, joint!.y - 4 * i);
  await page.mouse.up();
  const dragged = (await keep(cab)) as { rows: { kind: string; heightMM?: number }[] };
  // Dragged up: the top drawer is locked lower than its share, never under the minimum.
  expect(dragged.rows[0].heightMM).toBeLessThan(150);
  expect(dragged.rows[0].heightMM).toBeGreaterThanOrEqual(80);

  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => keep(cab)).toEqual({ rows: [{ kind: 'drawer', heightMM: 150 }, { kind: 'drawer' }, { kind: 'doors' }] });
});
