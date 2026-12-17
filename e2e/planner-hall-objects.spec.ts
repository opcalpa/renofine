/**
 * Carl 17 dec: "bra hallmöbler, skohylla med hängrör för galgar ... hatthylla ovanpå, sittbänk med skohylla under ...
 * kroklister", "en spegel som man kan ändra modell på", "vi har inga nattduksbord heller". Found by their words, set into
 * a hall, the bench's Under and the hat shelf's Modell picked in the panel, all of it standing in 3D.
 */
import { test, expect } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ locale: 'sv-SE' });
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.use({ viewport: { width: 1400, height: 900 } });
test.describe.configure({ timeout: 150_000 });

const IDS = ['furniture_hat_shelf', 'furniture_bench', 'furniture_shoe_rack', 'plumbing_mirror_full', 'furniture_dresser', 'furniture_bedside_table'];

type Shape = { id: string; metadata?: { unifiedObjectId?: string; under?: string } };
const shapeOf = (id: string) => (window.__rfEditorDebug!.getShapes() as unknown as Shape[]).find((s) => s.metadata?.unifiedObjectId === id)?.id;

test('hallens saker: hittas, ställs in, bänken får skohylla under, hatthyllan blir kroklist, allt syns i 3D', async ({ page }) => {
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
  await naming.getByPlaceholder(/Vardagsrum/).fill('Hall');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();

  // The search finds them by their words.
  await page.getByTestId('tool-objects').click();
  for (const [word, name] of [['hatthylla', 'Hatthylla'], ['kroklist', 'Kroklist'], ['skoskåp', 'Skoskåp'], ['nattduksbord', 'Sängbord'], ['byrå', 'Byrå'], ['helfigur', 'Helfigursspegel']]) {
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type(word);
    await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
  }
  await page.keyboard.press('Escape');

  // Along the walls of the hall.
  const spots: Record<string, [number, number]> = {
    furniture_hat_shelf: [-150, -240], furniture_bench: [-150, -200], furniture_shoe_rack: [150, -220],
    plumbing_mirror_full: [290, 0], furniture_dresser: [100, 220], furniture_bedside_table: [-220, 220],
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
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/hall-plan.png` });

  // The bench gets a shoe shelf under its seat.
  const bench = (await page.evaluate(shapeOf, 'furniture_bench'))!;
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), bench);
  await page.getByTestId('open-object-details').click();
  await page.getByTestId('row-object-under-toggle').click();
  await page.getByTestId('object-under-shoes').click();
  await expect.poll(() => page.evaluate((id) => (window.__rfEditorDebug!.getShapes() as unknown as Shape[]).find((s) => s.id === id)?.metadata?.under, bench)).toBe('shoes');
  await page.keyboard.press('Escape');

  // The hat shelf becomes a hook rail by its Modell, one card for both.
  const shelf = (await page.evaluate(shapeOf, 'furniture_hat_shelf'))!;
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), shelf);
  await page.getByTestId('open-object-details').click();
  await expect(page.getByTestId('row-object-under-value')).toHaveText('Galgstång');
  await page.getByTestId('row-object-model-toggle').click();
  await page.getByTestId('object-model-hookRail').click();
  await expect.poll(() => page.evaluate((id) => (window.__rfEditorDebug!.getShapes() as unknown as Shape[]).find((s) => s.id === id)?.metadata?.unifiedObjectId, shelf)).toBe('furniture_hook_rail');
  await page.keyboard.press('Escape');

  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __rf3dScene?: { counts: () => { objects: number } } }).__rf3dScene?.counts().objects ?? 0), { timeout: 60000 }).toBe(IDS.length);
  await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 30000 });
  await page.waitForTimeout(800);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/hall-3d.png` });
  expect(errors).toEqual([]);
});
