/**
 * "Ben" under skåpet (cabinet-plinth-height-and-run, beslut 21 okt): Ben i Utseende
 * ställer kroppen på ben lika höga som sockeln var, så skåpet och bänkskivan står
 * kvar på samma höjd; ingen sockel ritas, väggvyn visar ben och 3D fyra små ben.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ timeout: 150_000 });

const SHOTS = process.env.RF_SHOTS;
type Dbg = NonNullable<typeof window.__rfEditorDebug>;
const meta = (page: Page, ids: string[]) =>
  page.evaluate((ids) => {
    const d = ((window as unknown as { __keepDbg?: Dbg }).__keepDbg ?? window.__rfEditorDebug)!;
    return ids.map((id) => {
      const s = d.getShapes().find((x) => x.id === id) as unknown as { metadata: { elevationHeight?: number; plinthMM?: number; legsMM?: number } };
      return { h: Number(s.metadata.elevationHeight ?? 0), plinth: s.metadata.plinthMM ?? null, legs: s.metadata.legsMM ?? null };
    });
  }, ids);
const count = (page: Page, sel: string) =>
  page.evaluate((sel) => (window as unknown as { Konva: { stages: { find: (s: string) => unknown[] }[] } }).Konva.stages.reduce((n, st) => n + st.find(sel).length, 0), sel);

test('Ben: skåpen står kvar på 87 cm, på ben i stället för sockel, i väggvyn och 3D', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - 300, y: c.y - 200 }, { x: c.x + 300, y: c.y - 200 }, { x: c.x + 300, y: c.y + 200 }, { x: c.x - 300, y: c.y + 200 }, { x: c.x - 300, y: c.y - 200 }],
      thicknessMM: 120,
    });
  }, c);
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Kök');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();
  for (const dx of [-200, -50, 100]) {
    await page.evaluate(([c, dx]) => {
      const v = window.__rfEditorDebug!.getView();
      const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
      const rect = container.getBoundingClientRect();
      const dt = new DataTransfer();
      dt.setData('application/x-renofine-object', 'base_cabinet');
      const at = { clientX: rect.left + (c.x + dx) * v.zoom + v.panX, clientY: rect.top + (c.y + 160) * v.zoom + v.panY };
      for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
    }, [c, dx] as const);
  }
  const ids = await page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => (s as { name?: string }).name === 'Underskåp').map((s) => s.id));
  expect(ids).toHaveLength(3);
  await page.evaluate((ids) => window.__rfEditorDebug!.select(ids), ids);
  await page.keyboard.press('Alt+KeyK');
  await page.keyboard.press('Escape');

  const at = await page.evaluate((id) => {
    const v = window.__rfEditorDebug!.getView();
    const s = window.__rfEditorDebug!.getShapes().find((x) => x.id === id) as unknown as { metadata: { placementX: number; placementY: number } };
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + s.metadata.placementX * v.zoom + v.panX, y: r.top + s.metadata.placementY * v.zoom + v.panY };
  }, ids[0]);
  await page.mouse.dblclick(at.x, at.y);
  await expect(page.getByTestId('object-details-panel')).toBeVisible();
  await page.getByTestId('row-object-look-toggle').click();
  await page.getByTestId('object-plinth-0').click();
  await expect.poll(() => meta(page, ids)).toEqual(ids.map(() => ({ h: 870, plinth: 0, legs: 150 })));
  const hint = page.getByTestId('object-plinth-hint');
  await expect(hint).toContainText('15 cm höga ben');
  await expect(hint).toContainText('87 cm högt');
  await expect(hint).toContainText('90 cm över golvet');
  await page.getByTestId('object-details-close').click();

  // 3D: the worktop where it was, 870 up; the units on legs, no plinth.
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  const worktops3d = () =>
    page.evaluate(() => {
      const s = (window as unknown as { __rf3dScene?: { worktops: () => { bottom: number }[] } }).__rf3dScene;
      return s ? s.worktops().map((w) => w.bottom) : null;
    });
  await expect.poll(worktops3d, { timeout: 60000 }).toEqual([870]);
  if (SHOTS) {
    const front = await page.evaluate((id) => (window as unknown as { __rf3dScene: { sizeOf: (id: string) => { x: number; z: number } } }).__rf3dScene.sizeOf(id), ids[1]);
    await page.evaluate((f) => (window as unknown as { __rf3d?: { look: (a: number[], b: number[]) => void } }).__rf3d?.look([f.x + 600, 900, f.z - 2200], [f.x, 350, f.z]), front);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${SHOTS}/A-5-ben-3d-efter.png` });
  }
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-plan').click();
  await expect(page.getByTestId('editor-v2-canvas')).toBeVisible();

  // The wall view: no plinth under the row.
  await page.keyboard.press('Escape');
  await page.evaluate(() => { (window as unknown as { __keepDbg: unknown }).__keepDbg = window.__rfEditorDebug; });
  await page.evaluate((id) => {
    const s = window.__rfEditorDebug!.getShapes().find((x) => x.id === id) as unknown as { wallRelative: { wallId: string } };
    window.__rfEditorDebug!.select([s.wallRelative.wallId]);
  }, ids[0]);
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-wall').click();
  await expect(page.locator('[data-elevation-objects]')).toBeVisible({ timeout: 15000 });
  await expect.poll(() => count(page, '.elevation-plinths')).toBe(0);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/A-5-ben-vaggvy-efter.png` });
});
