/**
 * Blad: one plan, a preset of the view switches per trade (Carl 2026-10-13).
 * Golv shows the floors with their legend and leaves out furniture and
 * electrics; Planritning leaves out the floors (and so the legend); a switch
 * flipped by hand turns the picker into "Eget urval".
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner, openLegend } from './lib/demoPlanner';

/** Pick a sheet and wait for the menu to close, so the next open is a fresh one. */
async function pick(page: Page, id: string) {
  await page.getByTestId('sheet-picker').click();
  await page.getByTestId(`sheet-${id}`).click();
  await expect(page.getByTestId('view-menu')).toBeHidden();
}

test('blad: Golv, Planritning och Eget urval över demots plan', async ({ page }) => {
  await openDemoPlanner(page);
  const picker = page.getByTestId('sheet-picker');
  // The sheet picker is "Visa", the Lager panel keeps its name: one word per idea (Carl 18 okt).
  await expect(picker).toContainText('Visa: Allt');
  await expect(page.getByText('Alla lager')).toHaveCount(0);

  await pick(page, 'floor');
  await expect(picker).toContainText('Golv');
  await openLegend(page);
  await expect(page.getByTestId('floor-legend')).toBeVisible();

  await pick(page, 'plan');
  await expect(picker).toContainText('Planritning');
  await expect(page.getByTestId('floor-legend')).toBeHidden();

  // Back to Golv, then Golvmönster off by hand: no sheet claims that view.
  await pick(page, 'floor');
  await page.getByTestId('sheet-picker').click();
  await page.getByTestId('plan-layer-expand-floor').click();
  await page.getByTestId('plan-layer-detail-floorPatterns').click();
  await page.keyboard.press('Escape');
  await expect(picker).toContainText('Eget urval');
});

/** How many furnishing objects (not El & tak) the plan draws right now (a Konva group named by the shape's id). */
const drawnObjects = (page: Page) =>
  page.evaluate(() => {
    type KNode = { name: () => string };
    const ids = new Set(
      (window.__rfEditorDebug!.getShapes() as Array<{ id: string; metadata?: { isUnifiedObject?: boolean; unifiedObjectId?: string } }>)
        // El & tak is its own group: sockets, switches and lamps are not furnishing.
        .filter((s) => s.metadata?.isUnifiedObject && !/outlet|switch|lamp|light|spot|dimmer/.test(s.metadata.unifiedObjectId ?? ''))
        .map((s) => s.id),
    );
    const stages = (window as unknown as { Konva: { stages: { find: (s: string) => KNode[] }[] } }).Konva.stages;
    const drawn = new Set<string>();
    for (const st of stages) for (const n of st.find('Group')) if (ids.has(n.name())) drawn.add(n.name());
    return { total: ids.size, drawn: drawn.size };
  });

test('Visning: bocka ur Inredning döljer all inredning med ett klick, sedan bara golvmönstren', async ({ page }) => {
  await openDemoPlanner(page);
  const picker = page.getByTestId('sheet-picker');
  const before = await drawnObjects(page);
  expect(before.drawn).toBeGreaterThan(0);

  await page.getByTestId('sheet-picker').click();
  const furnishing = page.getByTestId('plan-layer-group-furnishing');
  await expect(furnishing).toHaveAttribute('aria-checked', 'true');
  await furnishing.click();
  await expect(furnishing).toHaveAttribute('aria-checked', 'false');
  // Kitchen, bathroom and furniture: none is drawn now (the lamps belong to El & tak).
  await expect.poll(async () => (await drawnObjects(page)).drawn).toBe(0);
  await expect(picker).toContainText('Eget urval');

  // Golv down to its patterns only: the group says how much of it is on.
  await page.getByTestId('plan-layer-group-floor').click();
  await expect(page.getByTestId('plan-layer-group-floor')).toHaveAttribute('aria-checked', 'false');
  await page.getByTestId('plan-layer-expand-floor').click();
  await page.getByTestId('plan-layer-detail-floorPatterns').click();
  await expect(page.getByTestId('plan-layer-detail-floorPatterns')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('plan-layer-detail-floorColour')).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByTestId('plan-layer-count-floor')).toHaveText('1 av 5');
  await expect(page.getByTestId('floor-legend')).toBeHidden();

  // A sheet is still one tap, and it puts everything back the way it says.
  await page.keyboard.press('Escape');
  await pick(page, 'all');
  await expect(picker).toContainText('Visa: Allt');
  await expect.poll(async () => (await drawnObjects(page)).drawn).toBe(before.drawn);
});
