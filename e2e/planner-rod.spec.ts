/**
 * Stav i Platsbyggt (domen 8 dec § 5): Skiva och Stav. "kvartsstav" i sökningen ställer ut kortet Stav som
 * kvartsrund 15 × 15; raden Form säger det som bygghandeln säljer ("Kvartsstav 15 × 15 · 2 100 mm"), och Kantig
 * med snabbmåttet 45 × 45 gör den till en Regel.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.describe.configure({ timeout: 120_000 });

type S = { id: string; type: string; wallRelative?: { wallId?: string }; metadata?: Record<string, unknown> };
const shapes = (page: Page) => page.evaluate(() => window.__rfEditorDebug!.getShapes() as unknown as S[]);
const rods = async (page: Page) => (await shapes(page)).filter((s) => s.metadata?.unifiedObjectId === 'custom_rod');

async function drawRoom(page: Page) {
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
  await naming.getByPlaceholder(/Vardagsrum/).fill('Vardagsrum');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();
  return c;
}

const toScreen = (page: Page, wx: number, wy: number) =>
  page.evaluate(({ wx, wy }) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + wx * v.zoom + v.panX, y: r.top + wy * v.zoom + v.panY };
  }, { wx, wy });

test('"kvartsstav" ställer ut Stav kvartsrund; Kantig 45 × 45 gör den till en Regel', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await drawRoom(page);
  await page.keyboard.press('Escape');

  await page.getByTestId('tool-objects').click();
  await page.getByPlaceholder(/Sök objekt/).fill('kvartsstav');
  await expect(page.getByRole('button', { name: /^Stav$/ })).toHaveCount(1);
  await page.getByRole('button', { name: /^Stav$/ }).click();
  const at = await toScreen(page, c.x, c.y);
  await page.mouse.move(at.x, at.y, { steps: 5 });
  await page.mouse.click(at.x, at.y);

  await expect.poll(async () => (await rods(page)).length).toBe(1);
  const [r] = await rods(page);
  expect([r.metadata?.form, r.metadata?.customDepthMM, r.metadata?.elevationHeight]).toEqual(['quarter', 15, 15]);

  await page.keyboard.press('Escape');
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), r.id);
  await page.mouse.dblclick(at.x, at.y);
  await expect(page.getByTestId('row-object-form-value')).toHaveText('Kvartsstav 15 × 15 · 2\u00a0100 mm');
  await page.getByTestId('row-object-form-toggle').click();
  await page.getByTestId('rod-form-square').click();
  await page.getByTestId('rod-size-square-45-45').click();
  await expect(page.getByTestId('row-object-form-value')).toHaveText('Regel 45 × 45 · 2\u00a0100 mm');
  const [after] = await rods(page);
  expect([after.metadata?.form ?? null, after.metadata?.customDepthMM, after.metadata?.elevationHeight]).toEqual([null, 45, 45]);
});
