/**
 * A sheet that fits the plan you have, laid in whole, never lands on top of it
 * (Carl 2026-10-19: the el-plan laid over the layout doubled every wall loop,
 * and the rooms were reconciled into a 58 m² "balcony"). It gets a plan of its
 * own; the demo cannot make one, so it lies beside, and says so.
 */
import fs from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

type Shape = { id: string; type: string; area?: number; coordinates?: { points?: { x: number; y: number }[] }; metadata?: Record<string, unknown> };
const roomsOf = (page: Page) => page.evaluate(() => (window.__rfEditorDebug?.getShapes() ?? []).filter((s) => s.type === 'room') as unknown as Shape[]);
const box = (rooms: Shape[]) => {
  const pts = rooms.flatMap((r) => r.coordinates?.points ?? []);
  return { x0: Math.min(...pts.map((p) => p.x)), x1: Math.max(...pts.map((p) => p.x)), y0: Math.min(...pts.map((p) => p.y)), y1: Math.max(...pts.map((p) => p.y)) };
};

async function importFile(page: Page, file: string | { name: string; mimeType: string; buffer: Buffer }, whole: boolean) {
  await page.getByTestId('tool-import-drawing').click();
  await expect(page.getByTestId('underlay-picker')).toBeVisible({ timeout: 15000 });
  await page.getByTestId('underlay-picker-file').setInputFiles(file);
  const dialog = page.getByTestId('vector-import-dialog');
  await expect(dialog.getByTestId('vector-import-suggestion')).toContainText('rum', { timeout: 30000 });
  if (whole) {
    await expect(dialog.getByText('Lägg in hela ritningen som en egen plan')).toBeVisible();
    await dialog.getByTestId('vector-import-mode-whole').click();
  }
  await dialog.getByTestId('vector-import-confirm').click();
  await expect(dialog).toBeHidden({ timeout: 15000 });
  const panel = page.getByTestId('import-stages-panel');
  for (let i = 0; i < 6 && (await panel.isVisible()); i++) {
    const primary = panel.locator('button.bg-primary').first();
    if (await primary.isVisible()) await primary.click();
    else await panel.getByRole('button').last().click();
    await page.waitForTimeout(300);
  }
  await page.keyboard.press('Escape');
}

test('ett blad som passar planen, inlagt helt, hamnar aldrig ovanpå den', async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await openDemoPlanner(page, { blank: true });
  await importFile(page, 'e2e/fixtures/vektorplan-tre-rum.pdf', false);
  const first = await roomsOf(page);
  expect(first.length).toBeGreaterThan(0);

  // The same drawing under another name: it fits the plan exactly, as an el-plan fits its layout.
  const buffer = fs.readFileSync('e2e/fixtures/vektorplan-tre-rum.pdf');
  await importFile(page, { name: 'el-plan.pdf', mimeType: 'application/pdf', buffer }, true);
  await expect(page.getByText('läggs bredvid planen du har')).toBeVisible();
  const all = await roomsOf(page);
  const firstIds = new Set(first.map((r) => r.id));
  const kept = all.filter((r) => firstIds.has(r.id));
  const added = all.filter((r) => !firstIds.has(r.id));
  // The plan you had is untouched, the new rooms are as many, and they lie clear of it.
  expect(kept.map((r) => r.area)).toEqual(first.map((r) => r.area));
  expect(added.length).toBe(first.length);
  const a = box(first), b = box(added);
  expect(b.x0 > a.x1 || b.x1 < a.x0 || b.y0 > a.y1 || b.y1 < a.y0).toBe(true);
});
