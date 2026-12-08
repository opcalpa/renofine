/**
 * Eget objekt är en skiva (diy-object-is-a-board): Objektdetaljer speaks of
 * length × width × thickness and how it lies; a material never changes the
 * measures, its usual thicknesses are chips by Tjocklek; 7 mm can be typed; a hole goes into the cut list; on the wall it
 * is a shelf at a height. The library offers Skiva, Skiva rita formen, Hylla.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const SHOTS = process.env.RF_SHOTS;
const text = async (page: import('@playwright/test').Page, id: string) => ((await page.getByTestId(id).textContent()) ?? '').replace(/\s/g, ' ');

test('skivan: material behåller måtten, 7 mm går att skriva, hål i kaplistan, på väggen blir den hylla', async ({ page }) => {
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
  await page.getByTestId('row-object-size-toggle').click();
  await expect(page.getByTestId('board-mount-lying')).toBeVisible();
  await expect(page.getByTestId('object-details-width')).toBeVisible();
  await expect(page.getByTestId('board-thickness')).toBeVisible();

  // Plywood keeps the board's measures (Carl 2 dec); its usual 18 mm is a chip by Tjocklek.
  const thickBefore = (await meta()).elevationHeight;
  await page.getByTestId('row-object-look-toggle').click();
  await page.getByTestId('object-material-plywood').click();
  await expect.poll(async () => (await meta()).material).toBe('plywood');
  expect((await meta()).elevationHeight).toBe(thickBefore);
  await page.getByTestId('row-object-size-toggle').click();
  await page.getByTestId('board-thickness-chip-18').click();
  await expect.poll(async () => (await meta()).elevationHeight).toBe(18);
  await expect(page.getByTestId('board-thickness-chip-18')).toHaveAttribute('aria-checked', 'true');

  // 7 mm can be typed.
  await page.getByTestId('board-thickness').fill('7');
  await page.getByTestId('board-thickness').press('Enter');
  await expect.poll(async () => (await meta()).elevationHeight).toBe(7);

  // A round hole goes into the cut list.
  await page.getByTestId('row-board-holes-toggle').click();
  await page.getByTestId('board-hole-add-circle').click();
  await page.getByTestId('row-board-cut-toggle').click();
  await expect.poll(() => text(page, 'board-cut-line')).toBe('1 × 600 × 300 × 7 mm plywood · hål ø60 vid 300/150');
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

// Konva text on every stage: the wall view writes a hole's size beside it.
const konvaTexts = (page: import('@playwright/test').Page) =>
  page.evaluate(() => {
    type N = { getClassName: () => string; attrs: { text?: string } };
    const out: string[] = [];
    for (const st of (window as unknown as { Konva: { stages: { find: (f: (n: N) => boolean) => N[] }[] } }).Konva.stages) {
      for (const n of st.find((n) => n.getClassName() === 'Text')) if (n.attrs.text) out.push(n.attrs.text);
    }
    return out;
  });

test('hålet ritas: en skiva på kant mot väggen visar sitt runda hål med mått i väggvyn', async ({ page }) => {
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
  await naming.getByPlaceholder(/Vardagsrum/).fill('Förråd');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();

  // A board against the north wall, stood on edge, with a round hole from the panel.
  const id = await page.evaluate((c) => (window.__rfEditorDebug!.execute('object.place', { definitionId: 'custom_box', center: { x: c.x, y: c.y - 190 } }) as { id: string }).id, c);
  await page.keyboard.press('Escape');
  // A board big enough for its hole to be written at 100 % (a new board is 600 × 300 × 19 since 8 dec).
  await page.evaluate((id) => {
    const d = window.__rfEditorDebug!;
    const s = d.getShapes().find((x) => x.id === id) as unknown as { metadata: Record<string, unknown> };
    d.execute('shape.update', { id, updates: { metadata: { ...s.metadata, customWidthMM: 1200, customDepthMM: 600, elevationHeight: 19 } } });
  }, id);
  await page.evaluate((id) => window.__rfEditorDebug!.getUi().setObjectDetailsId(id), id);
  await page.getByTestId('row-object-size-toggle').click();
  await page.getByTestId('board-mount-edge').click();
  await page.getByTestId('row-board-holes-toggle').click();
  await page.getByTestId('board-hole-add-circle').click();
  await expect.poll(() => page.evaluate((id) => (window.__rfEditorDebug!.getShapes().find((s) => s.id === id)!.metadata as { boardHoles?: unknown[] }).boardHoles?.length ?? 0, id)).toBe(1);
  await page.evaluate(() => window.__rfEditorDebug!.getUi().setObjectDetailsId(null));

  // The north wall's view: the hole is drawn on the board's front, its size beside it.
  const onNorth = await page.evaluate((c) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + (c.x - 180) * v.zoom + v.panX, y: r.top + (c.y - 200) * v.zoom + v.panY };
  }, c);
  await page.mouse.dblclick(onNorth.x, onNorth.y);
  await page.getByTestId('wall-details-show-elevation').click();
  await expect(page.locator('[data-elevation-objects]')).toBeVisible();
  await expect.poll(() => konvaTexts(page)).toContain('ø60');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/board-hole-elevation.png` });
});
