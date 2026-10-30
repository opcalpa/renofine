import { test, expect, type Page } from '@playwright/test';
import { dismissDemoGuide, openDemoPlanner } from './lib/demoPlanner';

/**
 * The phone looks at the drawing, never builds it (Carl 2026-10-20, granskning beslut 3):
 * no drawing tools, a line saying what the phone can do, one finger pans, two
 * fingers zoom, and a tap on a room opens its panel. Nothing on the plan changes.
 */
test.use({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });

type View = { zoom: number; panX: number; panY: number };
const view = (page: Page) => page.evaluate(() => (window.__rfEditorDebug as unknown as { getView: () => View }).getView());

test('a phone gets the drawing to look at, not to draw on', async ({ page }) => {
  await openDemoPlanner(page);
  const canvas = page.getByTestId('editor-v2-canvas');
  await expect(canvas).toHaveAttribute('data-view-only', 'true');
  await expect(page.getByTestId('phone-view-notice')).toContainText('Rita gör du på en dator');
  await expect(page.getByTestId('editor-v2-toolbar')).toHaveCount(0);

  const shapesBefore = await page.evaluate(() => JSON.stringify(window.__rfEditorDebug?.getShapes()));
  const box = (await canvas.boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: string, pts: [number, number][]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });

  // One finger pans.
  const start = await view(page);
  await touch('touchStart', [[cx, cy]]);
  for (let i = 1; i <= 6; i++) await touch('touchMove', [[cx + i * 10, cy + i * 5]]);
  await touch('touchEnd', []);
  const panned = await view(page);
  expect(panned.panX - start.panX).toBeCloseTo(60, 0);
  expect(panned.zoom).toBe(start.zoom);

  // Two fingers zoom in.
  await touch('touchStart', [[cx - 20, cy], [cx + 20, cy]]);
  for (let i = 1; i <= 6; i++) await touch('touchMove', [[cx - 20 - i * 10, cy], [cx + 20 + i * 10, cy]]);
  await touch('touchEnd', []);
  expect((await view(page)).zoom).toBeGreaterThan(start.zoom * 2);

  // A tap on a room selects it and opens its panel.
  await page.evaluate((v) => (window.__rfEditorDebug as unknown as { setView: (v: View) => void }).setView(v), start);
  const target = await page.evaluate(() => {
    const d = window.__rfEditorDebug as unknown as { getView: () => View; getShapes: () => Array<{ id: string; type: string; coordinates?: { points?: { x: number; y: number }[] } }> };
    const v = d.getView();
    const room = d.getShapes().find((s) => s.type === 'room' && s.coordinates?.points?.length)!;
    const pts = room.coordinates!.points!;
    const x = pts.reduce((a, p) => a + p.x, 0) / pts.length;
    const y = pts.reduce((a, p) => a + p.y, 0) / pts.length;
    return { id: room.id, x: x * v.zoom + v.panX, y: y * v.zoom + v.panY };
  });
  await touch('touchStart', [[box.x + target.x, box.y + target.y]]);
  await touch('touchEnd', []);
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug?.getSelection?.())).toEqual([target.id]);
  await expect(page.getByTestId('room-floor-panel')).toBeVisible();
  // Read mode: a row that changes the drawing shows its value and opens nothing; quantities still open.
  const panel = page.getByTestId('room-floor-panel');
  await expect(panel.locator('[data-testid$="-toggle"]:disabled').first()).toBeVisible();
  await panel.getByTestId('row-room-takeoff-toggle').tap();
  await expect(panel.getByTestId('room-takeoff-lines')).toBeVisible();

  // Looking changed nothing on the plan.
  expect(await page.evaluate(() => JSON.stringify(window.__rfEditorDebug?.getShapes()))).toBe(shapesBefore);
});

test('on a phone the drawing is one tap from the project, without swiping the tab bar', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'sv'));
  await page.goto('/');
  await page.getByText('Titta på ett exempel').locator('visible=true').first().click();
  await page.waitForURL(/\/projects\//);
  await dismissDemoGuide(page);
  const tab = page.getByRole('navigation').getByRole('button', { name: 'Ritning', exact: true });
  await expect(tab).toBeVisible();
  // In view as the page opens: the tab bar scrolls sideways, and a tab past its edge is a tab nobody finds.
  const box = (await tab.boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  await tab.click();
  await dismissDemoGuide(page);
  await expect(page.getByTestId('phone-view-notice')).toBeVisible({ timeout: 15000 });
  await expect(page).toHaveURL(/subtab=floorplan/);
});

test('zoomed out on a phone, no wall length is written across a room name', async ({ page }) => {
  await openDemoPlanner(page);
  await page.waitForTimeout(800);
  const clashes = await page.evaluate(() => {
    type Rect = { x: number; y: number; width: number; height: number };
    type Node = { name: () => string; text: () => string; getClientRect: () => Rect; isVisible: () => boolean };
    const stage = (window as unknown as { Konva: { stages: Array<{ find: (s: string) => Node[] }> } }).Konva.stages[0];
    const texts = stage.find('Text').filter((n) => n.isVisible());
    const names = texts.filter((n) => n.name().startsWith('roomlabel:'));
    const dims = texts.filter((n) => n.name().startsWith('dim:'));
    const hit = (a: Rect, b: Rect) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
    return dims.flatMap((d) => names.filter((n) => hit(d.getClientRect(), n.getClientRect())).map((n) => `${d.text()} over ${n.text()}`));
  });
  expect(clashes).toEqual([]);
});

test('the demo kitchen and bath show what goes where', async ({ page }) => {
  await openDemoPlanner(page);
  type Obj = { type: string; roomId?: string; metadata?: { unifiedObjectId?: string; demoFixture?: string } };
  const fixture = () => page.evaluate(() => (window.__rfEditorDebug!.getShapes() as unknown as Obj[]).filter((s) => s.metadata?.demoFixture === 'kitchen-bath'));
  // Six kitchen modules with the sink and the hob on two of them (30 okt), outlets, the bath, its shower wall.
  await expect.poll(async () => (await fixture()).length).toBe(17);
  const ids = (await fixture()).map((s) => s.metadata?.unifiedObjectId).filter(Boolean);
  for (const id of ['base_cabinet', 'kitchen_sink', 'cooktop', 'refrigerator', 'double_outlet', 'plumbing_shower', 'plumbing_toilet', 'plumbing_floor_drain']) {
    expect(ids, id).toContain(id);
  }
});

test('the top bar fits a 390 px phone: Rumsbeskrivning reads in full and 3D is on screen', async ({ page }) => {
  await openDemoPlanner(page);
  const link = page.getByTestId('room-description-link');
  await expect(link).toBeVisible();
  // Not truncated: the word fits its box.
  expect(await link.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  for (const el of [link, page.getByTestId('view-3d')]) {
    const box = (await el.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(390);
  }
});

test('on a phone the wall view is for looking too: no tool rail, no library, no save', async ({ page }) => {
  await openDemoPlanner(page);
  // Point at a room first, as the switch asks: then Vägg shows it straight on.
  const box = (await page.getByTestId('editor-v2-canvas').boundingBox())!;
  const target = await page.evaluate(() => {
    const d = window.__rfEditorDebug as unknown as { getView: () => View; getShapes: () => Array<{ id: string; type: string; coordinates?: { points?: { x: number; y: number }[] } }> };
    const v = d.getView();
    const room = d.getShapes().find((s) => s.type === 'room' && s.coordinates?.points?.length)!;
    const pts = room.coordinates!.points!;
    return { x: (pts.reduce((a, p) => a + p.x, 0) / pts.length) * v.zoom + v.panX, y: (pts.reduce((a, p) => a + p.y, 0) / pts.length) * v.zoom + v.panY };
  });
  await page.touchscreen.tap(box.x + target.x, box.y + target.y);
  await expect(page.getByTestId('room-floor-panel')).toBeVisible();
  await page.getByTestId('view-wall').first().tap();
  await expect(page.getByTestId('elevation-view-plan')).toBeVisible({ timeout: 15_000 });
  const shapesBefore = await page.evaluate(() => JSON.stringify(window.__rfEditorDebug?.getShapes()));
  await expect(page.getByTestId('elevation-v2-rail')).toHaveCount(0);
  await expect(page.getByTestId('elevation-tool-opening')).toHaveCount(0);
  await expect(page.getByTitle(/^Spara/)).toHaveCount(0);
  expect(await page.evaluate(() => JSON.stringify(window.__rfEditorDebug?.getShapes()))).toBe(shapesBefore);
});
