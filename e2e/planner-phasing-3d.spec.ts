/**
 * Fasning i planen och i 3D (våg 3a, agent A): i demoköket rivs en vägg och två skåp.
 * Med fasning PÅ: rummens färger dämpas till en tredjedel, skåpraden som rivs får sin
 * bänkskiva streckad, det som står kvar ritas grått; i 3D står det som rivs som en
 * genomskinlig skugga med konturer, det som står kvar grått. AV: allt som förut.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ timeout: 150_000 });

const SHOTS = process.env.RF_SHOTS;

type N = { attrs: { name?: string; opacity?: number }; getClassName: () => string };
const konva = (page: Page, name: string) =>
  page.evaluate((name) => {
    for (const st of (window as unknown as { Konva: { stages: { find: (f: (n: N) => boolean) => N[] }[] } }).Konva.stages) {
      const hits = st.find((n) => n.attrs.name === name);
      if (hits.length) return { count: hits.length, opacity: hits[0].attrs.opacity ?? 1 };
    }
    return { count: 0, opacity: 1 };
  }, name);
const scene = <T,>(page: Page, method: string) =>
  page.evaluate((m) => {
    const s = (window as unknown as { __rf3dScene?: Record<string, () => unknown> }).__rf3dScene;
    return (s ? s[m]() : null) as unknown;
  }, method) as Promise<T | null>;

test('fasning: rivs syns i planen och i 3D, rumsfärgerna dämpas, det som står kvar blir grått', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await openDemoPlanner(page);
  // The kitchen's run: two base units and the kitchen's north wall are torn out.
  const ids = await page.evaluate(() => {
    const dbg = window.__rfEditorDebug as unknown as {
      getShapes: () => { id: string; type: string; name?: string; metadata?: Record<string, unknown>; wallRelative?: { wallId: string; elevationBottom?: number }; coordinates: { points?: { x: number; y: number }[] } }[];
    };
    const shapes = dbg.getShapes();
    const units = shapes.filter((s) => s.metadata?.isUnifiedObject && s.wallRelative?.wallId && !(s.wallRelative.elevationBottom ?? 0) && /skåp/i.test(s.name ?? ''));
    const byWall = new Map<string, string[]>();
    for (const u of units) byWall.set(u.wallRelative!.wallId, [...(byWall.get(u.wallRelative!.wallId) ?? []), u.id]);
    const [wallId, onIt] = [...byWall].sort((a, b) => b[1].length - a[1].length)[0];
    const other = shapes.find((s) => s.type === 'wall' && s.id !== wallId)!;
    return { cabinets: onIt.slice(0, 2), wall: other.id, run: onIt };
  });
  expect(ids.cabinets).toHaveLength(2);
  if (SHOTS) await page.getByTestId('editor-v2-canvas').screenshot({ path: `${SHOTS}/A-3-fasning-plan-fore.png` });
  expect((await konva(page, 'plan-floors')).opacity).toBe(1);

  await page.getByTestId('sheet-picker').click();
  await page.getByTestId('view-phasing').click();
  await page.keyboard.press('Escape');
  await page.evaluate((ids) => {
    const dbg = window.__rfEditorDebug as unknown as { getShapes: () => { id: string; metadata?: Record<string, unknown> }[]; execute: (n: string, p: unknown) => void };
    for (const id of [...ids.cabinets, ids.wall]) {
      const s = dbg.getShapes().find((x) => x.id === id)!;
      dbg.execute('shape.update', { id, updates: { metadata: { ...(s.metadata ?? {}), phase: 'demolish' } } });
    }
  }, ids);

  // The plan: floors at a third, the torn-out units' worktop dashed (when the run is only partly torn out, the rest keeps its own).
  await expect.poll(async () => (await konva(page, 'plan-floors')).opacity).toBe(0.3);
  await expect.poll(async () => (await konva(page, 'plan-worktop-demolish')).count).toBeGreaterThan(0);
  if (SHOTS) await page.getByTestId('editor-v2-canvas').screenshot({ path: `${SHOTS}/A-3-fasning-plan-efter.png` });

  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect.poll(() => scene(page, 'counts'), { timeout: 60000 }).not.toBeNull();
  const looks = (await scene<Record<string, string>>(page, 'looks'))!;
  expect(looks[ids.wall]).toBe('demolish');
  expect(ids.cabinets.map((id) => looks[id])).toEqual(['demolish', 'demolish']);
  const kept = ids.run.filter((id) => !ids.cabinets.includes(id));
  for (const id of kept) expect(looks[id]).toBe('muted');
  if (SHOTS) {
    await page.waitForTimeout(2000);
    await page.screenshot({ path: `${SHOTS}/A-3-fasning-3d-efter.png` });
    // Closer, into the kitchen (the demo's kitchen lies at x 0–4 000, z 0–2 000).
    await page.evaluate(() => (window as unknown as { __rf3d?: { look: (f: number[], a: number[]) => void } }).__rf3d?.look([2000, 6000, 4200], [2000, 300, 700]));
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${SHOTS}/A-3-fasning-3d-kok-efter.png` });
  }

  // Färdigt in the plan is Färdigt in 3D (nivå 2): what is torn out is gone, what stays is still there.
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-plan').click();
  await page.getByTestId('sheet-picker').click();
  await page.getByTestId('view-phase-stage-after').click();
  await page.keyboard.press('Escape');
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect.poll(() => scene(page, 'counts'), { timeout: 60000 }).not.toBeNull();
  await expect.poll(async () => Object.keys((await scene<Record<string, string>>(page, 'looks')) ?? {}).includes(ids.wall)).toBe(false);
  const finished = (await scene<Record<string, string>>(page, 'looks'))!;
  expect(ids.cabinets.filter((id) => id in finished)).toEqual([]);
  for (const id of kept) expect(finished[id]).toBe('muted');
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-plan').click();
  await page.getByTestId('sheet-picker').click();
  await page.getByTestId('view-phase-stage-all').click();
  await page.keyboard.press('Escape');

  // Off: everything as before.
  await page.getByTestId('sheet-picker').click();
  await page.getByTestId('view-phasing').click();
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await konva(page, 'plan-floors')).opacity).toBe(1);
  expect((await konva(page, 'plan-worktop-demolish')).count).toBe(0);
});
