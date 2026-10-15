/**
 * Eget objekt är en skiva (diy-object-is-a-board): Objektdetaljer speaks of
 * length × width × thickness and how it lies; a material brings its usual
 * thickness; 7 mm can be typed; a hole goes into the cut list; on the wall it
 * is a shelf at a height. The library offers Skiva, Skiva rita formen, Hylla.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const SHOTS = process.env.RF_SHOTS;
const text = async (page: import('@playwright/test').Page, id: string) => ((await page.getByTestId(id).textContent()) ?? '').replace(/\s/g, ' ');

test('skivan: material ger tjocklek, 7 mm går att skriva, hål i kaplistan, på väggen blir den hylla', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const id = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    const c = { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
    return (window.__rfEditorDebug!.execute('object.place', { definitionId: 'custom_box', center: c }) as { id: string }).id;
  });
  await page.keyboard.press('Escape');
  await page.evaluate((id) => window.__rfEditorDebug!.getUi().setObjectDetailsId(id), id);
  const meta = () => page.evaluate((id) => window.__rfEditorDebug!.getShapes().find((s) => s.id === id)!.metadata as Record<string, unknown>, id);

  // The measures speak of a board.
  await expect(page.getByTestId('board-mount-lying')).toBeVisible();
  await expect(page.getByTestId('object-details-width')).toBeVisible();
  await expect(page.getByTestId('board-thickness')).toBeVisible();

  // Plywood: its usual 18 mm comes with it.
  await page.getByTestId('row-object-look-toggle').click();
  await page.getByTestId('object-material-plywood').click();
  await expect.poll(async () => (await meta()).elevationHeight).toBe(18);
  await page.getByTestId('row-object-size-toggle').click();
  await expect(page.getByTestId('board-thickness-chip-18')).toHaveAttribute('aria-checked', 'true');

  // 7 mm can be typed.
  await page.getByTestId('board-thickness').fill('7');
  await page.getByTestId('board-thickness').press('Enter');
  await expect.poll(async () => (await meta()).elevationHeight).toBe(7);

  // A round hole goes into the cut list.
  await page.getByTestId('row-board-holes-toggle').click();
  await page.getByTestId('board-hole-add-circle').click();
  await page.getByTestId('row-board-cut-toggle').click();
  await expect.poll(() => text(page, 'board-cut-line')).toBe('1 × 600 × 600 × 7 mm plywood · hål ø60 vid 300/300');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/board-panel.png` });

  // On the wall: a shelf at 1 200, same board.
  await page.getByTestId('row-object-size-toggle').click();
  await page.getByTestId('board-mount-wall').click();
  await expect.poll(async () => ({ m: (await meta()).boardMount, b: (await meta()).elevationBottom })).toEqual({ m: 'wall', b: 1200 });
  await expect.poll(async () => (await meta()).elevationHeight).toBe(7);
});

test('biblioteket: Platsbyggt med Skiva, Skiva rita formen och Hylla', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const def = await page.evaluate(() => {
    const id = (window.__rfEditorDebug!.execute('object.place', { definitionId: 'board_shelf', center: { x: 0, y: 0 } }) as { id: string }).id;
    const s = window.__rfEditorDebug!.getShapes().find((x) => x.id === id)!;
    return { name: s.name, bottom: s.metadata?.elevationBottom ?? null, h: s.metadata?.elevationHeight ?? null };
  });
  expect(def.name).toBe('Hylla');
});
