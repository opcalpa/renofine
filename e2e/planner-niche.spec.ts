/**
 * Nisch (wall-niche-and-glass): an opening that does not go through. Placed
 * on the face toward the room, it opens Öppningsdetaljer with depth and side,
 * the wall view draws the recess, and Mängder counts it without deducting it.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const SHOTS = process.env.RF_SHOTS;

test('nisch: placeras mot rummet, djup och sida i panelen, väggvyn ritar urtaget, mängder räknar den', async ({ page }) => {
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
  await naming.getByPlaceholder(/Vardagsrum/).fill('Badrum');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();

  // Wall net before the niche, for the takeoff check.
  const roomSpot = await page.evaluate((c) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + (c.x - 100) * v.zoom + v.panX, y: r.top + (c.y - 50) * v.zoom + v.panY };
  }, c);
  await page.mouse.dblclick(roomSpot.x, roomSpot.y);
  const takeoff = page.getByTestId('row-room-takeoff-value');
  await expect(takeoff).toContainText('m² vägg');
  const wallBefore = await takeoff.textContent();
  await page.keyboard.press('Escape');

  // Niche on the north wall, on the face toward the room (the side the user clicks on).
  const placed = await page.evaluate((c) => {
    const d = window.__rfEditorDebug!;
    const w = d.getShapes().find((s) => s.type === 'wall' && Math.abs((s.coordinates as { y1: number }).y1 - (c.y - 200)) < 0.5)!;
    const l = w.coordinates as { x1: number; y1: number; x2: number; y2: number };
    const len = Math.hypot(l.x2 - l.x1, l.y2 - l.y1);
    const n = { x: -(l.y2 - l.y1) / len, y: (l.x2 - l.x1) / len };
    const side = (c.x - l.x1) * n.x + (c.y - l.y1) * n.y >= 0 ? 'front' : 'back';
    const t = l.x1 < l.x2 ? 0.3 : 0.7;
    d.execute('opening.add', { wallId: w.id, t, kind: 'niche', nicheSide: side });
    const sign = side === 'front' ? 1 : -1;
    return { side, at: { x: l.x1 + (l.x2 - l.x1) * t + n.x * sign * 3, y: l.y1 + n.y * sign * 3 } };
  }, c);
  const niche = () =>
    page.evaluate(() => {
      const d = (window as unknown as { __keepDbg?: typeof window.__rfEditorDebug }).__keepDbg ?? window.__rfEditorDebug;
      const o = d!.getShapes().find((s) => s.type === 'opening') as { openingKind?: string; metadata?: { depthMM?: number; nicheSide?: string; sillHeightMM?: number } } | undefined;
      return o ? { kind: o.openingKind, depth: o.metadata?.depthMM ?? null, side: o.metadata?.nicheSide, sill: o.metadata?.sillHeightMM ?? null } : null;
    });
  await expect.poll(niche).toEqual({ kind: 'niche', depth: null, side: placed.side, sill: null });
  await page.waitForTimeout(300);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/niche-plan.png` });

  // Mängder: the niche is counted, the wall area stays.
  await page.mouse.dblclick(roomSpot.x, roomSpot.y);
  await expect(takeoff).toHaveText(wallBefore!);
  await page.getByTestId('row-room-takeoff-toggle').click();
  await expect(page.getByTestId('room-takeoff-lines')).toContainText('Nisch');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');

  // Öppningsdetaljer: depth chip and the other side, one undo step each.
  const onNiche = await page.evaluate((at) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + at.x * v.zoom + v.panX, y: r.top + at.y * v.zoom + v.panY };
  }, placed.at);
  await page.mouse.dblclick(onNiche.x, onNiche.y);
  const panel = page.getByTestId('opening-details-panel');
  await expect(panel).toBeVisible();
  await expect(page.getByTestId('opening-details-title')).toHaveText('Nisch');
  await page.getByTestId('row-opening-size-toggle').click();
  await expect(page.getByTestId('opening-sill')).toHaveValue('1100');
  await page.getByTestId('row-opening-niche-toggle').click();
  await page.getByTestId('opening-niche-depth-chip-60').click();
  await expect.poll(niche).toMatchObject({ depth: 60 });
  await expect(page.getByTestId(`opening-niche-side-${placed.side}`)).toHaveAttribute('aria-pressed', 'true');

  // Undo takes the depth back.
  await panel.locator('header h3').click();
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(niche).toMatchObject({ depth: null });
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');

  // The wall view of the north wall draws the recess, seen from the room.
  const onNorth = await page.evaluate((c) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + (c.x + 150) * v.zoom + v.panX, y: r.top + (c.y - 200) * v.zoom + v.panY };
  }, c);
  await page.mouse.dblclick(onNorth.x, onNorth.y);
  await expect(page.getByTestId('wall-details-panel')).toBeVisible();
  await page.evaluate(() => { (window as unknown as { __keepDbg: unknown }).__keepDbg = window.__rfEditorDebug; });
  await page.getByTestId('wall-details-show-elevation').click();
  await expect(page.locator('[data-elevation-objects]')).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() =>
        (window as unknown as { Konva: { stages: { findOne: (f: (n: { attrs: { name?: string; dash?: unknown } }) => boolean) => unknown }[] } }).Konva.stages.some(
          (st) => !!st.findOne((n) => n.attrs.name === 'elevation-niche' && !n.attrs.dash)
        )
      )
    )
    .toBe(true);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/niche-elevation.png` });
});
