import { test, expect, type Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

/**
 * Carl 21 okt: "Det du skrev in är det som står på ritningen, och det snickaren mäter på plats."
 * A room drawn 2 400 × 3 100 inside is written 2 400 and 3 100 on the room's side (2 700 and 3 400
 * outside), and typing 2 600 on an inside figure makes the room 2 600 inside.
 */

type Dim = { name: string; text: string; x: number; y: number; inside: boolean };

/** The plan's wall lengths: text, centre on screen, and whether it stands inside the newest room. */
const dims = (page: Page) =>
  page.evaluate(() => {
    type Rect = { x: number; y: number; width: number; height: number };
    type Node = { name: () => string; text: () => string; getClientRect: () => Rect; isVisible: () => boolean };
    const stage = (window as unknown as { Konva: { stages: Array<{ find: (s: string) => Node[] }> } }).Konva.stages[0];
    const shapes = window.__rfEditorDebug!.getShapes() as Array<{ type: string; coordinates: { points?: { x: number; y: number }[] } }>;
    const room = shapes.filter((s) => s.type === 'room').pop();
    const view = (window as unknown as { __rfEditorDebug: { getView?: () => { zoom: number; panX: number; panY: number } } }).__rfEditorDebug.getView?.();
    const pts = room?.coordinates.points ?? [];
    const inPoly = (p: { x: number; y: number }) => {
      let c = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const a = pts[i], b = pts[j];
        if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
      }
      return c;
    };
    return stage
      .find('Text')
      .filter((n) => n.isVisible() && n.name().startsWith('dim:'))
      .map((n) => {
        const r = n.getClientRect();
        const x = r.x + r.width / 2, y = r.y + r.height / 2;
        const world = view ? { x: (x - view.panX) / view.zoom, y: (y - view.panY) / view.zoom } : { x, y };
        return { name: n.name(), text: n.text().replace(/\s/g, ' '), x, y, inside: inPoly(world) };
      });
  }) as Promise<Dim[]>;

const roomSize = (page: Page) =>
  page.evaluate(() => {
    const shapes = window.__rfEditorDebug!.getShapes() as Array<{ type: string; coordinates: { points?: { x: number; y: number }[] } }>;
    const pts = shapes.filter((s) => s.type === 'room').pop()?.coordinates.points ?? [];
    const xs = pts.map((p) => Math.round(p.x * 10)), ys = pts.map((p) => Math.round(p.y * 10));
    return { w: Math.max(...xs) - Math.min(...xs), d: Math.max(...ys) - Math.min(...ys) };
  });

test('a room drawn 2 400 × 3 100 inside reads its inside, and a typed 2 600 makes it 2 600', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const box = (await page.getByTestId('editor-v2-canvas').boundingBox())!;
  await page.keyboard.press('r');
  await page.mouse.click(box.x + 300, box.y + 150);
  await page.mouse.move(box.x + 420, box.y + 300, { steps: 5 });
  await page.keyboard.type('2400');
  await page.keyboard.press('Tab');
  await page.keyboard.type('3100');
  await page.keyboard.press('Enter');
  await page.keyboard.press('v');
  await expect.poll(async () => (await dims(page)).length).toBe(4);

  const before = await dims(page);
  // Never the centre line (2 550 / 3 250); each figure is the face it stands beside.
  for (const d of before) {
    expect(['2 400 mm', '3 100 mm', '2 700 mm', '3 400 mm'], `${d.name} ${d.text}`).toContain(d.text);
    expect(['2 400 mm', '3 100 mm'].includes(d.text), `${d.name} ${d.text} inside=${d.inside}`).toBe(d.inside);
  }
  // The room's walls are read from the room: the four figures are what was typed.
  expect(before.map((d) => d.text).sort()).toEqual(['2 400 mm', '2 400 mm', '3 100 mm', '3 100 mm']);
  const inner = before.find((d) => d.text === '2 400 mm');
  expect(inner, JSON.stringify(before)).toBeTruthy();

  // Click the inside figure: the box shows 2 400, and 2 600 makes the room 2 600 inside.
  await page.mouse.click(box.x + inner!.x, box.y + inner!.y);
  const input = page.getByTestId('wall-length-input');
  await expect(input).toBeVisible();
  await expect(input).toHaveValue('2400');
  // The box says which measure it holds (blind review 21 okt: only the tooltip said "inside").
  await expect(page.getByTestId('wall-length-where')).toHaveText('mm invändigt');
  await input.fill('2600');
  await input.press('Enter');

  await expect.poll(async () => (await roomSize(page)).w).toBe(2600);
  expect((await roomSize(page)).d).toBe(3100);
  await expect.poll(async () => (await dims(page)).map((d) => d.text).sort()).toEqual(['2 600 mm', '2 600 mm', '3 100 mm', '3 100 mm']);
});

test('"Mittlinjen" under Visning writes centre lines again', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const box = (await page.getByTestId('editor-v2-canvas').boundingBox())!;
  await page.keyboard.press('r');
  await page.mouse.click(box.x + 300, box.y + 150);
  await page.mouse.move(box.x + 420, box.y + 300, { steps: 5 });
  await page.keyboard.type('2400');
  await page.keyboard.press('Tab');
  await page.keyboard.type('3100');
  await page.keyboard.press('Enter');
  await page.keyboard.press('v');
  await page.getByTestId('sheet-picker').click();
  await page.getByTestId('view-menu-settings').click();
  await page.getByTestId('dimension-reference').getByRole('radio', { name: 'Mittlinjen' }).click();
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await dims(page)).map((d) => d.text).sort()).toEqual(['2 550 mm väggmitt', '2 550 mm väggmitt', '3 250 mm väggmitt', '3 250 mm väggmitt']);
  // The choice is a habit: it is still there after a reload.
  expect(await page.evaluate(() => localStorage.getItem('renofine.dimensionReference'))).toBe('centre');
  await page.evaluate(() => localStorage.removeItem('renofine.dimensionReference'));
});
