/**
 * Teckenförklaringen som en rad (dom 3 dec § 6): folded from the start to "Golv 91,7 m² · 7 golv", opened by a click
 * and remembered; its rows are ways in: hover lights the rooms and changes nothing, a click selects them.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ locale: 'sv-SE' });

const lit = (page: import('@playwright/test').Page) =>
  page.evaluate(() =>
    (window as unknown as { Konva: { stages: { find: (sel: string) => unknown[] }[] } }).Konva.stages.reduce((n, st) => n + st.find('.legend-lit').length, 0)
  );

test('teckenförklaringen: en rad som summerar golvet, raderna tänder och markerar rummen', async ({ page }) => {
  // A fresh visitor once; the reload at the end keeps what the click left.
  await page.addInitScript(() => {
    if (window.sessionStorage.getItem('legend-test')) return;
    window.sessionStorage.setItem('legend-test', '1');
    window.localStorage.removeItem('rf.legendOpen');
  });
  await openDemoPlanner(page);
  const title = page.getByTestId('legend-dock-title');
  // Folded: the plan's floor in one line.
  await expect(title).toHaveText(/^Golv [\d\s,]+ m² · \d+ golv$/);
  await expect(page.getByTestId('floor-legend')).toHaveCount(0);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/legend-rad.png` });

  await title.click();
  const rows = page.locator('[data-testid^="floor-legend-row-"]');
  await expect(rows.first()).toBeVisible();

  // Hover lights the rooms and changes nothing.
  const before = await page.evaluate(() => window.__rfEditorDebug!.getSelection());
  await rows.first().hover();
  await expect.poll(() => lit(page)).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.__rfEditorDebug!.getSelection())).toEqual(before);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/legend-hover.png` });
  await page.mouse.move(700, 300);
  await expect.poll(() => lit(page)).toBe(0);

  // A click selects them: every one a room.
  await rows.first().click();
  const picked = await page.evaluate(() => {
    const dbg = window.__rfEditorDebug!;
    const ids = dbg.getSelection();
    return ids.map((id) => dbg.getShapes().find((s) => s.id === id)?.type);
  });
  expect(picked.length).toBeGreaterThan(0);
  expect(new Set(picked)).toEqual(new Set(['room']));

  // Opened, it stays open the next time.
  await page.reload();
  await expect(page.getByTestId('legend-dock-toggle')).toHaveAttribute('aria-expanded', 'true', { timeout: 20000 });
});
