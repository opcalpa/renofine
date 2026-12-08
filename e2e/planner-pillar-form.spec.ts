/**
 * Pelarens form (domen 8 dec § 5): ett kort, Pelare, med Form Rund · Halvrund · Kvartsrund · Kantig.
 * - "halvpelare" i sökningen ställer ut kortet Pelare som halvrund, mot väggen
 * - formen byts i Objektdetaljer och diametern står kvar
 * - en sparad halvrund pelare (det gamla kortet) läses som Pelare med formen Halvrund
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.describe.configure({ timeout: 120_000 });

type S = { id: string; type: string; wallRelative?: { wallId?: string }; metadata?: Record<string, unknown> };
const shapes = (page: Page) => page.evaluate(() => window.__rfEditorDebug!.getShapes() as unknown as S[]);
const pillars = async (page: Page) => (await shapes(page)).filter((s) => String(s.metadata?.unifiedObjectId ?? '').startsWith('structure_pillar'));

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

test('"halvpelare" ställer ut Pelare halvrund mot väggen; Form byts och diametern står kvar', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await drawRoom(page);
  await page.keyboard.press('Escape');

  await page.getByTestId('tool-objects').click();
  await page.getByPlaceholder(/Sök objekt/).fill('halvpelare');
  // One card, Pelare; the old half-round card is gone from the library.
  await expect(page.getByRole('button', { name: /^Pelare$/ })).toHaveCount(1);
  await expect(page.getByRole('button', { name: /halvrund/i })).toHaveCount(0);
  await page.getByRole('button', { name: /^Pelare$/ }).click();
  const at = await toScreen(page, c.x, c.y - 180);
  await page.mouse.move(at.x, at.y, { steps: 5 });
  await page.mouse.click(at.x, at.y);

  await expect.poll(async () => (await pillars(page)).length).toBe(1);
  const [p] = await pillars(page);
  expect(p.metadata?.unifiedObjectId).toBe('structure_pillar');
  expect(p.metadata?.form).toBe('half');
  expect([p.metadata?.customWidthMM, p.metadata?.customDepthMM]).toEqual([300, 150]);
  // The flat side on the wall, like the old half-round card.
  expect(p.wallRelative?.wallId).toBeTruthy();

  // Form in Objektdetaljer: Rund gives Ø 300 again.
  await page.keyboard.press('Escape');
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), p.id);
  const box = await toScreen(page, c.x, c.y - 182);
  await page.mouse.dblclick(box.x, box.y);
  await expect(page.getByTestId('row-object-form-value')).toHaveText('Halvrund');
  await page.getByTestId('row-object-form-toggle').click();
  await page.getByTestId('pillar-form-round').click();
  await expect(page.getByTestId('row-object-form-value')).toHaveText('Rund');
  const [after] = await pillars(page);
  expect([after.metadata?.form, after.metadata?.customWidthMM, after.metadata?.customDepthMM]).toEqual(['round', 300, 300]);
});

test('en sparad halvrund pelare (det gamla kortet) läses som Pelare med formen Halvrund', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await drawRoom(page);
  await page.keyboard.press('Escape');
  const id = await page.evaluate((c) => {
    const s = window.__rfEditorDebug!.execute('object.place', { definitionId: 'structure_pillar_half', center: { x: c.x, y: c.y } }) as { id: string };
    return s.id;
  }, c);
  const spot = await toScreen(page, c.x, c.y);
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), id);
  await page.mouse.dblclick(spot.x, spot.y);
  await expect(page.getByTestId('row-object-form-value')).toHaveText('Halvrund');
});
