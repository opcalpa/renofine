/**
 * hidden-shapes-survive-delete-all-2026-10-22 + canvas-surface-design-review (D1, våg 7).
 *
 * Carl at Rindögatan: "jag har deletat allt på ytan men i Lager kan jag fortfarande välja att dölja vissa saker".
 * Cmd+A takes what can be seen; Delete after it used to leave the hidden cabinet and the drawing under the plan
 * behind, invisible but listed. Now Delete asks first and names what would stay; yes empties the plan and Lager,
 * the board says the plan is empty, and one Ångra brings it all back. Lager marks a hidden row "dold", and a
 * drawing under the plan has its own "Ta bort".
 */
import { test, expect, type Page } from '@playwright/test';
import { openDemoPlanner, openSelectionMore } from './lib/demoPlanner';

const SHOTS = process.env.RF_SHOTS;
// A 2x2 grey PNG: a drawing under the plan without touching storage.
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR42mNk+M9Qz0AEYBxVSF8AAJ3/A/2ihYlrAAAAAElFTkSuQmCC';

const shapes = (page: Page) =>
  page.evaluate(() => window.__rfEditorDebug!.getShapes().map((s) => ({ id: s.id, hidden: !!(s as { hidden?: boolean }).hidden })));

test('Ta bort allt: Delete efter Cmd+A frågar om det dolda och underlaget, tömmer planen och Lager, Ångra tar tillbaka', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  // An empty plan invites instead of showing a grid: no buttons in the toolbar's colour.
  const invite = page.getByTestId('empty-plan-invite');
  await expect(invite).toBeVisible();
  await expect(invite.locator('.bg-primary')).toHaveCount(0);

  const ids = await page.evaluate((png) => {
    const d = window.__rfEditorDebug!;
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    const v = d.getView();
    const c = { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
    const cabinet = (d.execute('object.place', { definitionId: 'base_cabinet', center: { x: c.x - 150, y: c.y } }) as { id: string }).id;
    const table = (d.execute('object.place', { definitionId: 'furniture_dining_table', center: { x: c.x + 150, y: c.y } }) as { id: string }).id;
    const drawing = (
      d.execute('shape.add', {
        shape: { type: 'image', name: 'Rindögatan', imageUrl: png, imageOpacity: 0.5, locked: true, coordinates: { x: c.x - 400, y: c.y - 300, width: 800, height: 600 } },
      }) as { id: string }
    ).id;
    return { cabinet, table, drawing };
  }, PNG);
  await expect(invite).toBeHidden();

  // Hide the cabinet the way a person does: select it, ⌘⇧H.
  await page.evaluate((id) => window.__rfEditorDebug!.select!([id]), ids.cabinet);
  await openSelectionMore(page, 'more');
  await expect(page.getByTestId('selection-hide')).toBeVisible();
  await page.keyboard.press('ControlOrMeta+Shift+h');
  await expect.poll(async () => (await shapes(page)).find((s) => s.id === ids.cabinet)?.hidden).toBe(true);

  // Lager says it is hidden.
  await page.getByTestId('sheet-picker').click();
  await page.getByTestId('layers-toggle').click();
  // The tree: the cabinet stands in no room, under "Utanför rum › Inredning".
  const tree = page.getByTestId('layers-panel');
  await tree.locator('[data-key="out"]').getByTestId('tree-row-chevron').click();
  await tree.locator('[data-key="out/furnishing"]').getByTestId('tree-row-chevron').click();
  await expect(page.getByTestId(`layer-item-hidden-${ids.cabinet}`)).toBeVisible();
  await page.getByTestId('sheet-picker').click();
  await page.getByTestId('layers-toggle').click();

  // Cmd+A takes the table only; Delete asks, and names the hidden cabinet and the drawing.
  await page.keyboard.press('Escape');
  await page.keyboard.press('ControlOrMeta+a');
  expect(await page.evaluate(() => window.__rfEditorDebug!.getSelection!())).toEqual([ids.table]);
  await page.keyboard.press('Delete');
  const dialog = page.getByTestId('clear-plan-dialog');
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId('clear-plan-row-hidden')).toContainText('Underskåp');
  await expect(page.getByTestId('clear-plan-row-drawings')).toContainText('Rindögatan');
  await expect(page.getByTestId('clear-plan-row-visible')).toContainText('1');
  // Enter must not empty the plan: the way out has the focus.
  await expect(page.getByTestId('clear-plan-cancel')).toBeFocused();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/clear-plan-ask.png` });

  // Yes: the plan is empty, Lager is gone, the board invites again.
  await page.getByTestId('clear-plan-all').click();
  await expect(dialog).toBeHidden();
  await expect.poll(async () => (await shapes(page)).length).toBe(0);
  await expect(page.getByTestId('layers-panel')).toHaveCount(0);
  await expect(invite).toBeVisible();

  // One Ångra: all three back, the cabinet still hidden, the drawing still locked.
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(async () => (await shapes(page)).length).toBe(3);
  expect((await shapes(page)).find((s) => s.id === ids.cabinet)?.hidden).toBe(true);
  expect(await page.evaluate((id) => !!(window.__rfEditorDebug!.getShapes().find((s) => s.id === id) as { locked?: boolean }).locked, ids.drawing)).toBe(true);

  // "Bara det du ser" keeps the unseen: the table goes, the cabinet and the drawing stay.
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Delete');
  await page.getByTestId('clear-plan-visible').click();
  await expect.poll(async () => (await shapes(page)).map((s) => s.id).sort()).toEqual([ids.cabinet, ids.drawing].sort());

  // Nothing left to see: Delete with nothing selected still asks, it does not do nothing.
  await page.keyboard.press('Delete');
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId('clear-plan-visible')).toHaveCount(0);
  await page.getByTestId('clear-plan-cancel').click();

  // The drawing under the plan has its own Ta bort in Lager.
  await page.getByTestId('sheet-picker').click();
  await page.getByTestId('layers-toggle').click();
  await page.locator('[data-testid="layer-drawings"] button').first().click();
  const row = page.getByTestId(`layer-item-remove-${ids.drawing}`);
  await row.hover();
  await row.click();
  await expect.poll(async () => (await shapes(page)).map((s) => s.id)).toEqual([ids.cabinet]);
});
