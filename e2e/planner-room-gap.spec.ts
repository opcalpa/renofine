/**
 * Fria rum (room-boundaries-and-free-rooms step 3): a room whose walls do not
 * meet says why it does not follow them, shows the gap when selected, and
 * "Stäng glappet" closes a slip so the room is bound to its walls.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const SHOTS = process.env.RF_SHOTS;

test('glapp: rummet säger att det inte följer väggarna, och Stäng glappet binder det', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  // Three sides and a fourth that stops 100 mm short of the first corner, then a room drawn in it.
  const id = await page.evaluate((c) => {
    const dbg = window.__rfEditorDebug!;
    const mm = (v: number) => v * dbg.getScale().pixelsPerMm;
    dbg.execute('wall.draw', {
      points: [{ x: c.x - 250, y: c.y - 200 }, { x: c.x + 250, y: c.y - 200 }, { x: c.x + 250, y: c.y + 200 }, { x: c.x - 250, y: c.y + 200 }, { x: c.x - 250, y: c.y - 200 + mm(100) }],
      thicknessMM: 100,
    });
    const room = dbg.execute('shape.add', {
      shape: {
        type: 'room',
        name: 'Rum 7',
        roomId: 'row-7',
        coordinates: { points: [{ x: c.x - 245, y: c.y - 195 }, { x: c.x + 245, y: c.y - 195 }, { x: c.x + 245, y: c.y + 195 }, { x: c.x - 245, y: c.y + 195 }] },
      },
    }) as { id: string };
    return room.id;
  }, c);
  await expect(page.getByRole('dialog')).toHaveCount(0);

  const konvaText = () =>
    page.evaluate(() => (window as unknown as { Konva: { stages: { find: (s: string) => { attrs: { text?: string } }[] }[] } }).Konva.stages.flatMap((st) => st.find('Text').map((n) => n.attrs.text ?? '')));
  await expect.poll(konvaText).toContain('följer inte väggarna');

  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), id);
  const close = page.getByTestId('room-gap-close');
  await expect(close).toHaveText(/Stäng glappet \(100 mm\)/);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/room-gap.png` });
  await close.click();
  await expect(page.getByText('Rummet följer nu väggarna')).toBeVisible();
  const bound = () => page.evaluate((id) => window.__rfEditorDebug!.getShapes().find((s) => s.id === id)?.metadata?.boundToWalls ?? false, id);
  await expect.poll(bound).toBe(true);
  await expect.poll(konvaText).not.toContain('följer inte väggarna');
});
