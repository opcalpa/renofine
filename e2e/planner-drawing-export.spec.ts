/**
 * Export som ritning (BACKLOG sheet-export-with-title-block, room-sheet,
 * worktop-cut-list-sheet): the room's Rumsblad opens from its bar and from
 * its right-click menu, the Visa menu exports the sheet on screen, and the
 * green button downloads a PDF on the paper chosen. The PDF is checked as a
 * file: it starts %PDF and its page is A3 (or A4) landscape in points.
 */
import { test, expect, Page, Download } from '@playwright/test';
import fs from 'node:fs';
import { openDemoPlanner } from './lib/demoPlanner';

type Shape = { id: string; type: string; wallRelative?: unknown };
const U = 0.1;
const W = 3200;
const D = 2400;
const O = 100;
const h = 60;

const shapes = (page: Page) => page.evaluate(() => window.__rfEditorDebug!.getShapes() as unknown as Shape[]);

async function kitchenWithRow(page: Page) {
  await openDemoPlanner(page, { blank: true });
  await page.evaluate(
    (pts) => window.__rfEditorDebug!.execute('wall.draw', { points: pts, thicknessMM: 120 }),
    [[-h, -h], [W + h, -h], [W + h, D + h], [-h, D + h], [-h, -h]].map(([x, y]) => ({ x: O + x * U, y: O + y * U }))
  );
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Kök');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden({ timeout: 15000 });
  for (const xMM of [300, 900, 1500]) {
    await page.evaluate(({ x, y }) => window.__rfEditorDebug!.placeObject!('base_cabinet', { x, y }), { x: O + xMM * U, y: O + 250 * U });
  }
  await expect.poll(async () => (await shapes(page)).filter((s) => s.wallRelative).length).toBe(3);
  await page.keyboard.press('Escape');
}

async function roomScreenPoint(page: Page) {
  return page.evaluate(
    ({ x, y }) => {
      const v = window.__rfEditorDebug!.getView();
      const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
      return { x: r.left + x * v.zoom + v.panX, y: r.top + y * v.zoom + v.panY };
    },
    { x: O + (W / 2) * U, y: O + (D * 0.7) * U }
  );
}

/** The dialog's one primary button: the one a first-time user clicks. */
async function downloadWithPrimary(page: Page): Promise<Download> {
  const dialog = page.getByTestId('drawing-sheet-dialog');
  const primary = dialog.locator('button.bg-primary');
  await expect(primary).toHaveCount(1);
  await expect(primary).toContainText('Ladda ner PDF');
  const [download] = await Promise.all([page.waitForEvent('download'), primary.click()]);
  return download;
}

/** The PDF's bytes, with its page size read off the MediaBox (points). */
async function pdfOf(download: Download) {
  const file = await download.path();
  const bytes = fs.readFileSync(file!);
  const text = bytes.toString('latin1');
  const box = /\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(text);
  return { bytes, head: text.slice(0, 5), size: box ? [Number(box[1]), Number(box[2])] : null, pages: (text.match(/\/Type\s*\/Page\b/g) ?? []).length };
}

test('Rumsblad från rummets verktygsrad: väggarna, planen och taket, nedladdat som A3 i skala', async ({ page }) => {
  test.setTimeout(120000);
  await kitchenWithRow(page);
  const at = await roomScreenPoint(page);
  await page.mouse.click(at.x, at.y);
  await page.getByTestId('room-sheet-open').click();

  const dialog = page.getByTestId('drawing-sheet-dialog');
  await expect(dialog).toBeVisible();
  const sheet = dialog.getByTestId('drawing-sheet-svg');
  await expect(sheet).toBeVisible();
  // A view per wall, the plan and the ceiling, each titled with its scale; the title block names the sheet.
  await expect(sheet.locator('text', { hasText: /^Vägg A/ })).toHaveCount(1);
  await expect(sheet.locator('text', { hasText: /^Vägg D/ })).toHaveCount(1);
  await expect(sheet.locator('text', { hasText: /^Plan\s/ })).toHaveCount(1);
  await expect(sheet.locator('text', { hasText: /^Takplan/ })).toHaveCount(1);
  await expect(sheet.locator('text', { hasText: /^RUMSBLAD KÖK$/ })).toHaveCount(1);
  await expect(sheet.locator('text', { hasText: 'Alla mått kontrolleras på plats.' })).toHaveCount(1);
  await page.waitForTimeout(300);
  if (process.env.SHOTS) await dialog.screenshot({ path: `${process.env.SHOTS}/A-1-rumsblad-efter.png` });

  const pdf = await pdfOf(await downloadWithPrimary(page));
  expect(pdf.head).toBe('%PDF-');
  expect(pdf.pages).toBe(1);
  // A3 landscape: 420 × 297 mm = 1 190.55 × 841.89 pt.
  expect(pdf.size && Math.round(pdf.size[0])).toBe(1191);
  expect(pdf.size && Math.round(pdf.size[1])).toBe(842);
  expect(pdf.bytes.length).toBeGreaterThan(3000);
});

test('Rumsblad från högerklick, A4, och kaplistan som eget blad', async ({ page }) => {
  test.setTimeout(120000);
  await kitchenWithRow(page);
  const at = await roomScreenPoint(page);
  await page.mouse.click(at.x, at.y);
  await page.mouse.click(at.x, at.y, { button: 'right' });
  await page.getByTestId('context-room-sheet').click();
  const dialog = page.getByTestId('drawing-sheet-dialog');
  await expect(dialog.getByTestId('drawing-sheet-svg')).toBeVisible();

  await dialog.getByTestId('drawing-sheet-paper-A4').click();
  const a4 = await pdfOf(await downloadWithPrimary(page));
  expect(a4.size && Math.round(a4.size[0])).toBe(842);
  expect(a4.size && Math.round(a4.size[1])).toBe(595);

  // The cut list: the pieces of the worktop over the three cabinets, 1 800 long.
  await dialog.getByTestId('drawing-sheet-choice').click();
  await page.getByTestId('drawing-sheet-option-worktop').click();
  const sheet = dialog.getByTestId('drawing-sheet-svg');
  await expect(sheet.locator('text', { hasText: /^BÄNKSKIVANS KAPLISTA$/ })).toHaveCount(1);
  await expect(sheet.locator('text', { hasText: /^1\s800$/ })).toHaveCount(1);
  await page.waitForTimeout(300);
  if (process.env.SHOTS) await dialog.screenshot({ path: `${process.env.SHOTS}/A-3-kaplista-efter.png` });
});

test('Exportera som ritning från Visa: bladet på skärmen blir PDF:en', async ({ page }) => {
  test.setTimeout(120000);
  await openDemoPlanner(page);
  await page.getByTestId('sheet-picker').click();
  await page.getByTestId('sheet-floor').click();
  await expect(page.getByRole('menu')).toBeHidden();
  await page.getByTestId('sheet-picker').click();
  await page.getByTestId('export-drawing').click();
  const dialog = page.getByTestId('drawing-sheet-dialog');
  const sheet = dialog.getByTestId('drawing-sheet-svg');
  await expect(sheet).toBeVisible();
  // The sheet on screen was Golv, so the PDF is Golv: its legend says the floor runs under the cabinets.
  await expect(sheet.locator('text', { hasText: /^GOLV$/ })).toHaveCount(1);
  await expect(sheet.locator('text', { hasText: 'Skåp och vitvaror: golvet går under' })).toHaveCount(1);
  await page.waitForTimeout(300);
  if (process.env.SHOTS) await dialog.screenshot({ path: `${process.env.SHOTS}/A-2-golv-export-efter.png` });
  const pdf = await pdfOf(await downloadWithPrimary(page));
  expect(pdf.head).toBe('%PDF-');
  expect(pdf.bytes.length).toBeGreaterThan(5000);
});
