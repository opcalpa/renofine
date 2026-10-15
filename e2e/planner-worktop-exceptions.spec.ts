/**
 * Bänkskivan förblir härledd, men får sina undantag
 * (worktop-exceptions-not-free-object): from a cabinet's details the worktop
 * over its row opens and says why it does not move by itself; "Ta bort
 * bänkskivan här" leaves the cabinets without one (one Ångra brings it back),
 * and one cabinet can say "Ingen bänkskiva här" and get it back.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const SHOTS = process.env.RF_SHOTS;

test('bänkskivan: följer skåpen, tas bort här, ångras, och läggs tillbaka per skåp', async ({ page }) => {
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
  const cabinets = await page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.metadata?.unifiedObjectId === 'base_cabinet').map((s) => s.id));
  expect(cabinets).toHaveLength(2);
  const none = () =>
    page.evaluate((ids) => ids.map((id) => !!(window.__rfEditorDebug!.getShapes().find((s) => s.id === id)?.metadata?.worktop as { none?: boolean } | undefined)?.none), cabinets);

  // From the cabinet's details to the worktop over its row.
  await page.evaluate((id) => window.__rfEditorDebug!.getUi().setObjectDetailsId(id), cabinets[0]);
  await expect(page.getByTestId('row-object-worktop-value')).toContainText('över skåpraden');
  await page.getByTestId('row-object-worktop-toggle').click();
  await page.getByTestId('object-worktop-open').click();
  const panel = page.getByTestId('worktop-details-panel');
  await expect(panel).toBeVisible();
  await expect(page.getByTestId('worktop-follows')).toHaveText('Följer skåpen under den: flytta skåpen så följer skivan.');

  // What the end numbers mean, said as a sum; past 600 a warning.
  await page.getByTestId('row-worktop-size-toggle').click();
  await page.getByTestId('worktop-overhang-left').fill('2000');
  await page.getByTestId('worktop-overhang-left').press('Enter');
  await expect
    .poll(async () => ((await page.getByTestId('worktop-length-sum').textContent()) ?? '').replace(/\s/g, ' '))
    .toBe('Längd 3 200 = skåpraden 1 200 + utstick 2 000 + 0');
  await expect(page.getByTestId('worktop-overhang-warning')).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/worktop-panel.png` });

  await page.getByTestId('worktop-remove-here').click();
  await expect(panel).toBeHidden();
  await expect.poll(none).toEqual([true, true]);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(none).toEqual([false, false]);

  // One cabinet says no worktop here, and gets it back.
  await page.evaluate((id) => window.__rfEditorDebug!.getUi().setObjectDetailsId(id), cabinets[1]);
  await page.getByTestId('row-object-worktop-toggle').click();
  await page.getByTestId('object-worktop-none').click();
  await expect.poll(none).toEqual([false, true]);
  await expect(page.getByTestId('row-object-worktop-value')).toHaveText('ingen');
  await page.getByTestId('object-worktop-put-back').click();
  await expect.poll(none).toEqual([false, false]);
});
