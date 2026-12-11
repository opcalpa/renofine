/**
 * "Dela" i planen (Carl 11 dec: det måste funka i alla lägen). En lös skiva delas från sin meny (Bygg och ordna ›
 * Dela vid), och bänkskivan från Bänkskivedetaljer (raden Dela eller slå ihop), som öppnas likadant i plan, väggvy
 * och 3D. Ett Ångra-steg var.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ locale: 'sv-SE' });
test.use({ viewport: { width: 1400, height: 900 } });
test.describe.configure({ timeout: 120_000 });

async function kitchen(page: Page) {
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
  return c;
}

async function drop(page: Page, id: string, wx: number, wy: number) {
  await page.evaluate(({ id, wx, wy }) => {
    const v = window.__rfEditorDebug!.getView();
    const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
    const rect = container.getBoundingClientRect();
    const dt = new DataTransfer();
    dt.setData('application/x-renofine-object', id);
    const at = { clientX: rect.left + wx * v.zoom + v.panX, clientY: rect.top + wy * v.zoom + v.panY };
    for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
  }, { id, wx, wy });
}

const toPage = (page: Page, wx: number, wy: number) =>
  page.evaluate(({ wx, wy }) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + wx * v.zoom + v.panX, y: r.top + wy * v.zoom + v.panY };
  }, { wx, wy });

/** The widths of every thing of one library sort, as the plan shows them (the catalog's 600 until one is written). */
const widthsOf = (page: Page, objectId: string) =>
  page.evaluate(
    (objectId) =>
      window.__rfEditorDebug!
        .getShapes()
        .filter((s) => (s as { metadata?: { unifiedObjectId?: string } }).metadata?.unifiedObjectId === objectId)
        .map((s) => {
          const m = (s as { metadata?: { customWidthMM?: number } }).metadata;
          return Number(m?.customWidthMM ?? (s as { wallRelative?: { width?: number } }).wallRelative?.width ?? 600);
        })
        .sort((a, b) => a - b),
    objectId
  );

test('planen: en lös skiva delas från sin meny, Ångra gör den hel igen', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const c = await kitchen(page);
  await drop(page, 'custom_box', c.x, c.y);
  await expect.poll(() => widthsOf(page, 'custom_box')).toEqual([600]);

  const on = await toPage(page, c.x, c.y);
  await page.mouse.click(on.x, on.y, { button: 'right' });
  const menu = page.getByTestId('editor-context-menu');
  await menu.getByTestId('context-fold-build').click();
  // Clicked in the middle: the field says 300 of 600.
  await expect(menu.getByTestId('split-object-input')).toHaveValue('300');
  await expect(menu.getByTestId('split-object-row')).toContainText('av 600 mm');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/skiva-meny.png` });
  await menu.getByTestId('split-object-input').fill('200');
  await menu.getByTestId('split-object-input').press('Enter');
  await expect.poll(() => widthsOf(page, 'custom_box')).toEqual([200, 400]);
  await expect(page.getByText(/Två delar: 200 och 400 mm/)).toBeVisible();

  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => widthsOf(page, 'custom_box')).toEqual([600]);
  expect(errors).toEqual([]);
});

test('planen: bänkskivan delas och slås ihop i Bänkskivedetaljer', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const c = await kitchen(page);
  const px = await page.evaluate(() => window.__rfEditorDebug!.getScale().pixelsPerMm || 0.1);
  for (const dx of [-600, 0, 600]) await drop(page, 'base_cabinet', c.x + dx * px, c.y + 160);
  await expect.poll(async () => (await widthsOf(page, 'base_cabinet')).length).toBe(3);
  const joints = () =>
    page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => (s as { metadata?: { worktopJoint?: boolean } }).metadata?.worktopJoint).length);

  // The middle cabinet's details, and from there its worktop.
  await page.keyboard.press('Escape');
  const on = await toPage(page, c.x, c.y + 160);
  await page.mouse.dblclick(on.x, on.y);
  await page.getByTestId('object-details-panel').getByText('Bänkskiva', { exact: true }).click();
  await page.getByTestId('object-worktop-open').click();
  const panel = page.getByTestId('worktop-details-panel');
  await expect(panel).toBeVisible();
  await panel.getByText('Dela eller slå ihop').click();
  await expect(panel.getByTestId('worktop-cut-600')).toBeVisible();
  await expect(panel.getByTestId('worktop-cut-1200')).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/bankskiva-panel.png` });
  await panel.getByTestId('worktop-cut-600').click();
  await expect.poll(joints).toBe(1);
  await expect(panel).toBeVisible();
  await expect(panel.getByTestId('worktop-details-size')).toContainText('600');

  // The piece still open shows the joint; Slå ihop takes it away.
  if (!(await panel.getByTestId('worktop-join').isVisible())) await panel.getByText('Dela eller slå ihop').click();
  await panel.getByTestId('worktop-join').click();
  await expect.poll(joints).toBe(0);
  await expect(panel.getByTestId('worktop-details-size')).toContainText('1 800');
  expect(errors).toEqual([]);
});
