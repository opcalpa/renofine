/**
 * Mått som skrivs (kvalitetsvarvet 22 okt, blinda granskare Sara och Johan):
 * - Rum: "Skriv bredd, Tab, djup och Enter" fungerar också före första klicket; rummet börjar där pekaren står.
 * - Vägg: längd, Tab, vinkel, Enter ger väggen i den vinkeln (moturs från öster, som i CAD); Tab slog förut
 *   ihop siffrorna till en vägg på 150 m.
 */
import { test, expect, type Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const canvasPoint = async (page: Page, mmX: number, mmY: number) => {
  const box = (await page.getByTestId('editor-v2-canvas').boundingBox())!;
  return page.evaluate(({ mmX, mmY, box }) => {
    const d = window.__rfEditorDebug as unknown as { getView: () => { zoom: number; panX: number; panY: number }; getScale: () => { pixelsPerMm: number } };
    const v = d.getView();
    const k = d.getScale().pixelsPerMm;
    return { x: box.x + mmX * k * v.zoom + v.panX, y: box.y + mmY * k * v.zoom + v.panY };
  }, { mmX, mmY, box });
};

const wallsMm = (page: Page) =>
  page.evaluate(() => {
    const d = window.__rfEditorDebug as unknown as { getShapes: () => { type: string; coordinates: { x1: number; y1: number; x2: number; y2: number } }[]; getScale: () => { pixelsPerMm: number } };
    const k = d.getScale().pixelsPerMm;
    return d.getShapes().filter((s) => s.type === 'wall').map((w) => {
      const c = w.coordinates;
      return { len: Math.round(Math.hypot(c.x2 - c.x1, c.y2 - c.y1) / k), deg: Math.round((Math.atan2(-(c.y2 - c.y1), c.x2 - c.x1) * 180) / Math.PI) };
    });
  });

test('rum: bredd, Tab, djup och Enter före första klicket ger rummet med de måtten invändigt', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  await page.keyboard.press('r');
  const at = await canvasPoint(page, 1500, 1500);
  await page.mouse.move(at.x, at.y);
  await page.mouse.move(at.x + 4, at.y + 4);
  await page.keyboard.type('2100');
  await page.keyboard.press('Tab');
  await page.keyboard.type('2400');
  await page.keyboard.press('Enter');
  const naming = page.getByRole('dialog');
  await expect(naming).toBeVisible();
  const area = await page.evaluate(() => (window.__rfEditorDebug!.getShapes().find((s) => s.type === 'room') as { area?: number } | undefined)?.area ?? 0);
  expect(area).toBeCloseTo(2.1 * 2.4, 1);
});

test('vägg: längd, Tab, vinkel och Enter ritar väggen i vinkeln, aldrig en vägg av ihopslagna siffror', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  await page.keyboard.press('w');
  const a = await canvasPoint(page, 2000, 3000);
  await page.mouse.click(a.x, a.y);
  await page.mouse.move(a.x + 200, a.y + 10);
  await page.keyboard.type('1500');
  await page.keyboard.press('Tab');
  await page.keyboard.type('45');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expect.poll(() => wallsMm(page)).toEqual([{ len: 1500, deg: 45 }]);
});
