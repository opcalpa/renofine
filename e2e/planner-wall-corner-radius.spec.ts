/**
 * Rundat hörn på väggar (rounded-corners-on-polygons steg 2): två väggar i L,
 * markera en, klicka hörnets lilla grepp → Väggdetaljer öppnar "Rundat hörn",
 * skriv 300, hörnet ritas som en båge på båda väggarna. Att dra greppet in i
 * hörnet rundar det också; ett ångra tar tillbaka det skarpa hörnet.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const SHOTS = process.env.RF_SHOTS;

const center = (page: Page) =>
  page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
const toPage = (page: Page, wx: number, wy: number) =>
  page.evaluate(({ wx, wy }) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + wx * v.zoom + v.panX, y: r.top + wy * v.zoom + v.panY };
  }, { wx, wy });
type N = { attrs: { name?: string; points?: number[]; x?: number; y?: number }; getClassName: () => string; getAbsolutePosition: () => { x: number; y: number } };
const konvaFind = (page: Page, name: string) =>
  page.evaluate((name) => {
    for (const st of (window as unknown as { Konva: { stages: { find: (f: (n: N) => boolean) => N[] }[] } }).Konva.stages) {
      const hit = st.find((n) => n.attrs.name === name)[0];
      if (hit) return { points: (hit.attrs.points?.length ?? 0) / 2, at: hit.getAbsolutePosition() };
    }
    return null;
  }, name);
const radii = (page: Page) =>
  page.evaluate(() =>
    window.__rfEditorDebug!
      .getShapes()
      .filter((s) => s.type === 'wall')
      .map((s) => (s as { metadata?: { cornerRadiiMM?: { start?: number; end?: number } } }).metadata?.cornerRadiiMM ?? null),
  );

test('två väggar i L: klicka hörnets grepp, skriv 300 mm, hörnet ritas rundat; dra greppet; ångra', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await center(page);
  // Top wall left → right, then down: the corner is at the top right.
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', { points: [{ x: c.x - 300, y: c.y - 150 }, { x: c.x + 150, y: c.y - 150 }, { x: c.x + 150, y: c.y + 200 }] });
  }, c);
  const ids = await page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall').map((s) => s.id));
  expect(ids).toHaveLength(2);
  expect((await konvaFind(page, ids[0]))?.points).toBe(4);
  if (SHOTS) await page.getByTestId('editor-v2-canvas').screenshot({ path: `${SHOTS}/C-1-rundat-horn-fore.png` });

  // Select the top wall: the corner gets its grip.
  const mid = await toPage(page, c.x - 100, c.y - 150);
  await page.mouse.click(mid.x, mid.y);
  const grip = await konvaFind(page, `cornerradius:${ids[0]}:end`);
  expect(grip).not.toBeNull();
  const box = (await page.locator('[data-testid="editor-v2-canvas"] .konvajs-content').boundingBox())!;
  await page.mouse.click(box.x + grip!.at.x, box.y + grip!.at.y);

  await expect(page.getByTestId('wall-details-panel')).toBeVisible();
  await expect(page.getByTestId('row-wall-corner-value')).toHaveText('skarpt');
  await expect(page.getByTestId('wall-corner-preview')).toBeVisible();
  await page.getByTestId('wall-corner-radius').fill('300');
  await page.getByTestId('wall-corner-radius').press('Enter');
  await expect.poll(() => radii(page)).toEqual([{ end: 300 }, { start: 300 }]);
  await expect(page.getByTestId('row-wall-corner-value')).toHaveText('300 mm');
  // The miniature says which corner is round, and by how much.
  await expect(page.getByTestId('wall-corner-end-radius')).toHaveText('300');
  // Both walls' outlines now carry the arc.
  await expect.poll(async () => (await konvaFind(page, ids[0]))?.points ?? 0).toBeGreaterThan(10);
  await expect.poll(async () => (await konvaFind(page, ids[1]))?.points ?? 0).toBeGreaterThan(10);
  if (SHOTS) {
    await page.getByTestId('wall-details-panel').screenshot({ path: `${SHOTS}/C-2-rundat-horn-rad-efter.png` });
    await page.getByTestId('editor-v2-canvas').screenshot({ path: `${SHOTS}/C-1-rundat-horn-efter.png` });
  }

  // Undo: sharp again.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => radii(page)).toEqual([null, null]);

  // Drag the grip into the bend: the corner rounds as you drag, one undo step.
  await page.getByTestId('wall-details-close').click();
  await page.mouse.click(mid.x, mid.y);
  const g = (await konvaFind(page, `cornerradius:${ids[0]}:end`))!;
  await page.mouse.move(box.x + g.at.x, box.y + g.at.y);
  await page.mouse.down();
  await page.mouse.move(box.x + g.at.x - 20, box.y + g.at.y + 20, { steps: 4 });
  await page.mouse.move(box.x + g.at.x - 40, box.y + g.at.y + 40, { steps: 4 });
  await page.mouse.up();
  const dragged = await radii(page);
  expect(dragged[0]?.end ?? 0).toBeGreaterThan(0);
  expect(dragged[1]?.start).toBe(dragged[0]?.end);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => radii(page)).toEqual([null, null]);
});

test('ett slutet rum: rundat ytterhörn, golvet följer bågen', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await center(page);
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - 300, y: c.y - 200 }, { x: c.x + 200, y: c.y - 200 }, { x: c.x + 200, y: c.y + 200 }, { x: c.x - 300, y: c.y + 200 }, { x: c.x - 300, y: c.y - 200 }],
    });
  }, c);
  await page.keyboard.press('Escape');
  const roomPoints = () =>
    page.evaluate(() => {
      const room = window.__rfEditorDebug!.getShapes().find((s) => s.type === 'room') as { coordinates?: { points?: unknown[] } } | undefined;
      return room?.coordinates?.points?.length ?? 0;
    });
  await expect.poll(roomPoints).toBe(4);
  const ids = await page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall').map((s) => s.id));
  const mid = await toPage(page, c.x - 50, c.y - 200);
  await page.mouse.click(mid.x, mid.y);
  // The right-click menu offers it too, for the corner nearest the click.
  const nearEnd = await toPage(page, c.x + 150, c.y - 200);
  await page.mouse.click(nearEnd.x, nearEnd.y, { button: 'right' });
  // A wall's corner is under Bygg och ordna › (fakta i raden, verb i menyn, 10 dec); a room's stands at the first level.
  await page.getByTestId('context-fold-build').click();
  await page.getByTestId('context-round-corner').click();
  await expect(page.getByTestId('wall-details-panel')).toBeVisible();
  await expect(page.getByTestId('wall-corner-end')).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('wall-corner-radius').fill('600');
  await page.getByTestId('wall-corner-radius').press('Enter');
  await expect.poll(roomPoints).toBeGreaterThan(10);
  if (SHOTS) {
    await page.getByTestId('editor-v2-canvas').screenshot({ path: `${SHOTS}/C-3-rundat-rum-efter.png` });
    await page.getByTestId('wall-details-panel').screenshot({ path: `${SHOTS}/C-2-rundat-horn-tva-horn-efter.png` });
  }
});

test('högerklick på RUMMET: "Runda hörnet" rundar hörnet närmast klicket, handtaget ligger på böjen', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await center(page);
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - 300, y: c.y - 200 }, { x: c.x + 200, y: c.y - 200 }, { x: c.x + 200, y: c.y + 200 }, { x: c.x - 300, y: c.y + 200 }, { x: c.x - 300, y: c.y - 200 }],
    });
  }, c);
  await page.keyboard.press('Escape');
  await expect
    .poll(() => page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'room').length))
    .toBe(1);
  if (SHOTS) await page.getByTestId('editor-v2-canvas').screenshot({ path: `${SHOTS}/C-2-runda-horn-fran-rummet-fore.png` });
  // Inside the room, near its bottom-left corner (where the bottom wall ends and the left one starts).
  const inside = await toPage(page, c.x - 240, c.y + 140);
  await page.mouse.click(inside.x, inside.y, { button: 'right' });
  const item = page.getByTestId('context-round-corner');
  await expect(item).toContainText('Runda hörnet');
  await item.click();
  await expect(page.getByTestId('wall-details-panel')).toBeVisible();
  await page.getByTestId('wall-corner-radius').fill('400');
  await page.getByTestId('wall-corner-radius').press('Enter');
  // Walls in drawing order: top, right, bottom, left. Only the bottom-left corner is round.
  await expect.poll(() => radii(page)).toEqual([null, null, { end: 400 }, { start: 400 }]);
  // The corner's handle sits on the bend, not out on the sharp corner point beyond it.
  const corner = await toPage(page, c.x - 300, c.y + 200);
  const handle = await page.evaluate(() => {
    type K = { attrs: { name?: string }; getAbsolutePosition: () => { x: number; y: number } };
    for (const st of (window as unknown as { Konva: { stages: { find: (f: (n: K) => boolean) => K[] }[] } }).Konva.stages) {
      const hit = st.find((n) => !!n.attrs.name?.startsWith('junction:') && n.attrs.name.endsWith(':bend'))[0];
      if (hit) return hit.getAbsolutePosition();
    }
    return null;
  });
  expect(handle).not.toBeNull();
  const box = (await page.locator('[data-testid="editor-v2-canvas"] .konvajs-content').boundingBox())!;
  expect(Math.hypot(box.x + handle!.x - corner.x, box.y + handle!.y - corner.y)).toBeGreaterThan(5);
  // Back on the room: the rounded corner is still its corner, offered to change (blind review 22 okt lost it).
  await page.getByTestId('wall-details-close').click();
  await page.keyboard.press('Escape');
  const again = await toPage(page, c.x - 150, c.y + 50);
  await page.mouse.click(again.x, again.y, { button: 'right' });
  await expect(page.getByTestId('context-round-corner')).toContainText('400 mm');
  await page.keyboard.press('Escape');
  if (SHOTS) await page.getByTestId('editor-v2-canvas').screenshot({ path: `${SHOTS}/C-2-runda-horn-fran-rummet-efter.png` });
});
