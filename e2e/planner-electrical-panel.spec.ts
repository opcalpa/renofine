/**
 * Elcentral med grupper (BACKLOG electrical-panel-circuits-2026-12-07): "elcentral" i sökningen ställer ut den,
 * Grupper i dess detaljer får två grupper, "Koppla saker" och ett klick på ett uttag lägger det på gruppen (samma
 * grepp som Koppla lampor), uttagets egen rad Grupp säger vilken, och Mängder räknar per grupp.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.describe.configure({ timeout: 120_000 });

type S = { id: string; type: string; metadata?: Record<string, unknown> };
const shapes = (page: Page) => page.evaluate(() => window.__rfEditorDebug!.getShapes() as unknown as S[]);
const byDef = async (page: Page, defId: string) => (await shapes(page)).filter((s) => s.metadata?.unifiedObjectId === defId);

async function drawRoom(page: Page) {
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
  await naming.getByPlaceholder(/Vardagsrum/).fill('Hall');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();
  return c;
}

const toScreen = (page: Page, wx: number, wy: number) =>
  page.evaluate(({ wx, wy }) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + wx * v.zoom + v.panX, y: r.top + wy * v.zoom + v.panY };
  }, { wx, wy });

test('Elcentral: två grupper, ett uttag kopplat med klick, uttaget säger sin grupp, Mängder per grupp', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await drawRoom(page);
  await page.keyboard.press('Escape');

  // Two sockets in the room, placed by the command (their place is not what is tested).
  const outlets = [{ x: c.x - 100, y: c.y }, { x: c.x + 100, y: c.y }];
  for (const at of outlets) {
    await page.evaluate((at) => window.__rfEditorDebug!.execute('object.place', { definitionId: 'double_outlet', center: at }), at);
  }
  await page.keyboard.press('Escape');

  // The panel from the search, by its own word.
  await page.getByTestId('tool-search').click();
  await page.getByTestId('search-all-input').fill('elcentral');
  await page.getByTestId('search-all').getByTitle('Elcentral', { exact: true }).click();
  const panelAt = await toScreen(page, c.x, c.y - 120);
  await page.mouse.move(panelAt.x, panelAt.y, { steps: 5 });
  await page.mouse.click(panelAt.x, panelAt.y);
  await expect.poll(async () => (await byDef(page, 'electrical_panel')).length).toBe(1);
  const [panel] = await byDef(page, 'electrical_panel');
  await page.keyboard.press('Escape');

  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), panel.id);
  await page.mouse.dblclick(panelAt.x, panelAt.y);
  await expect(page.getByTestId('row-object-circuits-value')).toHaveText('inga grupper');
  await page.getByTestId('row-object-circuits-toggle').click();
  await page.getByTestId('circuits-add').click();
  await page.getByTestId('circuits-add').click();
  await page.getByTestId('circuit-2-label').fill('Kök, uttag');
  await page.getByTestId('circuit-2-amps').selectOption('16');
  await expect(page.getByTestId('row-object-circuits-value')).toHaveText('2 grupper · 2 saker utan grupp');

  // "Koppla saker" on group 2, then a click on the first socket.
  await page.getByTestId('circuit-2-link').click();
  const o = await toScreen(page, outlets[0].x, outlets[0].y);
  await page.mouse.click(o.x, o.y);
  await expect(page.getByTestId('circuit-2-count')).toHaveText('1 sak');
  await page.getByTestId('circuit-2-link').click();
  await expect(page.getByTestId('row-object-circuits-value')).toHaveText('2 grupper · 1 sak utan grupp');

  // The socket's own row says its group.
  const fed = await page.evaluate(() => {
    const all = window.__rfEditorDebug!.getShapes() as unknown as S[];
    const p = all.find((s) => s.metadata?.unifiedObjectId === 'electrical_panel');
    const circuits = (p?.metadata?.circuits ?? []) as Array<{ nr: string; feeds: string[] }>;
    return circuits.find((x) => x.nr === '2')?.feeds ?? [];
  });
  expect(fed).toHaveLength(1);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), fed[0]);
  await page.mouse.dblclick(o.x, o.y);
  await expect(page.getByTestId('row-object-circuit-value')).toHaveText('2 · Kök, uttag · 16 A');

  // Mängder: one row per group.
  await page.keyboard.press('Escape');
  await page.getByTestId('tool-search').click();
  await page.getByTestId('search-all-input').fill('mängder');
  await page.getByTestId('feature-takeoff').click();
  await expect(page.getByTestId('plan-takeoff-circuit-2')).toContainText('Grupp 2 · Kök, uttag · 16 A');
  await expect(page.getByTestId('plan-takeoff-circuit-loose')).toBeVisible();
});
