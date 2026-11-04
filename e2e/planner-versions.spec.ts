/**
 * plan-versions-and-revision-clouds: save the drawing as rev A, move a wall and add a door, and
 * "Visa ändringar sedan dess" draws two revision clouds with a line saying what changed; Stäng
 * takes them away. In the demo the versions live in the browser, so a reload keeps rev A.
 */
import { test, expect, type Page } from '@playwright/test';
import { dismissDemoGuide, openDemoPlanner } from './lib/demoPlanner';

const SHOTS = process.env.RF_SHOTS;

const clouds = (page: Page) =>
  page.evaluate(() => {
    type N = { attrs: { name?: string } };
    const stages = (window as unknown as { Konva: { stages: { find: (f: (n: N) => boolean) => N[] }[] } }).Konva.stages;
    return stages.reduce((n, s) => n + s.find((x) => x.attrs.name === 'revision-cloud').length, 0);
  });

test('spara rev A, flytta en vägg och lägg en dörr: två moln, Stäng tar bort dem', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openDemoPlanner(page, { blank: true });

  const ids = await page.evaluate(() => {
    const d = window.__rfEditorDebug!;
    d.execute('wall.draw', { points: [{ x: 100, y: 100 }, { x: 500, y: 100 }, { x: 500, y: 400 }] });
    d.execute('wall.draw', { points: [{ x: 900, y: 100 }, { x: 900, y: 400 }] });
    const walls = d.getShapes().filter((s) => s.type === 'wall') as unknown as { id: string; coordinates: { x1: number; x2: number; y1: number; y2: number } }[];
    const top = walls.find((w) => w.coordinates.y1 === 100 && w.coordinates.y2 === 100)!;
    const lone = walls.find((w) => w.coordinates.x1 === 900)!;
    return { top: top.id, lone: lone.id };
  });

  // Visa → "Ändringar sedan en version" opens Versioner.
  await page.getByTestId('plan-menu-trigger').click();
  await page.getByTestId('plan-menu-versions').click();
  const panel = page.getByTestId('versions-panel');
  await expect(panel).toBeVisible();
  await expect(panel.getByTestId('versions-empty')).toBeVisible();

  // The only green button is the save, and it says which letter the version gets.
  const primary = panel.locator('.bg-primary');
  await expect(primary).toHaveCount(1);
  await expect(primary).toHaveText('Spara som rev A');
  await panel.getByTestId('versions-name').fill('Till snickaren');
  await primary.click();
  await expect(panel.getByTestId('versions-row')).toHaveCount(1);
  await expect(panel.getByTestId('versions-row')).toContainText('Till snickaren');
  await expect(primary).toHaveText('Spara som rev B');

  // Since rev A: the lone wall moved 600 mm, a new door in the top wall.
  await page.evaluate(({ top, lone }) => {
    const d = window.__rfEditorDebug!;
    d.execute('shape.move', { ids: [lone], dx: 60, dy: 0 });
    d.execute('opening.add', { wallId: top, t: 0.5, kind: 'door' });
  }, ids);
  expect(await clouds(page)).toBe(0);

  await panel.getByTestId('versions-show').click();
  await expect.poll(() => clouds(page)).toBe(2);
  const banner = page.getByTestId('versions-banner');
  await expect(banner).toContainText('Ändrat sedan rev A');
  await expect(banner).toContainText('1 ny dörr');
  await expect(banner).toContainText('1 vägg flyttad');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/versions-clouds.png` });

  // Stäng: no clouds, the drawing as it was.
  const before = await page.evaluate(() => window.__rfEditorDebug!.getShapes().length);
  await banner.getByTestId('versions-banner-close').click();
  await expect.poll(() => clouds(page)).toBe(0);
  await expect(banner).toBeHidden();
  expect(await page.evaluate(() => window.__rfEditorDebug!.getShapes().length)).toBe(before);

  // The visitor's versions stay in this browser with her drawing.
  await page.waitForTimeout(1200);
  await page.reload();
  await dismissDemoGuide(page);
  await page.waitForFunction(() => !!window.__rfEditorDebug);
  await page.getByTestId('plan-menu-trigger').click();
  await page.getByTestId('plan-menu-versions').click();
  await expect(page.getByTestId('versions-row')).toHaveCount(1);
  await page.getByTestId('versions-show').click();
  await expect.poll(() => clouds(page)).toBe(2);
});
