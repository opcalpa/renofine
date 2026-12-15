/**
 * Carl 30 nov: "2-sits soffa ... sittbänk, fotpall (med plymå), divan, TV, tv-bänk, tavla (abstrakta färger/linjer eller
 * miljö)". Found by searching, set into a room, a painting's motif picked in its panel, all of it standing in 3D.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ locale: 'sv-SE' });
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.use({ viewport: { width: 1400, height: 900 } });
test.describe.configure({ timeout: 150_000 });

const IDS = ['furniture_sofa_2', 'furniture_daybed', 'furniture_ottoman', 'furniture_bench', 'furniture_tv_bench', 'furniture_tv', 'furniture_artwork'];

test('vardagsrummets nya saker: hittas, ställs in, tavlan får motiv, allt syns i 3D', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - 300, y: c.y - 250 }, { x: c.x + 300, y: c.y - 250 }, { x: c.x + 300, y: c.y + 250 }, { x: c.x - 300, y: c.y + 250 }, { x: c.x - 300, y: c.y - 250 }],
      thicknessMM: 120,
    });
  }, c);
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Vardagsrum');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();

  // The search finds them by their words.
  await page.getByTestId('tool-objects').click();
  for (const [word, name] of [['tavla', 'Tavla'], ['fotpall', 'Fotpall'], ['divan', 'Divan'], ['2-sits', '2-sits soffa'], ['sittbänk', 'Sittbänk']]) {
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type(word);
    await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
  }
  await page.keyboard.press('Escape');

  // Along the top wall and across the room.
  const spots: Record<string, [number, number]> = {
    furniture_sofa_2: [-150, 200], furniture_daybed: [-220, -150], furniture_ottoman: [-150, 100], furniture_bench: [150, 200],
    furniture_tv_bench: [100, -225], furniture_tv: [100, -240], furniture_artwork: [-150, -240],
  };
  for (const id of IDS) {
    const [dx, dy] = spots[id];
    await page.evaluate(([c, id, dx, dy]) => {
      const v = window.__rfEditorDebug!.getView();
      const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
      const rect = container.getBoundingClientRect();
      const dt = new DataTransfer();
      dt.setData('application/x-renofine-object', id as string);
      const at = { clientX: rect.left + (c.x + (dx as number)) * v.zoom + v.panX, clientY: rect.top + (c.y + (dy as number)) * v.zoom + v.panY };
      for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
    }, [c, id, dx, dy] as const);
    await page.keyboard.press('Escape');
  }
  const art = await page.evaluate(() => (window.__rfEditorDebug!.getShapes() as unknown as { id: string; metadata?: { unifiedObjectId?: string } }[]).find((s) => s.metadata?.unifiedObjectId === 'furniture_artwork')!.id);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/living-plan.png` });

  // The painting's motif, picked in its panel.
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), art);
  await page.getByTestId('open-object-details').click();
  await page.getByTestId('row-object-motif-toggle').click();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/living-motif.png` });
  await page.getByTestId('object-motif-landscape').click();
  await expect.poll(() => page.evaluate((id) => (window.__rfEditorDebug!.getShapes() as unknown as { id: string; metadata?: { motif?: string } }[]).find((s) => s.id === id)?.metadata?.motif, art)).toBe('landscape');
  await page.keyboard.press('Escape');

  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __rf3dScene?: { counts: () => { objects: number } } }).__rf3dScene?.counts().objects ?? 0), { timeout: 60000 }).toBe(IDS.length);
  await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 30000 });
  await page.waitForTimeout(800);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/living-3d.png` });
  expect(errors).toEqual([]);
});
