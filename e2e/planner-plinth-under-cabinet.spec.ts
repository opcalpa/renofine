/**
 * cabinet-plinth-height-and-run (Carl 2026-10-21: "Sockel i kök ligger väl i
 * 9,9 fall av 10 under skåpet"): the body stands ON the plinth. A new plinth
 * picked on ONE cabinet goes to its whole row in one undo step, the units
 * grow by as much, and the worktop moves with them in the wall view and 3D.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner } from './lib/demoPlanner';

test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ timeout: 150_000 });

type Dbg = NonNullable<typeof window.__rfEditorDebug>;
/** The units' stored heights, mm (the wall view takes the debug handle away while it is open). */
const heights = (page: Page, ids: string[]) =>
  page.evaluate((ids) => {
    const d = ((window as unknown as { __keepDbg?: Dbg }).__keepDbg ?? window.__rfEditorDebug)!;
    return ids.map((id) => {
      const s = d.getShapes().find((x) => x.id === id) as unknown as { metadata: { elevationHeight?: number } };
      return Number(s.metadata.elevationHeight ?? 0);
    });
  }, ids);

test('sockeln under skåpet: 20 cm på ett skåp lyfter hela raden och bänkskivan, i väggvyn och 3D', async ({ page }) => {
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
  // Edge to edge, so they are one row.
  await page.evaluate((ids) => window.__rfEditorDebug!.select(ids), ids);
  await page.keyboard.press('Alt+KeyK');
  await page.keyboard.press('Escape');
  // A new row: 870 = 720 body on the standard 150 plinth.
  expect(await heights(page, ids)).toEqual([870, 870, 870]);

  // ONE cabinet's details, Utseende, Sockel 20 cm: the hint says how high it ends up and that the whole row changes.
  const at = await page.evaluate((id) => {
    const v = window.__rfEditorDebug!.getView();
    const s = window.__rfEditorDebug!.getShapes().find((x) => x.id === id) as unknown as { metadata: { placementX: number; placementY: number } };
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    return { x: r.left + s.metadata.placementX * v.zoom + v.panX, y: r.top + s.metadata.placementY * v.zoom + v.panY };
  }, ids[0]);
  await page.mouse.dblclick(at.x, at.y);
  const panel = page.getByTestId('object-details-panel');
  await expect(panel).toBeVisible();
  await page.getByTestId('row-object-look-toggle').click();
  const hint = page.getByTestId('object-plinth-hint');
  await expect(hint).toContainText('87 cm högt');
  await expect(hint).toContainText('90 cm över golvet');
  await expect(hint).toContainText('alla 3 skåp längs väggen');
  await page.getByTestId('object-plinth-200').click();
  await expect.poll(() => heights(page, ids)).toEqual([920, 920, 920]);
  await expect(hint).toContainText('92 cm högt');
  await expect(hint).toContainText('95 cm över golvet');
  await expect(page.getByTestId('object-plinth-200')).toHaveAttribute('aria-checked', 'true');
  // One Ångra takes the whole row back.
  await page.getByTestId('object-details-panel').locator('header').click();
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => heights(page, ids)).toEqual([870, 870, 870]);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expect.poll(() => heights(page, ids)).toEqual([920, 920, 920]);
  await page.getByTestId('object-details-close').click();

  // 3D: the worktop lies 920 up, on the lifted row.
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  const worktops3d = () =>
    page.evaluate(() => {
      const s = (window as unknown as { __rf3dScene?: { worktops: () => { bottom: number }[] } }).__rf3dScene;
      return s ? s.worktops().map((w) => w.bottom) : null;
    });
  await expect.poll(worktops3d, { timeout: 60000 }).toEqual([920]);
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-plan').click();
  await expect(page.getByTestId('editor-v2-canvas')).toBeVisible();

  // The wall view: the worktop lies on the lifted row, its underside 920 above the floor.
  await page.keyboard.press('Escape');
  await page.evaluate(() => { (window as unknown as { __keepDbg: unknown }).__keepDbg = window.__rfEditorDebug; });
  // Vägg opens the selected wall: the one the cabinets stand on.
  await page.evaluate((id) => {
    const s = window.__rfEditorDebug!.getShapes().find((x) => x.id === id) as unknown as { wallRelative: { wallId: string } };
    window.__rfEditorDebug!.select([s.wallRelative.wallId]);
  }, ids[0]);
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-wall').click();
  const worktopBottom = () =>
    page.evaluate(() => {
      const stages = (window as unknown as { Konva: { stages: { find: (sel: string) => { getAttr: (k: string) => unknown }[] }[] } }).Konva.stages;
      for (const st of stages) {
        const hit = st.find('.elevation-worktop-hit')[0];
        if (hit) return hit.getAttr('worktopBottomMM') as number;
      }
      return null;
    });
  await expect.poll(worktopBottom).toBe(920);
  const plinths = () =>
    page.evaluate(() =>
      (window as unknown as { Konva: { stages: { find: (sel: string) => unknown[] }[] } }).Konva.stages.reduce((n, st) => n + st.find('.elevation-plinths').length, 0),
    );
  await expect.poll(plinths).toBe(1);
  if (process.env.SHOT_ELEVATION) await page.screenshot({ path: process.env.SHOT_ELEVATION });
});

test('demoköket: 20 cm sockel på ett skåp lyfter alla underskåp längs väggen, diskhon och hällen följer med', async ({ page }) => {
  await openDemoPlanner(page);
  type Row = { id: string; def: string; wallId: string; from: number; height: number; bottom: number };
  const kitchen = () =>
    page.evaluate(() =>
      (window.__rfEditorDebug!.getShapes() as unknown as { id: string; metadata?: Record<string, unknown>; wallRelative?: { wallId: string; distanceFromWallStart: number; height: number; elevationBottom?: number } }[])
        .filter((s) => s.metadata?.isUnifiedObject && s.wallRelative)
        .map((s) => ({ id: s.id, def: String(s.metadata!.unifiedObjectId), wallId: s.wallRelative!.wallId, from: s.wallRelative!.distanceFromWallStart, height: s.wallRelative!.height, bottom: s.wallRelative!.elevationBottom ?? 0 })),
    ) as Promise<Row[]>;
  const before = await kitchen();
  const first = before.filter((r) => r.def === 'base_cabinet').sort((a, b) => a.from - b.from)[0];
  const wallRows = before.filter((r) => r.wallId === first.wallId);
  const units = wallRows.filter((r) => r.def === 'base_cabinet' || (r.def === 'dishwasher' && r.height >= 500));
  const onTop = wallRows.filter((r) => r.def === 'kitchen_sink' || r.def === 'cooktop');
  expect(units.length).toBeGreaterThanOrEqual(3);
  expect(onTop.length).toBe(2);
  // The cabinet between the sink and the hob: not one under them (a click there hits the sink or hob).
  const free = units.filter((r) => r.def === 'base_cabinet' && !onTop.some((o) => Math.abs(o.from - r.from) < 300));
  const picked = free[1] ?? free[0];

  const at = await page.evaluate((id) => {
    const v = window.__rfEditorDebug!.getView();
    const s = window.__rfEditorDebug!.getShapes().find((x) => x.id === id) as unknown as { metadata: { placementX: number; placementY: number } };
    const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
    // The cabinet's front half, where a person clicks it: the outlets above the worktop sit at its back in plan.
    return { x: r.left + s.metadata.placementX * v.zoom + v.panX, y: r.top + (s.metadata.placementY + 15) * v.zoom + v.panY };
  }, picked.id);
  await page.mouse.dblclick(at.x, at.y);
  await expect(page.getByTestId('object-details-panel')).toBeVisible();
  await page.getByTestId('row-object-look-toggle').click();
  await expect(page.getByTestId('object-plinth-hint')).toContainText('Diskho och häll');
  await page.getByTestId('object-plinth-200').click();
  const after = async () => {
    const rows = await kitchen();
    return [...units, ...onTop].map((r) => {
      const now = rows.find((x) => x.id === r.id)!;
      return units.includes(r) ? now.height - r.height : now.bottom - r.bottom;
    });
  };
  await expect.poll(after).toEqual([...units, ...onTop].map(() => 50));
  if (process.env.SHOT_DEMO_WALL) {
    await page.getByTestId('object-details-close').click();
    await page.evaluate((w) => window.__rfEditorDebug!.select([w]), first.wallId);
    await page.getByTestId('view-switch').click();
    await page.getByTestId('view-wall').click();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: process.env.SHOT_DEMO_WALL });
  }
});
