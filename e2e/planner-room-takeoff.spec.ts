/**
 * Mängder i rummets panel (takeoff-from-the-drawing step 2): a walled room
 * shows net wall and skirting in one row, opens to the full list, recounts
 * when a wall moves, and copies the list as plain lines. No skirting runs
 * behind the base cabinets (user test F18).
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test('mängder: rummets väggyta och list visas, räknas om och kopieras', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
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
  await naming.getByPlaceholder(/Vardagsrum/).fill('Sovrum');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();

  // Two base cabinets against the top wall.
  for (const dx of [-150, -90]) {
    await page.evaluate(
      ({ wx, wy }) => {
        const v = window.__rfEditorDebug!.getView();
        const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
        const rect = container.getBoundingClientRect();
        const dt = new DataTransfer();
        dt.setData('application/x-renofine-object', 'base_cabinet');
        const at = { clientX: rect.left + wx * v.zoom + v.panX, clientY: rect.top + wy * v.zoom + v.panY };
        for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
      },
      { wx: c.x + dx, wy: c.y - 160 },
    );
  }
  await page.keyboard.press('Escape');

  const spot = await page.evaluate(({ wx, wy }) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + wx * v.zoom + v.panX, y: r.top + wy * v.zoom + v.panY };
  }, { wx: c.x - 100, wy: c.y + 100 });
  await page.mouse.dblclick(spot.x, spot.y);
  await expect(page.getByTestId('room-floor-panel')).toBeVisible();

  const value = page.getByTestId('row-room-takeoff-value');
  await expect(value).toContainText(/m² vägg · [\d,]+ m list/);
  const before = await value.textContent();

  await page.getByTestId('row-room-takeoff-toggle').click();
  const lines = page.getByTestId('room-takeoff-lines');
  await expect(lines).toContainText('Vägg netto');
  await expect(lines).toContainText('Golvlist');
  await expect(lines).toContainText('Taklist');
  await expect(lines).toContainText(/ingen bakom skåp och vitvaror\s*1,2 m/);

  await page.getByTestId('room-takeoff-copy').click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toMatch(/^Sovrum\nGolv\t[\d,]+ m²/);

  // Taller walls → more wall area, same skirting.
  await page.evaluate(() => {
    const dbg = window.__rfEditorDebug!;
    for (const w of dbg.getShapes().filter((s) => s.type === 'wall')) dbg.execute('shape.update', { id: w.id, updates: { heightMM: 3000 } });
  });
  await expect.poll(() => value.textContent()).not.toBe(before);
});
