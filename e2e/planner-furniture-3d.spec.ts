/**
 * Loose furniture in 3D as its silhouette (kort furniture-figures-in-3d-2026-11-30, Carl: "3-sits soffa" and
 * "Matbord" were boxes): a sofa with arms, back and three cushions, tables on legs, chairs with backs, a bed with a
 * headboard and pillows. The scene draws them all without an error; with SHOTS set the room is photographed.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ locale: 'sv-SE' });
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.use({ viewport: { width: 1400, height: 900 } });

const U = 0.1;
const O = 100;
const W = 5000;
const D = 4000;
const h = 60;

type Shape = { id: string; type: string; metadata?: { host?: { id: string }; unifiedObjectId?: string } };
const shapes = (page: Page) => page.evaluate(() => window.__rfEditorDebug!.getShapes() as unknown as Shape[]);

async function drop(page: Page, defId: string, xMM: number, yMM: number): Promise<string> {
  const before = (await shapes(page)).map((s) => s.id);
  await page.evaluate(
    ({ defId, wx, wy }) => {
      const v = window.__rfEditorDebug!.getView();
      const c = document.querySelector('[data-testid="editor-v2-canvas"]')!;
      const r = c.getBoundingClientRect();
      const dt = new DataTransfer();
      dt.setData('application/x-renofine-object', defId);
      const at = { clientX: r.left + wx * v.zoom + v.panX, clientY: r.top + wy * v.zoom + v.panY };
      for (const t of ['dragover', 'drop']) c.dispatchEvent(new DragEvent(t, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
    },
    { defId, wx: O + xMM * U, wy: O + yMM * U },
  );
  await expect.poll(async () => (await shapes(page)).length).toBeGreaterThan(before.length);
  return (await shapes(page)).find((s) => !before.includes(s.id) && s.metadata?.unifiedObjectId === defId)!.id;
}

type Look = { look: (from: [number, number, number], at: [number, number, number]) => void };
const look = (page: Page, from: [number, number, number], at: [number, number, number]) =>
  page.evaluate(({ from, at }) => (window as unknown as { __rf3d: Look }).__rf3d.look(from, at), { from, at });
const sceneCount = (page: Page) =>
  page.evaluate(() => (window as unknown as { __rf3dScene?: { counts: () => { objects: number } } }).__rf3dScene?.counts().objects ?? null);

test('vardagsrummet i 3D: soffan, borden, stolarna och sängen har sina former', async ({ page }) => {
  test.setTimeout(150000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openDemoPlanner(page, { blank: true });
  await page.evaluate(
    (pts) => window.__rfEditorDebug!.execute('wall.draw', { points: pts, thicknessMM: 120, heightMM: 2500 }),
    [[-h, -h], [W + h, -h], [W + h, D + h], [-h, D + h], [-h, -h]].map(([x, y]) => ({ x: O + x * U, y: O + y * U })),
  );
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Vardagsrum');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();

  await drop(page, 'furniture_sofa_3', 1300, 500);
  await drop(page, 'furniture_coffee_table', 1300, 1500);
  await drop(page, 'furniture_armchair', 2900, 1300);
  await drop(page, 'furniture_dining_table', 1300, 3000);
  await drop(page, 'furniture_chair', 1000, 2350);
  await drop(page, 'furniture_chair', 1600, 2350);
  await drop(page, 'furniture_bed_double', 4000, 2900);

  await page.keyboard.press('Escape');
  // The sofa is selected on the plan and stays selected in 3D.
  const sofa = (await shapes(page)).find((x) => x.metadata?.unifiedObjectId === 'furniture_sofa_3')!.id;
  const chair = (await shapes(page)).find((x) => x.metadata?.unifiedObjectId === 'furniture_armchair')!.id;
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), sofa);
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect.poll(() => sceneCount(page), { timeout: 20000 }).toBe(7);
  await page.waitForTimeout(1500);
  expect(errors).toEqual([]);

  // The plan's clipboard in 3D (Carl 30 nov): Cmd+D duplicates the selected sofa, Cmd+C / Cmd+V pastes another, Cmd+Z takes one back.
  await page.locator('canvas').last().hover();
  await page.keyboard.press('ControlOrMeta+d');
  await expect.poll(() => sceneCount(page)).toBe(8);
  await page.keyboard.press('ControlOrMeta+c');
  await page.keyboard.press('ControlOrMeta+v');
  await expect.poll(() => sceneCount(page)).toBe(9);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => sceneCount(page)).toBe(8);

  // Option/Alt-drag on the armchair leaves it where it stood and drags a copy (as on the plan); an Alt-click copies nothing.
  const scene = <T,>(fn: string, arg?: string) =>
    page.evaluate(({ fn, arg }) => (window as unknown as { __rf3dScene: Record<string, (a?: string) => unknown> }).__rf3dScene[fn](arg), { fn, arg }) as Promise<T>;
  await look(page, [O / U + 2900, 3200, O / U + 3600], [O / U + 2900, 300, O / U + 1300]);
  await page.waitForTimeout(600);
  const box = (await page.locator('canvas').last().boundingBox())!;
  // The middle of the armchair: its front edge is where the turn grip stands on the floor.
  const at = (await scene<{ x: number; y: number }>('screenOf', chair))!;
  const where = async () => (await scene<{ id: string; x: number; z: number }[]>('objects')).find((o) => o.id === chair)!;
  const start = await where();
  await page.keyboard.down('Alt');
  await page.mouse.click(box.x + at.x, box.y + at.y);
  await expect.poll(() => sceneCount(page)).toBe(8);
  await page.mouse.move(box.x + at.x, box.y + at.y);
  await page.mouse.down();
  await page.mouse.move(box.x + at.x - 150, box.y + at.y + 40, { steps: 10 });
  await page.mouse.up();
  await page.keyboard.up('Alt');
  await expect.poll(() => sceneCount(page)).toBe(9);
  expect(await where()).toEqual(start);

  if (process.env.SHOTS) {
    const c = O / U;
    const sfx = process.env.SFX ?? 'efter';
    const shots: [string, [number, number, number], [number, number, number]][] = [
      ['rummet', [c + W - 300, 2600, c + D - 200], [c + W * 0.4, 300, c + D * 0.45]],
      ['soffan', [c + 1900, 1500, c + 2400], [c + 1300, 400, c + 500]],
      ['matbordet', [c + 2600, 1500, c + 1800], [c + 1300, 400, c + 2800]],
      ['sangen', [c + 2600, 1700, c + 1500], [c + 4000, 300, c + 2900]],
    ];
    let n = 1;
    for (const [name, from, at] of shots) {
      await look(page, from, at);
      await page.waitForTimeout(900);
      await page.screenshot({ path: `${process.env.SHOTS}/M-${n++}-3d-${name}-${sfx}.png` });
    }
  }
  expect(errors).toEqual([]);
});
