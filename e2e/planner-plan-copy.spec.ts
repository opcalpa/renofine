/**
 * "Skapa en kopia" in the plan list (Carl 16 dec): the whole drawing on a new plan, opened at once, and the project
 * untouched: the copy's rooms get no project room. On the s2hemagare test account's own project, never Carl's; the
 * copy is deleted again at the end.
 */
import { test, expect, type Page } from '@playwright/test';
import { login } from './helpers/auth';
import { dismissDemoGuide } from './lib/demoPlanner';

const EMAIL = process.env.E2E_S2_EMAIL ?? '';
const PASSWORD = process.env.E2E_S2_PASSWORD ?? '';
const PROJECT = process.env.E2E_S2_PROJECT ?? 'e332d224-4498-4c5e-9619-cf593063ce99';

type S = { id: string; type: string; roomId?: string; metadata?: Record<string, unknown> };
const shapes = (page: Page) => page.evaluate(() => window.__rfEditorDebug!.getShapes() as unknown as S[]);

test('Skapa en kopia opens the copy; its rooms are sketches and the project gets no room', async ({ page }) => {
  test.skip(!EMAIL || !PASSWORD, 'needs the s2 test account');
  test.setTimeout(120000);
  await login(page, EMAIL, PASSWORD);
  await page.goto(`/projects/${PROJECT}?tab=spaceplanner&subtab=floorplan`);
  await dismissDemoGuide(page);
  await expect(page.getByTestId('editor-v2-canvas')).toBeVisible({ timeout: 30000 });
  await page.waitForFunction(() => (window.__rfEditorDebug?.getShapes().length ?? 0) > 0, null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  const original = await shapes(page);
  const linked = original.filter((s) => s.type === 'room' && s.roomId).length;

  await page.locator('button:has(svg.lucide-layers)').first().click();
  const row = page.getByRole('menuitem').filter({ has: page.getByTestId('plan-copy') }).first();
  await row.hover();
  await row.getByTestId('plan-copy').click();
  await expect(page.getByText(/är skapad och öppen/).first()).toBeVisible({ timeout: 20000 });
  await expect.poll(async () => (await shapes(page)).length, { timeout: 20000 }).toBe(original.length);
  const copy = await shapes(page);
  expect(copy.some((c) => original.some((o) => o.id === c.id))).toBe(false);
  const rooms = copy.filter((s) => s.type === 'room');
  expect(rooms.length).toBe(original.filter((s) => s.type === 'room').length);
  // Past the planner's room-row debounce: still no project room taken or made.
  await page.waitForTimeout(6000);
  const later = (await shapes(page)).filter((s) => s.type === 'room');
  expect(later.every((r) => !r.roomId && typeof r.metadata?.copiedFrom === 'string')).toBe(true);
  expect(linked).toBeGreaterThan(0);

  // Clean up: delete the copy (the plan that is open now). The plan list is still open from the copy.
  if (!(await page.getByRole('menu').isVisible())) await page.locator('button:has(svg.lucide-layers)').first().click();
  const copyRow = page.getByRole('menuitem').filter({ hasText: /– kopia/ }).last();
  await copyRow.hover();
  await copyRow.locator('button:has(svg.lucide-trash2)').click({ force: true });
  await page.getByRole('alertdialog').getByRole('button', { name: /ta bort|radera|delete/i }).last().click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
});
