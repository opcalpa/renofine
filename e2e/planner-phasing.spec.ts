/**
 * Fasning (phasing-existing-demolish-new): one drawing shows what stays, what
 * is torn out and what is built. The switch lives under Visning; a wall's
 * "Fas" row sets Rivs or Nytt (and switches fasning on if it was off); what is
 * drawn while it is on is new; the whole thing undoes in one step.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner, openLegend } from './lib/demoPlanner';

const SHOTS = process.env.PHASE_SHOTS; // folder for the before/after pictures

const center = (page: Page) =>
  page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
const toPage = (page: Page, wx: number, wy: number) =>
  page.evaluate(({ wx, wy }) => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + wx * v.zoom + v.panX, y: r.top + wy * v.zoom + v.panY };
  }, { wx, wy });
const phases = (page: Page, ids: string[]) =>
  page.evaluate(
    (ids) => ids.map((id) => (window.__rfEditorDebug!.getShapes().find((s) => s.id === id) as { metadata?: { phase?: string } }).metadata?.phase ?? 'existing'),
    ids,
  );
const wallIds = (page: Page) => page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall').map((s) => s.id));
const canvasShot = async (page: Page, name: string) => {
  if (SHOTS) await page.getByTestId('editor-v2-canvas').screenshot({ path: `${SHOTS}/${name}` });
};

test('fasning: Rivs i väggens detaljer slår på fasning, ritat sedan blir nytt, ett ångra-steg', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await center(page);

  // Three walls of a kitchen corner, open (no room dialog), with a door in the middle one.
  await page.evaluate((c) => {
    // The first piece thicker: two walls in a row alike would be drawn as one (Väggmodellen, 27 okt).
    window.__rfEditorDebug!.execute('wall.draw', { points: [{ x: c.x - 300, y: c.y - 150 }, { x: c.x, y: c.y - 150 }], thicknessMM: 120 });
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x, y: c.y - 150 }, { x: c.x + 300, y: c.y - 150 }, { x: c.x + 300, y: c.y + 150 }],
    });
  }, c);
  const walls = await wallIds(page);
  expect(walls).toHaveLength(3);
  expect(await phases(page, walls)).toEqual(['existing', 'existing', 'existing']);
  await page.evaluate((id) => window.__rfEditorDebug!.execute('opening.add', { wallId: id, t: 0.5, kind: 'door' }), walls[1]);
  await canvasShot(page, 'B-1-tre-faser-fore.png');

  // The first-timer's path: double-click the wall that goes, Fas → Rivs.
  const mid = await toPage(page, c.x - 150, c.y - 150);
  await page.mouse.dblclick(mid.x, mid.y);
  const panel = page.getByTestId('wall-details-panel');
  await expect(panel).toBeVisible();
  // Without fasning nothing has a phase yet: the row says "befintligt", greyed, and no chip is lit.
  await expect(page.getByTestId('row-phase-value')).toHaveText('befintligt');
  await page.getByTestId('row-phase-toggle').click();
  await expect(page.getByTestId('phase-demolish-note')).toHaveText('räknas som rivning');
  await expect(page.getByTestId('phase-existing')).toHaveAttribute('aria-checked', 'false');
  await page.getByTestId('phase-demolish').click();
  await expect.poll(() => phases(page, walls)).toEqual(['demolish', 'existing', 'existing']);
  await expect(page.getByTestId('row-phase-value')).toHaveText('Rivs');
  // Choosing Rivs on a plan without fasning switched it on.
  await expect(page.getByText('Ritningen visar nu vad som rivs och vad som är nytt')).toBeVisible();
  if (SHOTS) await panel.screenshot({ path: `${SHOTS}/B-2-fasrad-efter.png` });
  await page.getByTestId('wall-details-close').click();

  // The dashed outline is drawn for the torn-out wall, and only for it.
  await expect
    .poll(() =>
      page.evaluate(() => {
        const stage = (window as unknown as { Konva: { stages: Array<{ find: (s: string) => unknown[] }> } }).Konva.stages[0];
        return stage.find('.wall-demolish').length;
      }),
    )
    .toBe(1);

  // While fasning is on, a wall drawn now is new.
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', { points: [{ x: c.x + 300, y: c.y + 150 }, { x: c.x - 100, y: c.y + 150 }] });
  }, c);
  const after = await wallIds(page);
  const drawn = after.filter((id) => !walls.includes(id));
  expect(await phases(page, drawn)).toEqual(['new']);
  // The customer reads the legend, not Visning: dashed and black are explained there.
  await openLegend(page);
  await expect(page.getByTestId('phase-legend')).toContainText('streckat: tas bort');
  await canvasShot(page, 'B-1-tre-faser-efter.png');

  // The two sheets of an ombyggnad (Carl 30 okt, nivå 1 punkt 3): Färdigt leaves out what is torn out,
  // Det som rivs leaves out what is new. The data stays; only the drawing changes.
  const shown = () =>
    page.evaluate(() => {
      const ids = new Set(window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall').map((s) => s.id));
      const stage = (window as unknown as { Konva: { stages: Array<{ find: (f: (n: { id: () => string }) => boolean) => unknown[] }> } }).Konva.stages[0];
      return stage.find((n) => ids.has(n.id())).length;
    });
  const all = await shown();
  await page.getByTestId('sheet-picker').click();
  await page.getByTestId('view-phase-stage-after').click();
  await expect(page.getByTestId('view-phase-stage-hint')).toContainText('Det som rivs syns inte');
  await expect.poll(() => page.evaluate(() => (window as unknown as { Konva: { stages: Array<{ find: (s: string) => unknown[] }> } }).Konva.stages[0].find('.wall-demolish').length)).toBe(0);
  await canvasShot(page, 'B-3-fardigt.png');
  await page.getByTestId('view-phase-stage-before').click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { Konva: { stages: Array<{ find: (s: string) => unknown[] }> } }).Konva.stages[0].find('.wall-demolish').length)).toBe(1);
  await canvasShot(page, 'B-4-det-som-rivs.png');
  await page.getByTestId('view-phase-stage-all').click();
  await expect.poll(shown).toBe(all);
  expect(await phases(page, [walls[0], ...drawn])).toEqual(['demolish', 'new']);

  // Visning shows the switch on; off draws everything as before, the data stays.
  const sw = page.getByTestId('view-phasing');
  await expect(sw).toHaveAttribute('data-state', 'checked');
  await sw.click();
  await expect(sw).toHaveAttribute('data-state', 'unchecked');
  await page.keyboard.press('Escape');
  await expect
    .poll(() =>
      page.evaluate(() => (window as unknown as { Konva: { stages: Array<{ find: (s: string) => unknown[] }> } }).Konva.stages[0].find('.wall-demolish').length),
    )
    .toBe(0);
  expect(await phases(page, [walls[0], ...drawn])).toEqual(['demolish', 'new']);
  // Off, a new wall is drawn as existing (no field at all).
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', { points: [{ x: c.x - 300, y: c.y + 300 }, { x: c.x - 100, y: c.y + 300 }] });
  }, c);
  const off = (await wallIds(page)).filter((id) => !after.includes(id));
  expect(await phases(page, off)).toEqual(['existing']);
});

test('fasning i flerpanelen: en vägg och dess dörr får Nytt på en gång, ett ångra-steg', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await center(page);
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', { points: [{ x: c.x - 300, y: c.y }, { x: c.x + 300, y: c.y }] });
  }, c);
  const [wall] = await wallIds(page);
  const door = await page.evaluate((id) => (window.__rfEditorDebug!.execute('opening.add', { wallId: id, t: 0.5, kind: 'door' }) as { id: string }).id, wall);
  await page.evaluate((ids) => window.__rfEditorDebug!.select(ids), [wall, door]);
  // The selection bar offers one panel for both, though they are of two kinds.
  await page.getByTestId('open-multi-details').click();
  await expect(page.getByTestId('multi-details-title')).toHaveText('2 delar');
  await page.getByTestId('row-phase-toggle').click();
  await page.getByTestId('phase-new').click();
  await expect.poll(() => phases(page, [wall, door])).toEqual(['new', 'new']);
  await expect(page.getByTestId('row-phase-value')).toHaveText('Nytt');
  await page.getByTestId('multi-details-panel').locator('header h3').click();
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => phases(page, [wall, door])).toEqual(['existing', 'existing']);
});

test('fasning utan panel: Rivs i väggens högerklick och i dess verktygsrad, befintligt ritas grått', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await center(page);
  await page.evaluate((c) => {
    // The first piece thicker: two walls in a row alike would be drawn as one (Väggmodellen, 27 okt).
    window.__rfEditorDebug!.execute('wall.draw', { points: [{ x: c.x - 300, y: c.y - 150 }, { x: c.x, y: c.y - 150 }], thicknessMM: 120 });
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x, y: c.y - 150 }, { x: c.x + 300, y: c.y - 150 }, { x: c.x + 300, y: c.y + 150 }],
    });
  }, c);
  const walls = await wallIds(page);
  const fillOf = (id: string) =>
    page.evaluate((id) => {
      type N = { attrs: { name?: string; fill?: string }; getClassName: () => string };
      const stage = (window as unknown as { Konva: { stages: { find: (f: (n: N) => boolean) => N[] }[] } }).Konva.stages[0];
      return stage.find((n) => n.attrs.name === id && n.getClassName() === 'Line')[0]?.attrs.fill ?? null;
    }, id);
  expect(await fillOf(walls[2])).toBe('#4b5563');
  await canvasShot(page, 'C-5-fasning-fore.png');

  // Right-click the first wall: Rivs is a row in the menu, and picking it switches fasning on.
  const first = await toPage(page, c.x - 150, c.y - 150);
  await page.mouse.click(first.x, first.y, { button: 'right' });
  // A wall's Fas is under Mer › in the menu, and in its row (fakta i raden, verb i menyn, 10 dec).
  await page.getByTestId('context-fold-more').click();
  await page.getByTestId('context-sub-phase').click();
  await expect(page.getByTestId('context-phase-demolish')).toContainText('Rivs');
  await page.getByTestId('context-phase-demolish').click();
  await expect.poll(() => phases(page, walls)).toEqual(['demolish', 'existing', 'existing']);
  // What stays is drawn grey now, so black and dashed read at once.
  await expect.poll(() => fillOf(walls[2])).toBe('#b8bdc5');

  // The second wall's bar: Nytt, then Rivs, and Rivs again lets it stay.
  await page.keyboard.press('Escape');
  const second = await toPage(page, c.x + 150, c.y - 150);
  await page.mouse.click(second.x, second.y);
  await page.getByTestId('toolbar-phase-new').click();
  await expect.poll(() => phases(page, walls)).toEqual(['demolish', 'new', 'existing']);
  await expect(page.getByTestId('toolbar-phase-new')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('toolbar-phase-demolish').click();
  await expect.poll(() => phases(page, walls)).toEqual(['demolish', 'demolish', 'existing']);
  await page.getByTestId('toolbar-phase-demolish').click();
  await expect.poll(() => phases(page, walls)).toEqual(['demolish', 'existing', 'existing']);
  // The note about Visa överst lies over the row's place for a moment: wait it out, as a person would.
  await page.mouse.move(5, 5);
  await expect(page.locator('[data-sonner-toast]')).toHaveCount(0, { timeout: 10000 });
  await page.getByTestId('toolbar-phase-new').click();
  await page.keyboard.press('Escape');
  await canvasShot(page, 'C-5-fasning-efter.png');
});

test('fasning på en del av en lång vägg: högerklick river bara kökets bit, väggen delas, ett ångra-steg', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await center(page);
  // 6 × 3 m: Badrum to the left, Kök to the right, one top wall along both.
  await page.evaluate((c) => {
    const ex = window.__rfEditorDebug!.execute;
    ex('wall.draw', {
      points: [{ x: c.x - 300, y: c.y - 150 }, { x: c.x + 300, y: c.y - 150 }, { x: c.x + 300, y: c.y + 150 }, { x: c.x - 300, y: c.y + 150 }, { x: c.x - 300, y: c.y - 150 }],
    });
    ex('wall.draw', { points: [{ x: c.x - 50, y: c.y - 150 }, { x: c.x - 50, y: c.y + 150 }] });
  }, c);
  await expect
    .poll(() => page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'room').length))
    .toBe(2);
  await page.evaluate(() => {
    const rooms = window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'room');
    const midX = (r: (typeof rooms)[number]) => {
      const pts = (r.coordinates as { points: { x: number }[] }).points;
      return pts.reduce((a, p) => a + p.x, 0) / pts.length;
    };
    const [left, right] = [...rooms].sort((a, b) => midX(a) - midX(b));
    window.__rfEditorDebug!.execute('shape.update', { id: left.id, updates: { name: 'Badrum' } });
    window.__rfEditorDebug!.execute('shape.update', { id: right.id, updates: { name: 'Kök' } });
  });
  expect(await wallIds(page)).toHaveLength(5);
  await page.keyboard.press('Escape');
  await canvasShot(page, 'B-1-del-av-vagg-fore.png');

  const tops = () =>
    page.evaluate((y) => {
      const walls = window.__rfEditorDebug!.getShapes().filter((s) => {
        const co = s.coordinates as { y1?: number; y2?: number };
        return s.type === 'wall' && Math.abs((co.y1 ?? 0) - y) < 0.5 && Math.abs((co.y2 ?? 0) - y) < 0.5;
      });
      return walls
        .map((w) => ({ x1: Math.min((w.coordinates as { x1: number }).x1, (w.coordinates as { x2: number }).x2), phase: (w.metadata as { phase?: string }).phase ?? 'existing' }))
        .sort((a, b) => a.x1 - b.x1)
        .map((w) => w.phase);
    }, c.y - 150);

  // Right-click the top wall from inside the kitchen: the menu offers the kitchen's piece by name.
  const kitchenTop = await toPage(page, c.x + 150, c.y - 148);
  await page.mouse.click(kitchenTop.x, kitchenTop.y, { button: 'right' });
  // A wall's Fas is under Mer › in the menu, and in its row (fakta i raden, verb i menyn, 10 dec).
  await page.getByTestId('context-fold-more').click();
  await page.getByTestId('context-sub-phase').click();
  const row = page.getByTestId('context-phase-demolish-part');
  await expect(row).toHaveText('Rivs: bara biten mot Kök (väggen delas)');
  await expect(page.getByTestId('context-phase-demolish')).toHaveText('Rivs: hela väggen, ritas streckad');
  if (SHOTS) await page.getByTestId('editor-context-menu').screenshot({ path: `${SHOTS}/B-1-del-av-vagg-meny-efter.png` });
  await row.click();

  // Two walls along the top now: the bathroom's stays, the kitchen's goes.
  await expect.poll(tops).toEqual(['existing', 'demolish']);
  expect(await wallIds(page)).toHaveLength(6);
  expect(await page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'room').map((r) => r.name).sort())).toEqual(['Badrum', 'Kök']);
  await page.keyboard.press('Escape');
  await canvasShot(page, 'B-1-del-av-vagg-efter.png');

  // One undo takes back both the cut and the phase.
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(tops).toEqual(['existing']);
  expect(await wallIds(page)).toHaveLength(5);

  // The wall's bar asks which piece: Nytt → only the bathroom's.
  const bathTop = await toPage(page, c.x - 200, c.y - 150);
  await page.mouse.click(bathTop.x, bathTop.y);
  await page.getByTestId('toolbar-phase-new').click();
  const parts = page.getByTestId('toolbar-phase-new-parts');
  await expect(parts).toContainText('Bara biten mot Badrum (väggen delas)');
  await parts.getByText('Bara biten mot Badrum (väggen delas)').click();
  await expect.poll(tops).toEqual(['new', 'existing']);
});
