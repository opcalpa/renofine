/**
 * Takobjekt (ceiling-objects-hang-from-ceiling): a spot track and a downlight
 * in a room with a 2 700 ceiling hang from the ceiling line in the wall view —
 * nothing above it — with "Tak 2 700" written on the line, and they follow
 * when the ceiling is raised.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

const SHOTS = process.env.RF_SHOTS;

type N = { attrs: { name?: string; text?: string }; getClientRect: (o?: { relativeTo?: unknown }) => { x: number; y: number; width: number; height: number }; getStage: () => unknown };

test('spotskenan och downlighten hänger från taklinjen och följer en högre takhöjd', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  const wallId = await page.evaluate((c) => {
    const dbg = window.__rfEditorDebug!;
    dbg.execute('wall.draw', {
      points: [{ x: c.x - 250, y: c.y - 200 }, { x: c.x + 250, y: c.y - 200 }, { x: c.x + 250, y: c.y + 200 }, { x: c.x - 250, y: c.y + 200 }, { x: c.x - 250, y: c.y - 200 }],
      thicknessMM: 120,
      heightMM: 2700,
    });
    // Close to the north wall: the wall view draws only what is within 150 mm of it (c94d5cd3).
    dbg.execute('object.place', { definitionId: 'spot_track', center: { x: c.x, y: c.y - 188 } });
    dbg.execute('object.place', { definitionId: 'downlight', center: { x: c.x + 120, y: c.y - 188 } });
    return dbg.getShapes().find((s) => s.type === 'wall' && Math.abs((s.coordinates as { y1: number }).y1 - (c.y - 200)) < 0.5)!.id;
  }, c);
  const naming = page.getByRole('dialog');
  if (await naming.isVisible()) await naming.getByRole('button', { name: /Hoppa över|Behåll/ }).click();

  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), wallId);
  await page.evaluate(() => { (window as unknown as { __keepDbg: unknown }).__keepDbg = window.__rfEditorDebug; });
  await page.getByTestId('show-wall-view').click();
  await expect(page.locator('[data-elevation-objects]')).toBeVisible();

  /** In the wall view's stage: the wall face's top, and the free objects' boxes. */
  const measure = () =>
    page.evaluate(() => {
      const stages = (window as unknown as { Konva: { stages: { find: (f: (n: N) => boolean) => N[] }[] } }).Konva.stages;
      for (const st of stages) {
        const face = st.find((n) => n.attrs.name === 'elevation-wall-face')[0];
        if (!face) continue;
        const top = face.getClientRect().y;
        const objects = st.find((n) => (n.attrs.name ?? '').startsWith('elev-free-')).map((n) => n.getClientRect());
        const label = (st.find((n) => n.attrs.name === 'elevation-ceiling-label')[0]?.attrs.text ?? '').replace(/\s/g, ' ') || null;
        return { top, tops: objects.map((r) => r.y), label };
      }
      return null;
    });
  await expect.poll(async () => (await measure())?.tops.length ?? 0).toBe(2);
  const at2700 = (await measure())!;
  expect(at2700.label).toBe('Tak 2 700');
  // The cover stroke reaches a pixel above; the objects themselves start at the ceiling line, none above it.
  for (const y of at2700.tops) expect(Math.abs(y - at2700.top)).toBeLessThan(3);
  if (SHOTS) {
    await page.screenshot({ path: `${SHOTS}/ceiling-objects.png` });
    await page.screenshot({ path: `${SHOTS}/ceiling-objects-zoom.png`, clip: { x: 560, y: 225, width: 220, height: 60 }, scale: 'device' });
  }

  // Raise the ceiling: the walls are 3 000 high now, the objects follow.
  await page.evaluate(() => {
    const d = (window as unknown as { __keepDbg: typeof window.__rfEditorDebug }).__keepDbg!;
    d.execute('wall.setHeight', { ids: d.getShapes().filter((s) => s.type === 'wall').map((s) => s.id), heightMM: 3000 });
  });
  await expect.poll(async () => (await measure())?.label).toBe('Tak 3 000');
  const at3000 = (await measure())!;
  for (const y of at3000.tops) expect(Math.abs(y - at3000.top)).toBeLessThan(3);
});
