/**
 * The room panel's groups fold (Carl 17 dec: "ska man kunna minimera sektionerna Golvet Taket Rummet ... med visande
 * Färgangivelse, men för att se mer så klickar man upp"). Closed, each says what is in it in a few words and a swatch;
 * a click opens it, and it stays open in the next room. The other specs start with them open (playwright.config.ts).
 */
import { test, expect, type Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ storageState: { cookies: [], origins: [] } });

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
  await expect(naming).toBeVisible();
  await naming.getByPlaceholder(/Vardagsrum/).fill('Sovrum');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();
  return page.evaluate((c) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + (c.x - 120) * v.zoom + v.panX, y: r.top + (c.y + 100) * v.zoom + v.panY };
  }, c);
}

test('Golvet, Taket och Rummet står stängda med en sammanfattning, öppnas med ett klick och minns det', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const at = await drawRoom(page);
  await page.mouse.dblclick(at.x, at.y);
  const panel = page.getByTestId('room-floor-panel');
  await expect(panel).toBeVisible();

  // Closed: one line each, what is in it.
  for (const key of ['floor', 'ceiling', 'room']) await expect(page.getByTestId(`group-${key}-toggle`)).toHaveAttribute('aria-expanded', 'false');
  // A new room starts on parquet: it says so, closed.
  await expect(page.getByTestId('group-floor-summary')).toContainText('Parkett');
  await expect(page.getByTestId('group-ceiling-summary')).toContainText(/h \d/);
  await expect(page.getByTestId('row-floor-material-toggle')).toHaveCount(0);

  // A click opens Golvet; its rows are there, Åtgärd among them.
  await page.getByTestId('group-floor-toggle').click();
  await page.getByTestId('row-floor-material-toggle').click();
  await page.getByTestId('room-floor-material-klinker').click();
  await expect(page.getByTestId('row-floor-state-toggle')).toContainText('Åtgärd');

  // Closed again, it says the floor it has.
  await page.getByTestId('group-floor-toggle').click();
  await expect(page.getByTestId('group-floor-summary')).toContainText('Klinker');
  await expect(page.getByTestId('row-floor-material-toggle')).toHaveCount(0);

  // Open stays open: closed and opened again, the panel shows Golvet open.
  await page.getByTestId('group-floor-toggle').click();
  await page.getByTestId('room-floor-close').click();
  await expect(panel).toBeHidden();
  await page.mouse.dblclick(at.x, at.y);
  await expect(panel).toBeVisible();
  await expect(page.getByTestId('group-floor-toggle')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByTestId('group-ceiling-toggle')).toHaveAttribute('aria-expanded', 'false');
});

test('Från fotona står stängd med hur många saker som väntar, och siffran räknas ner', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const at = await drawRoom(page);
  // What the photos saw in the room: two pieces of furniture to set out, two fixtures to draw in.
  await page.evaluate(() => {
    const room = window.__rfEditorDebug!.getShapes().find((s) => s.type === 'room')!;
    window.__rfEditorDebug!.execute('shape.update', {
      id: room.id,
      updates: {
        metadata: {
          ...(room.metadata ?? {}),
          photoThings: [{ libraryId: 'furniture_desk', count: 1 }, { libraryId: 'furniture_chair', count: 1 }],
          photoFixtures: [{ libraryId: 'pendant_lamp', count: 1 }, { libraryId: 'wall_lamp', count: 1 }],
        },
      },
    });
  });
  await page.mouse.dblclick(at.x, at.y);
  await expect(page.getByTestId('room-floor-panel')).toBeVisible();

  await expect(page.getByTestId('group-photos-toggle')).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByTestId('group-photos-count')).toHaveText('4');
  await expect(page.getByTestId('group-photos-summary')).toHaveText('2 att ställa ut · 2 att rita in');

  await page.getByTestId('group-photos-toggle').click();
  await expect(page.getByTestId('room-photos-thing')).toHaveCount(2);
  await page.getByTestId('room-photos-strike').first().click();
  await expect(page.getByTestId('group-photos-count')).toHaveText('3');
});
