/**
 * Golvlisten i hela bostaden (domen 8 dec § 1–2): golvlist i hallen → "Samma golvlist i 1 andra rum? (inte Badrum)" →
 * Ja → Mängder har en rad per sort med rätt antal rum, och badrummet står kvar som inte valt. Sovrummet utan val
 * föreslås bostadens list innan frågan besvarats.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.describe.configure({ timeout: 120_000 });

async function drawRoom(page: Page, name: string, dx: number) {
  const c = await page.evaluate((dx) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom + dx, y: (r.height / 2 - v.panY) / v.zoom };
  }, dx);
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - 150, y: c.y - 120 }, { x: c.x + 150, y: c.y - 120 }, { x: c.x + 150, y: c.y + 120 }, { x: c.x - 150, y: c.y + 120 }, { x: c.x - 150, y: c.y - 120 }],
      thicknessMM: 120,
    });
  }, c);
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill(name);
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();
  return c;
}

async function openRoom(page: Page, c: { x: number; y: number }) {
  const spot = await page.evaluate(({ wx, wy }) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + wx * v.zoom + v.panX, y: r.top + wy * v.zoom + v.panY };
  }, { wx: c.x - 60, wy: c.y + 50 });
  await page.mouse.dblclick(spot.x, spot.y);
  await expect(page.getByTestId('room-floor-panel')).toBeVisible();
}

test('golvlist i ett rum → Ja i frågan → Mängder: en sort i två rum, badrummet inte valt', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const hall = await drawRoom(page, 'Hall', -400);
  const bed = await drawRoom(page, 'Sovrum', 0);
  await drawRoom(page, 'Badrum', 400);
  await page.keyboard.press('Escape');

  await openRoom(page, hall);
  await page.getByTestId('row-room-skirting-toggle').click();
  await page.getByTestId('skirting-on').click();
  const offer = page.getByTestId('sibling-offer');
  await expect(offer).toContainText('Samma golvlist i 1 andra rum? (inte Badrum)');
  // Välj… shows the bathroom unticked.
  await page.getByTestId('sibling-offer-choose').click();
  const items = page.getByTestId('sibling-offer-item');
  await expect(items).toHaveCount(2);
  await expect(items.filter({ hasText: 'Badrum' }).locator('input')).not.toBeChecked();
  await expect(items.filter({ hasText: 'Sovrum' }).locator('input')).toBeChecked();
  await page.getByTestId('sibling-offer-apply').click();
  await expect(offer).toBeHidden();
  await expect(page.getByText(/Ändrat på 1 till/)).toBeVisible();

  // The bedroom now has its own value, no suggestion left.
  await page.keyboard.press('Escape');
  await openRoom(page, bed);
  await page.getByTestId('row-room-skirting-toggle').click();
  await expect(page.getByTestId('row-room-skirting-value')).toContainText('70 mm slät');
  await expect(page.getByTestId('skirting-house')).toHaveCount(0);

  // Mängder: one row per sort, the way in marks the rooms.
  await page.getByTestId('row-room-takeoff-toggle').click();
  await page.getByTestId('room-takeoff-whole-plan').click();
  await expect(page.getByTestId('plan-takeoff-skirting-0')).toContainText('70 mm slät');
  await expect(page.getByTestId('plan-takeoff-skirting-0')).toContainText('2 rum');
  await expect(page.getByTestId('plan-takeoff-skirting-unchosen')).toContainText('1 rum');
  await page.getByTestId('plan-takeoff-skirting-0').click();
  await expect(page.getByTestId('plan-takeoff-dialog')).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug!.getSelection().length)).toBe(2);
});

test('ett rum utan val föreslås bostadens golvlist med ett tryck', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const hall = await drawRoom(page, 'Hall', -300);
  const bed = await drawRoom(page, 'Sovrum', 100);
  await page.keyboard.press('Escape');
  await openRoom(page, hall);
  await page.getByTestId('row-room-skirting-toggle').click();
  await page.getByTestId('skirting-on').click();
  await page.getByTestId('sibling-offer-dismiss').click();
  await page.keyboard.press('Escape');

  await openRoom(page, bed);
  await page.getByTestId('row-room-skirting-toggle').click();
  await expect(page.getByTestId('skirting-house')).toContainText('Som resten av bostaden: 70 mm slät');
  await page.getByTestId('skirting-house-take').click();
  await expect(page.getByTestId('row-room-skirting-value')).toContainText('70 mm slät');
  await expect(page.getByTestId('skirting-house')).toHaveCount(0);
});
