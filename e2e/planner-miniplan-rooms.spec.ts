/**
 * The wall view's mini plan is a map of the home, not just of the room: drag
 * it to look around (that is not a click on a wall), and double-click another
 * room to walk into it — still facing the same way.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const SOUTH = 'south';

async function nameNewRooms(page: Page, names: string[]) {
  for (const name of names) {
    const naming = page.getByRole('dialog');
    await expect(naming).toBeVisible();
    await naming.getByPlaceholder(/Vardagsrum/).fill(name);
    await naming.getByRole('button', { name: 'Spara' }).click();
    await expect(naming).toBeHidden();
  }
}

test('minikartan: dra för att se mer, dubbelklicka grannrummet för att gå dit åt samma håll', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });

  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  // Two rooms side by side: a closed room, then a second one drawn onto its east wall.
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - 300, y: c.y - 150 }, { x: c.x, y: c.y - 150 }, { x: c.x, y: c.y + 150 }, { x: c.x - 300, y: c.y + 150 }, { x: c.x - 300, y: c.y - 150 }],
      thicknessMM: 120,
    });
  }, c);
  await nameNewRooms(page, ['Kök']);
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x, y: c.y - 150 }, { x: c.x + 300, y: c.y - 150 }, { x: c.x + 300, y: c.y + 150 }, { x: c.x, y: c.y + 150 }],
      thicknessMM: 120,
    });
  }, c);
  await expect.poll(() => page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'room').length)).toBe(2);
  // The split names whichever room is new; name any that ask.
  const naming = page.getByRole('dialog');
  if (await naming.waitFor({ state: 'visible', timeout: 4000 }).then(() => true, () => false)) {
    await naming.getByPlaceholder(/Vardagsrum/).fill('Sovrum');
    await naming.getByRole('button', { name: 'Spara' }).click();
    await expect(naming).toBeHidden();
  }
  const rooms = await page.evaluate(() =>
    window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'room').map((s) => ({ id: s.id, name: (s as { name?: string }).name ?? null, pts: (s.coordinates as { points: { x: number }[] }).points }))
  );
  const left = rooms.find((r) => Math.max(...r.pts.map((p) => p.x)) <= c.x + 1)!;
  const right = rooms.find((r) => r.id !== left.id)!;

  // Open the left room's south wall in the wall view.
  await page.evaluate(() => { (window as unknown as { __keepDbg: unknown }).__keepDbg = window.__rfEditorDebug; });
  const onWall = await page.evaluate((c) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + (c.x - 150) * v.zoom + v.panX, y: r.top + (c.y + 150) * v.zoom + v.panY };
  }, c);
  await page.mouse.dblclick(onWall.x, onWall.y);
  await page.getByTestId('wall-details-show-elevation').click();
  const map = page.getByTestId('elevation-mini-plan');
  await expect(map).toBeVisible();
  const title = page.locator('h2').filter({ hasText: /Kök|Sovrum/ }).first();
  await expect(title).toHaveText(left.name ?? '');
  const wallLabel = () => page.locator('[data-wall-direction]').getAttribute('data-wall-direction');
  const facing = await wallLabel();
  expect(facing).toBe(SOUTH);
  const counter = page.getByText(/Vägg \d+ av \d+/).first();
  const before = await counter.innerText();

  // Drag the map: the view moves, the wall does not change.
  const svg = page.getByTestId('mini-plan-svg');
  const viewBox = () => svg.getAttribute('viewBox');
  const vb0 = await viewBox();
  const sb = (await svg.boundingBox())!;
  await page.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2);
  await page.mouse.down();
  await page.mouse.move(sb.x + sb.width / 2 - 30, sb.y + sb.height / 2, { steps: 6 });
  await page.mouse.up();
  await expect.poll(viewBox).not.toBe(vb0);
  await expect(counter).toHaveText(before);
  await expect(page.getByTestId('mini-plan-hint')).toHaveText(/tillbaka/);

  // Double-click the neighbour: walk in, still facing south.
  const neighbour = page.getByTestId(`mini-plan-room-${right.id}`);
  await neighbour.hover();
  await expect(page.getByTestId('mini-plan-hint')).toContainText(right.name ?? '');
  await neighbour.dblclick();
  await expect(title).toHaveText(right.name ?? '');
  await expect.poll(wallLabel).toBe(SOUTH);
  // Väggdetaljer for the room you left closes behind you.
  await expect(page.getByTestId('wall-details-panel')).toBeHidden();
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
});
