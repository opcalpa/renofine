/**
 * Kopiera utseende (copy-look-between-objects-2026-12-07, Carl 7 dec): the look of one wall unit (kulör and front)
 * copied in the menu at the click and pasted on a base unit; "Samma utseende på alla" lays it on every wall unit in
 * the room in one undo step. The base unit keeps its own front: a wall unit's front does not fit it.
 */
import { test, expect, type Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const SHOTS = process.env.RF_SHOTS;
type Meta = { color?: string; metadata?: { front?: unknown; unifiedObjectId?: string } };
const shapeOf = (page: Page, id: string) =>
  page.evaluate((id) => window.__rfEditorDebug!.getShapes().find((s) => s.id === id) as unknown as Meta, id);

test('kopiera utseendet: ett överskåp till ett underskåp, och till alla överskåp i rummet', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - 250, y: c.y - 200 }, { x: c.x + 250, y: c.y - 200 }, { x: c.x + 250, y: c.y + 200 }, { x: c.x - 250, y: c.y + 200 }, { x: c.x - 250, y: c.y - 200 }],
      thicknessMM: 120,
    });
  }, c);
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Kök');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();
  const drop = async (id: string, dx: number) => {
    await page.evaluate(({ id, wx, wy }) => {
      const v = window.__rfEditorDebug!.getView();
      const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
      const rect = container.getBoundingClientRect();
      const dt = new DataTransfer();
      dt.setData('application/x-renofine-object', id);
      const at = { clientX: rect.left + wx * v.zoom + v.panX, clientY: rect.top + wy * v.zoom + v.panY };
      for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
    }, { id, wx: c.x + dx, wy: c.y - 160 });
    await page.keyboard.press('Escape');
    return page.evaluate((id) => window.__rfEditorDebug!.getShapes().filter((s) => s.metadata?.unifiedObjectId === id).at(-1)!.id, id);
  };
  const w1 = await drop('wall_cabinet', -180);
  const w2 = await drop('wall_cabinet', -60);
  const w3 = await drop('wall_cabinet', 60);
  const base = await drop('base_cabinet', 180);
  // The first wall unit: Salvia, open.
  await page.evaluate((id) => {
    const d = window.__rfEditorDebug!;
    const s = d.getShapes().find((x) => x.id === id)!;
    d.execute('shape.update', { id, updates: { color: '#a8b59b', metadata: { ...s.metadata, front: { rows: [{ kind: 'open' }] } } } });
  }, w1);

  const where: Record<string, number> = { [w1]: -180, [w2]: -60, [w3]: 60, [base]: 180 };
  const menuAt = async (id: string) => {
    await page.evaluate(() => window.__rfEditorDebug!.select([]));
    const at = await page.evaluate(({ wx, wy }) => {
      const v = window.__rfEditorDebug!.getView();
      const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
      return { x: r.left + wx * v.zoom + v.panX, y: r.top + wy * v.zoom + v.panY };
    }, { wx: c.x + where[id], wy: c.y - 170 });
    await page.mouse.click(at.x, at.y, { button: 'right' });
    const menu = page.getByTestId('editor-context-menu');
    await expect(menu).toBeVisible();
    return menu;
  };

  let menu = await menuAt(w1);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/copy-look-menu.png` });
  await menu.getByTestId('appearance-copy-look-copy').click();
  await page.keyboard.press('Escape');

  menu = await menuAt(base);
  await menu.getByTestId('appearance-copy-look-paste').click();
  await expect.poll(async () => (await shapeOf(page, base)).color).toBe('#a8b59b');
  // A wall unit's front does not fit a base unit: it keeps its own.
  expect((await shapeOf(page, base)).metadata?.front).toBeUndefined();
  await page.keyboard.press('Escape');

  menu = await menuAt(w1);
  await expect(menu.getByTestId('appearance-copy-look-alikes')).toContainText('alla 3');
  await menu.getByTestId('appearance-copy-look-alikes').click();
  for (const id of [w2, w3]) {
    await expect.poll(async () => (await shapeOf(page, id)).color).toBe('#a8b59b');
    expect((await shapeOf(page, id)).metadata?.front).toEqual({ rows: [{ kind: 'open' }] });
  }
  await page.keyboard.press('Escape');
  // One Ångra takes the whole room back.
  await page.keyboard.press('ControlOrMeta+z');
  for (const id of [w2, w3]) await expect.poll(async () => (await shapeOf(page, id)).color).not.toBe('#a8b59b');
});
