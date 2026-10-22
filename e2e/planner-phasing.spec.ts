/**
 * Fasning (phasing-existing-demolish-new): one drawing shows what stays, what
 * is torn out and what is built. The switch lives under Visning; a wall's
 * "Fas" row sets Rivs or Nytt (and switches fasning on if it was off); what is
 * drawn while it is on is new; the whole thing undoes in one step.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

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
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - 300, y: c.y - 150 }, { x: c.x, y: c.y - 150 }, { x: c.x + 300, y: c.y - 150 }, { x: c.x + 300, y: c.y + 150 }],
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
  // Without fasning nothing has a phase yet: the row says so instead of "Befintligt".
  await expect(page.getByTestId('row-phase-value')).toHaveText('inte valt');
  await page.getByTestId('row-phase-toggle').click();
  await expect(page.getByTestId('phase-hints')).toContainText('Rivs: ritas streckad');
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
  await expect(page.getByTestId('phase-legend')).toContainText('streckat: tas bort');
  await canvasShot(page, 'B-1-tre-faser-efter.png');

  // Visning shows the switch on; off draws everything as before, the data stays.
  await page.getByTestId('view-settings-trigger').click();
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
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - 300, y: c.y - 150 }, { x: c.x, y: c.y - 150 }, { x: c.x + 300, y: c.y - 150 }, { x: c.x + 300, y: c.y + 150 }],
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
  await page.getByTestId('toolbar-phase-new').click();
  await page.keyboard.press('Escape');
  await canvasShot(page, 'C-5-fasning-efter.png');
});
