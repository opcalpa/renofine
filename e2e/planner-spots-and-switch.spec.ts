/**
 * Spottar och brytare (spot-track-count-and-switch-from-lamp): a track's
 * spots can be counted up and stay counted when the track gets longer; a
 * lamp's "Välj brytare" links the switch clicked on the plan.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const place = (page: import('@playwright/test').Page, definitionId: string, dx: number, dy: number) =>
  page.evaluate(({ definitionId, dx, dy }) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    const c = { x: (r.width / 2 - v.panX) / v.zoom + dx, y: (r.height / 2 - v.panY) / v.zoom + dy };
    return (window.__rfEditorDebug!.execute('object.place', { definitionId, center: c }) as { id: string }).id;
  }, { definitionId, dx, dy });

test('spottarna räknas upp och står kvar när skenan blir längre', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const id = await place(page, 'spot_track', 0, 0);
  await page.keyboard.press('Escape');
  await page.evaluate((id) => window.__rfEditorDebug!.getUi().setObjectDetailsId(id), id);
  const value = page.getByTestId('row-object-spots-value');
  await expect(value).toHaveText(/^3 · en per 400 mm$/);
  await page.getByTestId('row-object-spots-toggle').click();
  await page.getByTestId('spots-more').click();
  await expect(value).toHaveText(/^4 · en per 300 mm$/);
  // Longer track: the four stay, the spacing grows.
  await page.getByTestId('row-object-size-toggle').click();
  await page.getByTestId('object-details-width').fill('2000');
  await page.getByTestId('object-details-width').press('Enter');
  await expect(value).toHaveText(/^4 · en per 500 mm$/);
});

test('lampan väljer sin brytare: ett klick på brytaren i planen kopplar dem', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const lamp = await place(page, 'ceiling_lamp', -100, 0);
  const sw = await place(page, 'light_switch', 100, 0);
  await page.keyboard.press('Escape');
  await page.evaluate((id) => window.__rfEditorDebug!.getUi().setObjectDetailsId(id), lamp);
  await page.getByTestId('row-object-switches-toggle').click();
  await page.getByTestId('switch-links-choose').click();
  await expect(page.getByTestId('switch-links-choose')).toHaveAttribute('aria-pressed', 'true');
  const at = await page.evaluate((id) => {
    type N = { attrs: { name?: string }; getClientRect: () => { x: number; y: number; width: number; height: number } };
    const st = (window as unknown as { Konva: { stages: { find: (f: (n: N) => boolean) => N[]; container: () => HTMLElement }[] } }).Konva.stages[0];
    const n = st.find((n) => n.attrs.name === id)[0];
    const r = n.getClientRect();
    const b = st.container().getBoundingClientRect();
    return { x: b.left + r.x + r.width / 2, y: b.top + r.y + r.height / 2 };
  }, sw);
  await page.mouse.click(at.x, at.y);
  const controls = () => page.evaluate((id) => (window.__rfEditorDebug!.getShapes().find((s) => s.id === id)!.metadata?.controls as string[] | undefined) ?? [], sw);
  await expect.poll(controls).toEqual([lamp]);
  await expect(page.getByTestId('row-object-switches-value')).not.toHaveText('ingen brytare');
});
