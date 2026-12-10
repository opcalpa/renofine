/**
 * Halvväggen och kedjan (Carl 27 okt, CLAUDE.md "Väggmodellen"): a wall between shower and
 * toilet that stops under the ceiling says "h 2 150" on the plan, and its wall view draws the
 * ceiling over the gap ("Glapp 250 mm", "Tak 2 400"), not the wall's top as the ceiling. One
 * wall of a room offers its whole chain.
 */
import { test, expect, type Page } from '@playwright/test';
import { openDemoPlanner, openSelectionMore } from './lib/demoPlanner';

const SHOTS = process.env.RF_SHOTS;

const konvaTexts = (page: Page, name: string) =>
  page.evaluate((name) => {
    type N = { text: () => string };
    const stages = (window as unknown as { Konva: { stages: { find: (sel: string) => N[] }[] } }).Konva.stages;
    return stages.flatMap((st) => st.find(`.${name}`).map((n) => n.text().replace(/[\u00a0\u202f]/g, " ")));
  }, name);

async function nameRoom(page: Page, name: string) {
  const naming = page.getByRole('dialog');
  await expect(naming).toBeVisible();
  await naming.getByPlaceholder(/Vardagsrum/).fill(name);
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();
}

test('halvväggen säger sin höjd i planen och väggvyn ritar taket över glappet', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - 200, y: c.y - 120 }, { x: c.x + 200, y: c.y - 120 }, { x: c.x + 200, y: c.y + 120 }, { x: c.x - 200, y: c.y + 120 }, { x: c.x - 200, y: c.y - 120 }],
      thicknessMM: 120,
    });
  }, c);
  await nameRoom(page, 'Badrum');
  const half = await page.evaluate((c) => {
    const [w] = window.__rfEditorDebug!.execute('wall.draw', { points: [{ x: c.x, y: c.y - 120 }, { x: c.x, y: c.y + 120 }], thicknessMM: 100 }) as { id: string }[];
    return w.id;
  }, c);
  const naming = page.getByRole('dialog');
  if (await naming.isVisible().catch(() => false)) await nameRoom(page, 'Dusch');
  await expect.poll(() => konvaTexts(page, 'wall-height-label')).toEqual([]);

  await page.evaluate((id) => window.__rfEditorDebug!.execute('wall.setHeight', { ids: [id], heightMM: 2150 }), half);
  await expect.poll(() => konvaTexts(page, 'wall-height-label')).toEqual(['h 2 150']);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/half-wall-plan.png` });

  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), half);
  await page.getByTestId('open-wall-details').click();
  await page.getByTestId('wall-details-show-elevation').click();
  await expect.poll(() => konvaTexts(page, 'elevation-ceiling-gap')).toEqual(['Glapp 250 mm']);
  expect(await konvaTexts(page, 'elevation-ceiling-label')).toEqual(['Tak 2 400']);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/half-wall-elevation.png` });
});

test('en vägg i ett rum: "Markera hela kedjan" markerar rummets väggar', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  const ids = await page.evaluate((c) => {
    const ws = window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - 200, y: c.y - 120 }, { x: c.x + 200, y: c.y - 120 }, { x: c.x + 200, y: c.y + 120 }, { x: c.x - 200, y: c.y + 120 }, { x: c.x - 200, y: c.y - 120 }],
      thicknessMM: 120,
    }) as { id: string }[];
    return ws.map((w) => w.id);
  }, c);
  await nameRoom(page, 'Rum');
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), ids[1]);
  await openSelectionMore(page, 'select');
  const chainButton = page.getByTestId('select-wall-chain');
  await expect(chainButton).toHaveText(/Markera hela kedjan \(4 väggar\)/);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/wall-chain-button.png` });
  await chainButton.click();
  await expect.poll(() => page.evaluate(() => [...window.__rfEditorDebug!.getSelection()].sort())).toEqual([...ids].sort());
});
