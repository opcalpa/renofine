/**
 * Rumsgräns och Dela rum (room-boundaries-and-free-rooms steps 1 and 4): a
 * line from wall to wall makes the room two without building a wall — the
 * named part keeps its name — and one Ångra makes it one. A room drawn with
 * no walls gets grips on its corners.
 */
import { test, expect, type Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const SHOTS = process.env.RF_SHOTS;

const toScreen = (page: Page, wx: number, wy: number) =>
  page.evaluate(({ wx, wy }) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + wx * v.zoom + v.panX, y: r.top + wy * v.zoom + v.panY };
  }, { wx, wy });

const center = (page: Page) =>
  page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });

test('Dela rum: en linje från vägg till vägg gör rummet till två, namnet stannar, ångra', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await center(page);
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - 250, y: c.y - 200 }, { x: c.x + 250, y: c.y - 200 }, { x: c.x + 250, y: c.y + 200 }, { x: c.x - 250, y: c.y + 200 }, { x: c.x - 250, y: c.y - 200 }],
      thicknessMM: 120,
    });
  }, c);
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Kök och vardagsrum');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();
  const rooms = () => page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'room' && !s.metadata?.detached).map((s) => s.name ?? ''));
  await expect.poll(async () => (await rooms()).length).toBe(1);

  const roomId = await page.evaluate(() => window.__rfEditorDebug!.getShapes().find((s) => s.type === 'room')!.id);
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), roomId);
  await page.getByTestId('room-split-start').click();
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug!.getTool())).toBe('room_split');
  const a = await toScreen(page, c.x + 50, c.y - 203);
  const b = await toScreen(page, c.x + 50, c.y + 203);
  await page.mouse.move(a.x, a.y);
  await page.mouse.click(a.x, a.y);
  await page.mouse.move(b.x, b.y, { steps: 4 });
  await page.mouse.click(b.x, b.y);
  await expect(page.getByText('Rummet är delat i två')).toBeVisible();
  for (let i = 0; i < 3 && (await naming.isVisible()); i++) await naming.getByRole('button', { name: /Hoppa över|Behåll/ }).click();
  await expect.poll(async () => (await rooms()).length).toBe(2);
  expect(await rooms()).toContain('Kök och vardagsrum');
  // A boundary, not a wall: thin, its own kind.
  const boundary = await page.evaluate(() => window.__rfEditorDebug!.getShapes().find((s) => s.type === 'wall' && s.metadata?.wallKind === 'boundary'));
  expect(boundary?.thicknessMM).toBe(1);
  if (SHOTS) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}/room-split.png` });
  }

  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(async () => (await rooms()).length).toBe(1);
});

test('ett rum utan väggar får hörngrepp, och ett drag ändrar formen och ytan', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await center(page);
  const id = await page.evaluate((c) => {
    const room = window.__rfEditorDebug!.execute('shape.add', {
      shape: { type: 'room', name: 'Skiss', area: 6, coordinates: { points: [{ x: c.x - 150, y: c.y - 100 }, { x: c.x + 150, y: c.y - 100 }, { x: c.x + 150, y: c.y + 100 }, { x: c.x - 150, y: c.y + 100 }] } },
    }) as { id: string };
    return room.id;
  }, c);
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), id);
  const grip = await page.evaluate((id) => {
    type N = { attrs: { name?: string }; getClientRect: () => { x: number; y: number; width: number; height: number } };
    const st = (window as unknown as { Konva: { stages: { find: (f: (n: N) => boolean) => N[]; container: () => HTMLElement }[] } }).Konva.stages[0];
    const n = st.find((n) => n.attrs.name === `roomvertex:${id}:2`)[0];
    if (!n) return null;
    const r = n.getClientRect();
    const b = st.container().getBoundingClientRect();
    return { x: b.left + r.x + r.width / 2, y: b.top + r.y + r.height / 2 };
  }, id);
  expect(grip).not.toBeNull();
  const area = () => page.evaluate((id) => window.__rfEditorDebug!.getShapes().find((s) => s.id === id)!.area ?? 0, id);
  const before = await area();
  await page.mouse.move(grip!.x, grip!.y);
  await page.mouse.down();
  await page.mouse.move(grip!.x + 40, grip!.y + 40, { steps: 6 });
  await page.mouse.up();
  await expect.poll(area).toBeGreaterThan(before);
});

test('Dela rum på ett rum utan väggar: linjen som slutar innanför kanten förs ut till den, rummet blir två, ångra', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await center(page);
  const id = await page.evaluate((c) => {
    const room = window.__rfEditorDebug!.execute('shape.add', {
      shape: { type: 'room', name: 'Sovrum', area: 12, coordinates: { points: [{ x: c.x - 200, y: c.y - 150 }, { x: c.x + 200, y: c.y - 150 }, { x: c.x + 200, y: c.y + 150 }, { x: c.x - 200, y: c.y + 150 }] } },
    }) as { id: string };
    return room.id;
  }, c);
  const rooms = () =>
    page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'room' && !s.metadata?.detached).map((s) => ({ name: s.name ?? '', area: s.area ?? 0 })));
  const before = await rooms();
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), id);
  await page.getByTestId('room-split-start').click();
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug!.getTool())).toBe('room_split');
  // 87 mm short of the outline at both ends (Carl's screenshot, 19 Oct): the cut still runs edge to edge.
  const a = await toScreen(page, c.x + 100, c.y - 141.3);
  const b = await toScreen(page, c.x + 100, c.y + 141.3);
  await page.mouse.move(a.x, a.y);
  await page.mouse.click(a.x, a.y);
  await page.mouse.move(b.x, b.y, { steps: 4 });
  await page.mouse.click(b.x, b.y);
  await expect(page.getByText('Rummet är delat i två')).toBeVisible();
  const naming = page.getByRole('dialog');
  for (let i = 0; i < 3 && (await naming.isVisible()); i++) await naming.getByRole('button', { name: /Hoppa över|Behåll/ }).click();
  await expect.poll(async () => (await rooms()).length).toBe(before.length + 1);
  const after = await rooms();
  const sovrum = after.find((r) => r.name === 'Sovrum')!;
  const other = after.find((r) => r.name !== 'Sovrum' && !before.some((b) => b.name === r.name))!;
  expect(sovrum.area).toBeGreaterThan(other.area);
  // The two halves are the whole room: 400 × 300 world units at the plan's scale.
  const wholeM2 = await page.evaluate(() => {
    const ppm = window.__rfEditorDebug!.getScale().pixelsPerMm || 0.1;
    return (400 * 300) / (ppm * ppm) / 1_000_000;
  });
  expect(Math.abs(sovrum.area + other.area - wholeM2)).toBeLessThan(0.02);
  const boundary = await page.evaluate(() => window.__rfEditorDebug!.getShapes().find((s) => s.type === 'wall' && s.metadata?.wallKind === 'boundary'));
  expect(boundary).toBeTruthy();
  if (SHOTS) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}/room-split-free.png` });
  }
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(async () => (await rooms()).length).toBe(before.length);
});

test('ett handformat rum visar Dela rum direkt, verktyget säger hur, och namnet stannar under etiketten (blind granskning 19 okt)', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await center(page);
  // An L: the long arm holds the area centroid, where the name is drawn.
  const id = await page.evaluate((c) => {
    const room = window.__rfEditorDebug!.execute('shape.add', {
      shape: {
        type: 'room',
        name: 'Vardagsrum',
        area: 20,
        metadata: { manualShape: true },
        coordinates: { points: [{ x: c.x - 300, y: c.y - 150 }, { x: c.x + 300, y: c.y - 150 }, { x: c.x + 300, y: c.y + 150 }, { x: c.x + 100, y: c.y + 150 }, { x: c.x + 100, y: c.y }, { x: c.x - 300, y: c.y }] },
      },
    }) as { id: string };
    return room.id;
  }, c);
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), id);
  await page.getByTestId('room-split-start').click();
  await expect(page.getByText('Klicka där linjen börjar och där den slutar')).toBeVisible();
  // Cut off the left end of the long arm: the name stays on the bigger part around the centroid.
  const a = await toScreen(page, c.x - 150, c.y - 140);
  const b = await toScreen(page, c.x - 150, c.y - 10);
  await page.mouse.click(a.x, a.y);
  await page.mouse.move(b.x, b.y, { steps: 4 });
  await page.mouse.click(b.x, b.y);
  await expect(page.getByText('Rummet är delat i två')).toBeVisible();
  const named = await page.evaluate(() => window.__rfEditorDebug!.getShapes().find((s) => s.type === 'room' && s.name === 'Vardagsrum')!.area ?? 0);
  const others = await page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'room' && s.name !== 'Vardagsrum').map((s) => s.area ?? 0));
  expect(others).toHaveLength(1);
  expect(named).toBeGreaterThan(others[0]);
});
