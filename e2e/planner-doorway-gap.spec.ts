/**
 * Dörrbreda glapp (room-boundaries-and-free-rooms, beslut 2, 20 okt): a wall drawn by hand that stops a doorway's
 * width from the far wall parts the room in two with an invisible boundary; a wide gap stays one floor (open plan);
 * Ångra takes the boundary back and keeps the wall.
 */
import { test, expect, type Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const SHOTS = process.env.RF_SHOTS;

const toScreen = (page: Page, wx: number, wy: number) =>
  page.evaluate(({ wx, wy }) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + wx * v.zoom + v.panX, y: r.top + wy * v.zoom + v.panY };
  }, { wx, wy });
const center = (page: Page) =>
  page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
const rooms = (page: Page) => page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'room' && !s.metadata?.detached).length);
const boundaries = (page: Page) => page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall' && s.metadata?.wallKind === 'boundary').length);

/** A 5 × 3 m room, then a wall drawn with the wall tool from the top wall down, stopping `gapMm` short of the bottom face. */
async function drawRoomAndPartWall(page: Page, gapMm: number) {
  await openDemoPlanner(page, { blank: true });
  const c = await center(page);
  const mm = await page.evaluate(() => {
    const s = window.__rfEditorDebug!.getScale() as { pixelsPerMm: number };
    return s.pixelsPerMm;
  });
  const w = (v: number) => v * mm;
  await page.evaluate(({ c, a, b }) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - a, y: c.y - b }, { x: c.x + a, y: c.y - b }, { x: c.x + a, y: c.y + b }, { x: c.x - a, y: c.y + b }, { x: c.x - a, y: c.y - b }],
      thicknessMM: 120,
    });
  }, { c, a: w(2500), b: w(1500) });
  const naming = page.getByRole('dialog');
  for (let i = 0; i < 3 && (await naming.isVisible().catch(() => false)); i++) await naming.getByRole('button', { name: /Behåll|Hoppa över/ }).first().click();
  await expect.poll(() => rooms(page)).toBe(1);

  await page.getByTestId('tool-wall').click();
  const top = await toScreen(page, c.x + w(500), c.y - w(1500));
  const end = await toScreen(page, c.x + w(500), c.y + w(1500) - w(60) - w(gapMm));
  await page.mouse.click(top.x, top.y);
  await page.mouse.move(end.x, end.y, { steps: 4 });
  await page.mouse.click(end.x, end.y);
  await page.keyboard.press('Escape');
  for (let i = 0; i < 3; i++) {
    await page.waitForTimeout(300);
    if (await naming.isVisible().catch(() => false)) await naming.getByRole('button', { name: /Behåll|Hoppa över/ }).first().click();
  }
}

test('en vägg som slutar en dörrbredd från motstående vägg delar rummet, och Gör det till ett rum tar bort gränsen men inte väggen', async ({ page }) => {
  await drawRoomAndPartWall(page, 900);
  await expect.poll(() => rooms(page)).toBe(2);
  expect(await boundaries(page)).toBe(1);
  await expect(page.getByText(/delar rummet i två/)).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/doorway-gap.png` });
  const walls = await page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall' && !s.metadata?.wallKind).length);
  // Also after the new room was named (a step of its own), the button takes exactly the boundary away.
  await page.getByRole('button', { name: 'Gör det till ett rum' }).click();
  await expect.poll(() => boundaries(page)).toBe(0);
  expect(await page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall' && !s.metadata?.wallKind).length)).toBe(walls);
  await expect.poll(() => rooms(page)).toBe(1);
});

test('ett glapp bredare än två meter är en öppen planlösning: ett rum', async ({ page }) => {
  await drawRoomAndPartWall(page, 2400);
  await page.waitForTimeout(500);
  expect(await rooms(page)).toBe(1);
  expect(await boundaries(page)).toBe(0);
});
