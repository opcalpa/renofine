import { test, expect, type Page } from '@playwright/test';
import { dismissDemoGuide, openDemoPlanner } from './lib/demoPlanner';

/**
 * Våg 5 C: the room's Artiklar (takeoff steg 3), the panel that lies over the canvas, and the
 * visitor's own sheet.
 *
 * - A firm opens the kitchen's Mängder from the room's bar, types a price and sees the sum; a
 *   homeowner sees the quantities without a price box.
 * - Opening the panel never moves the canvas, and a room under the panel slides out beside it.
 * - The hero's "Rita upp bostaden" opens a sheet called Min ritning without the Demo mark; a name typed
 *   in Namnge rummet survives a click on Spara min ritning; /demo opens the example project.
 *
 * Nothing is written to the database: the demo's prices live in the tab.
 */

const roomCentre = (page: Page, name: string) =>
  page.evaluate((n) => {
    const room = window.__rfEditorDebug!.getShapes().find((s) => s.type === 'room' && (s as { name?: string }).name === n) as unknown as {
      coordinates: { points: { x: number; y: number }[] };
    };
    const pts = room.coordinates.points;
    const xs = pts.map((p) => p.x);
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length;
    const cy = pts.reduce((a, p) => a + p.y, 0) / pts.length;
    return {
      x: r.left + cx * v.zoom + v.panX,
      y: r.top + cy * v.zoom + v.panY + 20,
      right: r.left + Math.max(...xs) * v.zoom + v.panX,
    };
  }, name);

test('artiklar: firman skriver ett pris på köket och ser summan; hemägaren ser antal utan pris', async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('e2e-role')) {
      sessionStorage.setItem('e2e-role', '1');
      localStorage.setItem('demo_view_role', 'contractor');
    }
  });
  await openDemoPlanner(page);
  const kitchen = await roomCentre(page, 'Kök');
  await page.mouse.click(kitchen.x, kitchen.y);
  await page.getByTestId('room-takeoff-open').click();

  const articles = page.getByTestId('room-articles');
  // Closed: only the sum and how many lines lack a price; the boxes are behind "Sätt à-priser".
  await expect(page.getByTestId('room-articles-sum')).toContainText('0 kr');
  await expect(page.getByTestId('room-article-price')).toHaveCount(0);
  await page.getByTestId('room-articles-prices-toggle').click();
  await expect(articles).toContainText('Artiklar');
  const floor = page.getByTestId('room-article-work-floor_sqm');
  await expect(floor).toContainText('8 m²');
  // Five 600 modules under the worktop; the fridge stands beside it (demo kitchen 30 okt).
  await expect(page.getByTestId('room-article-work-worktop_m')).toContainText('3 m');
  await expect(page.getByTestId('room-articles-sum')).toContainText('0 kr');

  await floor.getByTestId('room-article-price').fill('450');
  await floor.getByTestId('room-article-price').press('Enter');
  await expect(floor).toContainText('8 m² × 450 kr = 3 600 kr');
  await expect(page.getByTestId('room-articles-sum')).toContainText('3 600 kr');
  await expect(page.getByTestId('room-articles-help')).toContainText('bara i den här webbläsaren');

  // The homeowner's lens: what the room needs, no price boxes.
  await page.evaluate(() => localStorage.setItem('demo_view_role', 'homeowner'));
  await page.reload();
  await dismissDemoGuide(page);
  await page.getByTestId('editor-v2-canvas').waitFor();
  await page.waitForFunction(() => (window.__rfEditorDebug?.getShapes().length ?? 0) > 0);
  const again = await roomCentre(page, 'Kök');
  await page.mouse.click(again.x, again.y);
  await page.getByTestId('room-takeoff-open').click();
  await expect(page.getByTestId('room-articles')).toContainText('antal ur ritningen');
  await expect(page.getByTestId('room-article-work-floor_sqm')).toContainText('8 m²');
  await expect(page.getByTestId('room-article-price')).toHaveCount(0);
});

test('panelen ligger över ritytan: ritytan behåller bredden och rummet glider ut bredvid panelen', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 760 });
  await openDemoPlanner(page);
  const canvas = page.getByTestId('editor-v2-canvas');
  const widthBefore = (await canvas.boundingBox())!.width;
  // Put the bedroom where the panel will open.
  await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    window.__rfEditorDebug!.setView({ panX: v.panX + 330 });
  });
  const bedroom = await roomCentre(page, 'Sovrum');
  expect(bedroom.right).toBeGreaterThan(960);
  await page.mouse.dblclick(bedroom.x - 40, bedroom.y);
  const panel = page.getByTestId('room-floor-panel');
  await expect(panel).toBeVisible();
  const panelLeft = (await panel.boundingBox())!.x;
  expect((await canvas.boundingBox())!.width).toBe(widthBefore);
  await expect.poll(async () => (await roomCentre(page, 'Sovrum')).right).toBeLessThan(panelLeft);
  expect(await page.evaluate(() => window.scrollX)).toBe(0);
});

test('eget blad: Min ritning utan Demo-märke, namnet överlever Spara min ritning, /demo leder till exemplet', async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('e2e-seeded')) return;
    sessionStorage.setItem('e2e-seeded', '1');
    localStorage.clear();
    localStorage.setItem('i18nextLng', 'sv');
  });
  await page.goto('/');
  await page.getByTestId('landing-hero-cta').click();
  await page.waitForURL(/\/projects\//);
  // No guide over her own sheet: its empty view says what to do (Carl 3 nov).
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(page.getByTestId('editor-v2-canvas')).toBeVisible({ timeout: 15000 });
  await expect(page.getByText('Min ritning', { exact: true }).first()).toBeVisible();
  // Her sheet has no rooms in the project: no link to a room list that would show the demo flat's rooms,
  // and the list's own address brings her back to her drawing.
  await page.getByTestId('planner-main-menu').click();
  await expect(page.getByTestId('menu-export-drawing')).toBeVisible();
  await expect(page.getByTestId('room-description-link')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.goto(`${new URL(page.url()).pathname}?tab=spaceplanner&subtab=rooms`);
  await expect(page.getByTestId('editor-v2-canvas')).toBeVisible({ timeout: 15000 });
  await expect(page.getByText('Vardagsrum', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Min ritning', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Demo: Renovering')).toHaveCount(0);
  await expect(page.getByTestId('demo-banner-mark')).toHaveCount(0);

  // A room, a name typed, and straight to Spara min ritning: the name is kept.
  await page.waitForFunction(() => !!window.__rfEditorDebug);
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - 200, y: c.y - 150 }, { x: c.x + 200, y: c.y - 150 }, { x: c.x + 200, y: c.y + 150 }, { x: c.x - 200, y: c.y + 150 }, { x: c.x - 200, y: c.y - 150 }],
      thicknessMM: 120,
    });
  }, c);
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Ateljé');
  await page.getByRole('button', { name: 'Spara min ritning' }).click();
  await expect
    .poll(() => page.evaluate(() => (window.__rfEditorDebug!.getShapes().find((s) => s.type === 'room') as { name?: string } | undefined)?.name))
    .toBe('Ateljé');
  await page.keyboard.press('Escape');

  await page.goto('/demo');
  await expect(page).toHaveURL(/\/projects\/00000000-0000-0000-0000-000000000001/);
});
