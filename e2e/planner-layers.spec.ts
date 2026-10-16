/**
 * planner-layer-list-hide-show: two lamps selected and hidden (⌘⇧H) are gone
 * from the plan and from select-all, but still on it; the toast takes them
 * back. The Lager list shows the group with a half eye when one is hidden,
 * hides a whole group, and "Visa allt" brings everything back. Visning no
 * longer has the per-category switches.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const SHOTS = process.env.RF_SHOTS;

test('Lager: dölj markerade, dölj en grupp, visa allt', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  const ids = await page.evaluate((c) => {
    const d = window.__rfEditorDebug!;
    return [
      (d.execute('object.place', { definitionId: 'downlight', center: { x: c.x - 100, y: c.y } }) as { id: string }).id,
      (d.execute('object.place', { definitionId: 'downlight', center: { x: c.x, y: c.y } }) as { id: string }).id,
      (d.execute('object.place', { definitionId: 'downlight', center: { x: c.x + 100, y: c.y } }) as { id: string }).id,
    ];
  }, c);
  const hiddenIds = () => page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.hidden).map((s) => s.id));
  const drawn = (id: string) =>
    page.evaluate((id) => {
      type N = { attrs: { name?: string } };
      const stages = (window as unknown as { Konva: { stages: { find: (f: (n: N) => boolean) => N[] }[] } }).Konva.stages;
      return stages.some((s) => s.find((n) => n.attrs.name === id).length > 0);
    }, id);

  // Two selected, ⌘⇧H: hidden, not drawn, not in select-all, still in the plan.
  await page.evaluate((ids) => window.__rfEditorDebug!.select(ids), ids.slice(0, 2));
  await expect(page.getByTestId('selection-hide')).toBeVisible();
  await page.keyboard.press('ControlOrMeta+Shift+h');
  await expect.poll(hiddenIds).toEqual(expect.arrayContaining(ids.slice(0, 2)));
  expect(await drawn(ids[0])).toBe(false);
  expect(await drawn(ids[2])).toBe(true);
  await page.keyboard.press('ControlOrMeta+a');
  const all = await page.evaluate(() => window.__rfEditorDebug!.getSelection());
  expect(all).not.toContain(ids[0]);
  expect(all).toContain(ids[2]);
  await page.keyboard.press('Escape');

  // Lager: one group, half eye; "Visa allt (2 dolda)".
  await page.getByTestId('layers-toggle').click();
  const showAll = page.getByTestId('layers-show-all');
  await expect(showAll).toContainText('2');
  const groupEye = page.locator('[data-testid^="layer-eye-cat:"]').first();
  await expect(groupEye).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/layers-mixed.png` });
  // The eye on a mixed group shows all; a second click hides the group.
  await groupEye.click();
  await expect.poll(hiddenIds).toEqual([]);
  await groupEye.click();
  expect(await drawn(ids[2])).toBe(false);
  await expect(showAll).toBeVisible();
  await showAll.click();
  await expect.poll(() => drawn(ids[2])).toBe(true);
  expect(await drawn(ids[0])).toBe(true);
  await expect(showAll).toBeHidden();

  // A group opens to its things; a click selects on the plan.
  await page.locator('[data-testid^="layer-cat:"] button').first().click();
  await page.getByTestId(`layer-item-${ids[1]}`).click();
  expect(await page.evaluate(() => window.__rfEditorDebug!.getSelection())).toEqual([ids[1]]);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/layers-open.png` });

  // Visning has no per-category switches any more.
  await page.getByTestId('view-settings-trigger').click();
  await expect(page.locator('[data-testid^="v2-cat-toggle-"]')).toHaveCount(0);
});
