/**
 * Taklinjen (domen 8 dec § 4): "Takfärgen ned på väggen" i rummets Tak, Nej som förval; 15 mm frågar "Samma taklinje i
 * 1 andra rum?" och Ja ger det andra rummet samma. Väggvyn skriver "Takfärg ned 15 mm".
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.describe.configure({ timeout: 120_000 });

async function drawRoom(page: Page, name: string, dx: number) {
  const c = await page.evaluate((dx) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom + dx, y: (r.height / 2 - v.panY) / v.zoom };
  }, dx);
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - 150, y: c.y - 120 }, { x: c.x + 150, y: c.y - 120 }, { x: c.x + 150, y: c.y + 120 }, { x: c.x - 150, y: c.y + 120 }, { x: c.x - 150, y: c.y - 120 }],
      thicknessMM: 120,
    });
  }, c);
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill(name);
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();
  return c;
}

async function openRoom(page: Page, c: { x: number; y: number }) {
  const spot = await page.evaluate(({ wx, wy }) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + wx * v.zoom + v.panX, y: r.top + wy * v.zoom + v.panY };
  }, { wx: c.x - 60, wy: c.y + 50 });
  await page.mouse.dblclick(spot.x, spot.y);
  await expect(page.getByTestId('room-floor-panel')).toBeVisible();
}

const lines = (page: Page) =>
  page.evaluate(() =>
    window.__rfEditorDebug!.getShapes()
      .filter((s) => s.type === 'room')
      .map((s) => ((s.metadata as { ceiling?: { lineMM?: number | null } } | undefined)?.ceiling?.lineMM ?? null)),
  );

test('taklinjen: Nej som förval, 15 mm frågar om det andra rummet, väggvyn skriver den', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const hall = await drawRoom(page, 'Hall', -200);
  await drawRoom(page, 'Sovrum', 200);
  await page.keyboard.press('Escape');

  await openRoom(page, hall);
  await expect(page.getByTestId('row-ceiling-line-value')).toHaveText('Nej');
  await page.getByTestId('row-ceiling-line-toggle').click();
  await page.getByTestId('ceiling-line-15').click();
  const offer = page.getByTestId('sibling-offer');
  await expect(offer).toContainText('Samma taklinje i 1 andra rum?');
  await page.getByTestId('sibling-offer-yes').click();
  await expect.poll(() => lines(page)).toEqual([15, 15]);

  await page.keyboard.press('Escape');
  const top = await page.evaluate((c) => window.__rfEditorDebug!.getShapes().find((s) => s.type === 'wall' && Math.abs((s as unknown as { coordinates: { y1: number; y2: number } }).coordinates.y1 - (c.y - 120)) < 0.5 && Math.abs((s as unknown as { coordinates: { y2: number } }).coordinates.y2 - (c.y - 120)) < 0.5)!.id, hall);
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), top);
  await page.getByTestId('show-wall-view').click();
  await expect(page.locator('[data-elevation-objects]')).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => {
        type N = { attrs: { name?: string; text?: string } };
        const st = (window as unknown as { Konva: { stages: { find: (f: (n: N) => boolean) => N[] }[] } }).Konva.stages;
        return st.flatMap((s) => s.find((n) => n.attrs.name === 'elevation-ceiling-line-label')).map((n) => n.attrs.text)[0] ?? null;
      }),
    )
    .toBe('Takfärg ned 15 mm');
});
