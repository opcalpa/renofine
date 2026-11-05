/**
 * Väggsorter (balcony-railing-and-rounded-corners): a balcony drawn by hand
 * is offered railings for its outer edges in one click; Mängder counts the
 * railing in metres, not as wall; Väggdetaljer turns one back into a wall
 * with its old thickness; one Cmd+Z takes the whole offer back.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const SHOTS = process.env.RF_SHOTS;

test('räcke: balkongen får räcke med ett klick, Mängder räknar meter, vägg igen i Väggdetaljer, ångra', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - 250, y: c.y - 150 }, { x: c.x + 250, y: c.y - 150 }, { x: c.x + 250, y: c.y + 150 }, { x: c.x - 250, y: c.y + 150 }, { x: c.x - 250, y: c.y - 150 }],
      thicknessMM: 120,
    });
  }, c);
  const naming = page.getByRole('dialog');
  await naming.getByTestId('name-room-preset-balcony').click();
  // One click on the chip names the room and closes (beslut 27 okt).
  await expect(naming).toBeHidden();

  const toScreen = (wx: number, wy: number) =>
    page.evaluate(({ wx, wy }) => {
      const v = window.__rfEditorDebug!.getView();
      const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
      return { x: r.left + wx * v.zoom + v.panX, y: r.top + wy * v.zoom + v.panY };
    }, { wx, wy });
  const inside = await toScreen(c.x - 100, c.y + 60);
  await page.mouse.dblclick(inside.x, inside.y);
  await expect(page.getByTestId('room-floor-panel')).toBeVisible();

  const offer = page.getByTestId('balcony-railing-offer');
  await expect(offer).toContainText('4 ytterkanter');
  await page.getByTestId('balcony-railing-apply').click();
  await expect(offer).toBeHidden();
  const kinds = () =>
    page.evaluate(() =>
      window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall').map((s) => `${s.metadata?.wallKind ?? 'wall'} ${s.thicknessMM} ${s.heightMM}`).sort()
    );
  await expect.poll(kinds).toEqual(Array(4).fill('railing 40 1100'));
  // The room runs to the railings' inner faces: 4 960 × 2 960, not the 120 mm walls' 4 880 × 2 880.
  const area = () => page.evaluate(() => window.__rfEditorDebug!.getShapes().find((s) => s.type === 'room')!.area);
  await expect.poll(area).toBeCloseTo(14.7, 1);
  await expect(page.getByTestId('row-room-takeoff-value')).toContainText(/m räcke/);
  await page.getByTestId('row-room-takeoff-toggle').click();
  await expect(page.getByTestId('room-takeoff-lines')).toContainText('Räcke');
  await expect(page.getByTestId('room-takeoff-lines')).not.toContainText('Vägg netto');
  if (SHOTS) {
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${SHOTS}/railing-plan.png` });
    await page.mouse.dblclick(inside.x, inside.y);
  }

  // One railing back to a wall: it gets its 120 mm again.
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  const south = await page.evaluate((c) => window.__rfEditorDebug!.getShapes().find((s) => s.type === 'wall' && Math.abs((s.coordinates as { y1: number }).y1 - (c.y + 150)) < 0.5 && Math.abs((s.coordinates as { y2: number }).y2 - (c.y + 150)) < 0.5)!.id, c);
  const southAt = await page.evaluate(({ c, id }) => {
    const w = window.__rfEditorDebug!.getShapes().find((s) => s.id === id)!.coordinates as { x1: number; y1: number; x2: number; y2: number };
    return { x: (w.x1 + w.x2) / 2, y: (w.y1 + w.y2) / 2 };
  }, { c, id: south });
  const wallAt = await toScreen(southAt.x, southAt.y);
  await page.mouse.dblclick(wallAt.x, wallAt.y);
  await expect(page.getByTestId('wall-details-panel')).toBeVisible();
  await page.getByTestId('row-wall-construction-toggle').click();
  await expect(page.getByTestId('wall-kind-railing')).toHaveAttribute('aria-checked', 'true');
  // What a railing is sits behind the ⓘ beside "Sort".
  await page.getByTestId('wall-kind-hint').click();
  await expect(page.getByTestId('wall-kind-hint-text')).toContainText('Räknas i meter');
  await page.getByTestId('wall-kind-hint').click();
  await expect(page.getByTestId('wall-kind-hint-text')).toBeHidden();
  await page.getByTestId('wall-kind-wall').click();
  await expect.poll(kinds).toEqual(['railing 40 1100', 'railing 40 1100', 'railing 40 1100', 'wall 120 2400']);

  // Undo the wall, then the whole offer in one step.
  await page.keyboard.press('Escape');
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(kinds).toEqual(Array(4).fill('railing 40 1100'));
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(kinds).toEqual(Array(4).fill('wall 120 2400'));
});
