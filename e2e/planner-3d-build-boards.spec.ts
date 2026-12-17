/**
 * Building in 3D (build-in-3d-lift-and-boards-2026-11-30, Carl 30 nov: "gjorde en skiva men kan inte flytta upp den"):
 * a board stands on edge from the row at the click, and a seat lifted with the arrow over it lands on the foot's top.
 * One board over another is never pushed off it.
 */
import { test, expect, Page } from '@playwright/test';
import { openDemoPlanner, openSelectionMore } from './lib/demoPlanner';

test.use({ locale: 'sv-SE' });
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ timeout: 150_000 });

type P2 = { x: number; y: number };
type Size = { width: number; depth: number; height: number; bottom: number; x: number; z: number };
type Grip = { edge: string; at: [number, number, number] };

const call = <T,>(page: Page, method: string, ...args: unknown[]) =>
  page.evaluate(
    ([m, a]) => {
      const s = (window as unknown as { __rf3dScene?: Record<string, (...x: unknown[]) => unknown> }).__rf3dScene;
      return (s ? s[m as string](...(a as unknown[])) : null) as unknown;
    },
    [method, args] as const,
  ) as Promise<T | null>;

test('3D: en skiva reses på kant, sitsen lyfts med pilen och landar på foten', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - 250, y: c.y - 200 }, { x: c.x + 250, y: c.y - 200 }, { x: c.x + 250, y: c.y + 200 }, { x: c.x - 250, y: c.y + 200 }, { x: c.x - 250, y: c.y - 200 }],
      thicknessMM: 120,
    });
  }, c);
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Kök');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();
  for (const dx of [-60, 60]) {
    await page.evaluate(([c, dx]) => {
      const v = window.__rfEditorDebug!.getView();
      const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
      const rect = container.getBoundingClientRect();
      const dt = new DataTransfer();
      dt.setData('application/x-renofine-object', 'custom_box');
      const at = { clientX: rect.left + (c.x + dx) * v.zoom + v.panX, clientY: rect.top + c.y * v.zoom + v.panY };
      for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
    }, [c, dx] as const);
  }
  await page.keyboard.press('Escape');
  // Two boards 400 × 400 × 18, lying one on the other's place.
  const ids = await page.evaluate((c) => {
    const d = window.__rfEditorDebug!;
    const boards = (d.getShapes() as unknown as { id: string; metadata?: Record<string, unknown> }[]).filter((s) => s.metadata?.unifiedObjectId === 'custom_box');
    for (const b of boards) {
      d.execute('shape.update', { id: b.id, updates: { metadata: { ...b.metadata, customWidthMM: 400, customDepthMM: 400, elevationHeight: 18, elevationBottom: 0 } } });
      d.execute('object.moveTo', { id: b.id, center: { x: c.x, y: c.y }, rotation: 0 });
    }
    return { foot: boards[0].id, seat: boards[1].id };
  }, c);

  // The foot stands on edge from the row at the click: 400 long, 400 high, 18 deep.
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), ids.foot);
  await expect(page.getByTestId('board-stand')).toHaveText('Ställ på kant');
  await page.getByTestId('board-stand').click();
  // The next press stands it up on its end (Carl 8 dec: Ligger → På kant → Står upp).
  await expect(page.getByTestId('board-stand')).toHaveText('Res upp');
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), ids.seat);

  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect.poll(() => call(page, 'counts'), { timeout: 60000 }).toMatchObject({ objects: 2 });
  await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 30000 });
  const foot = (await call<Size>(page, 'sizeOf', ids.foot))!;
  expect([foot.width, foot.height, foot.depth]).toEqual([400, 400, 18]);
  // Board over board: neither was pushed off.
  const seat0 = (await call<Size>(page, 'sizeOf', ids.seat))!;
  expect([Math.round(seat0.x), Math.round(seat0.z)]).toEqual([Math.round(foot.x), Math.round(foot.z)]);
  await page.evaluate(([f]) => (window as unknown as { __rf3d: { look: (a: number[], b: number[]) => void } }).__rf3d.look([f.x + 900, 900, f.z + 1500], [f.x, 200, f.z]), [foot] as const);
  await page.waitForTimeout(500);

  // The arrow over the seat: pulled 365 mm up it lands on the foot's top at 400, not on the 50 mm step.
  const arrow = page.getByTestId('3d-grip-bottom');
  await expect(arrow).toBeVisible();
  // The camera eases in after look(): wait until the arrow stands still before measuring.
  let last = '';
  await expect.poll(async () => {
    const b = await arrow.boundingBox();
    const now = b ? `${Math.round(b.x)},${Math.round(b.y)}` : '';
    const still = now === last;
    last = now;
    return still;
  }, { intervals: [250] }).toBe(true);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/lift-arrow.png` });
  const at = (await call<Grip[]>(page, 'gripsOf', ids.seat))!.find((g) => g.edge === 'bottom')!.at;
  const a = (await call<P2>(page, 'screenAt', ...at))!;
  const up = (await call<P2>(page, 'screenAt', at[0], at[1] + 365, at[2]))!;
  const b = (await arrow.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 + up.x - a.x, b.y + b.height / 2 + up.y - a.y, { steps: 12 });
  await expect(page.getByTestId('3d-grip-readout')).toContainText('över golvet');
  await page.mouse.up();
  await expect.poll(async () => (await call<Size>(page, 'sizeOf', ids.seat))!.bottom).toBe(400);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/lift-landed.png` });

  // The 3D menu stands it on edge too, and lays it down again.
  const box = (await page.locator('canvas').last().boundingBox())!;
  const s = (await call<P2>(page, 'frontOf', ids.seat))!;
  await page.mouse.click(box.x + s.x, box.y + s.y, { button: 'right' });
  await expect(page.getByTestId('3d-object-menu')).toBeVisible();
  // Ställ på kant is under Bygg och ordna (dom 6 dec: two folds, the menu fits the screen).
  await page.getByTestId('3d-object-menu').getByTestId('3d-fold-build').click();
  const menuStand = page.getByTestId('3d-object-menu').getByTestId('board-stand');
  await expect(menuStand).toHaveText('Ställ på kant');
  await menuStand.click();
  await expect.poll(async () => { const z = (await call<Size>(page, 'sizeOf', ids.seat))!; return [z.width, z.height, z.depth]; }).toEqual([400, 400, 18]);

  // And turned a quarter from the same menu.
  await expect(async () => {
    const at = (await call<P2>(page, 'frontOf', ids.seat))!;
    // The row at the click stands over the seat's top from up here (3D-ronden D1): click its face below the row.
    const free = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName === 'CANVAS', [box.x + at.x, box.y + at.y]);
    await page.mouse.click(box.x + at.x, box.y + at.y + (free ? 0 : 60), { button: 'right' });
    await expect(page.getByTestId('3d-fold-more')).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 30000 });
  await page.getByTestId('3d-fold-more').click();
  await page.getByTestId('3d-menu-rotate').click();
  const rotationOf = () => page.evaluate((id) => (window as unknown as { __rf3dScene: { rotationOf?: (i: string) => number } }).__rf3dScene.rotationOf?.(id) ?? null, ids.seat);
  await expect.poll(rotationOf).not.toBe(0);
  const r0 = (await rotationOf())!;

  // The turn grip behind it: dragged a quarter round the centre, it turns 90° more (the 45° magnet holds it there).
  await page.keyboard.press('Escape');
  await expect(async () => {
    const at = (await call<P2>(page, 'frontOf', ids.seat))!;
    await page.mouse.click(box.x + at.x, box.y + at.y);
    await expect.poll(() => call(page, 'selectedIds'), { timeout: 2000 }).toEqual([ids.seat]);
  }).toPass({ timeout: 30000 });
  const turn = page.getByTestId('3d-grip-turn');
  await expect(turn).toBeVisible();
  const z = (await call<Size>(page, 'sizeOf', ids.seat))!;
  // The camera may still be easing after the click: wait until the grip stands still.
  let g = (await turn.boundingBox())!;
  let stillFor = 0;
  await expect.poll(async () => {
    const n = (await turn.boundingBox())!;
    stillFor = Math.abs(n.x - g.x) < 0.5 && Math.abs(n.y - g.y) < 0.5 ? stillFor + 1 : 0;
    g = n;
    return stillFor;
  }, { intervals: [200], timeout: 15000 }).toBeGreaterThanOrEqual(5);
  const gx = g.x + g.width / 2, gy = g.y + g.height / 2;
  const turnGrip = await page.evaluate((id) => (window as unknown as { __rf3dScene: { turnOf?: (i: string) => number[] } }).__rf3dScene.turnOf?.(id) ?? null, ids.seat);
  const dx = turnGrip![0] - z.x, dz = turnGrip![2] - z.z;
  const quarter = (await call<P2>(page, 'screenAt', z.x - dz, turnGrip![1], z.z + dx))!;
  await page.mouse.move(gx, gy);
  await page.mouse.down();
  await page.mouse.move(box.x + quarter.x, box.y + quarter.y, { steps: 20 });
  await expect(page.getByTestId('3d-grip-readout')).toBeVisible();
  await page.mouse.up();
  await expect.poll(async () => (((await rotationOf())! - r0) % 360 + 360) % 360).toBe(90);
});

test('3D: två skivor blir en möbel, ett klick markerar hela, och den delas upp igen', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  for (const dx of [-80, 80]) {
    await page.evaluate(([c, dx]) => {
      const v = window.__rfEditorDebug!.getView();
      const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
      const rect = container.getBoundingClientRect();
      const dt = new DataTransfer();
      dt.setData('application/x-renofine-object', 'custom_box');
      const at = { clientX: rect.left + (c.x + dx) * v.zoom + v.panX, clientY: rect.top + c.y * v.zoom + v.panY };
      for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
    }, [c, dx] as const);
  }
  await page.keyboard.press('Escape');
  const ids = await page.evaluate(() =>
    (window.__rfEditorDebug!.getShapes() as unknown as { id: string; metadata?: Record<string, unknown> }[])
      .filter((s) => s.metadata?.unifiedObjectId === 'custom_box')
      .map((s) => s.id),
  );
  expect(ids).toHaveLength(2);
  await page.evaluate((ids) => window.__rfEditorDebug!.select(ids), ids);

  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect.poll(() => call(page, 'counts'), { timeout: 60000 }).toMatchObject({ objects: 2 });
  await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 30000 });
  const box = (await page.locator('canvas').last().boundingBox())!;
  const groupIdsOf = async () => [await call<string>(page, 'groupOf', ids[0]), await call<string>(page, 'groupOf', ids[1])];

  // Right-click on one of the two selected: the menu makes them one möbel.
  await expect(async () => {
    const at = (await call<P2>(page, 'frontOf', ids[0]))!;
    await page.mouse.click(box.x + at.x, box.y + at.y, { button: 'right' });
    const fold = page.getByTestId('3d-object-menu').getByTestId('3d-fold-build');
    if ((await fold.getAttribute('aria-expanded')) !== 'true') await fold.click();
    await expect(page.getByTestId('3d-object-menu').getByTestId('group-shapes')).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 30000 });
  await expect(page.getByTestId('3d-object-menu').getByTestId('group-shapes')).toContainText('Gör till en möbel');
  await page.getByTestId('3d-object-menu').getByTestId('group-shapes').click();
  await expect.poll(async () => { const g = await groupIdsOf(); return !!g[0] && g[0] === g[1]; }).toBe(true);

  // A plain click on one part selects the whole möbel, and it stays whole.
  await page.keyboard.press('Escape');
  await page.mouse.click(box.x + 12, box.y + 12);
  await expect.poll(() => call<string[]>(page, 'selectedIds')).toEqual([]);
  // On the board's top: a board lying flat has no front to aim at, 5 mm before its edge is air.
  const at1 = (await call<P2>(page, 'screenOf', ids[1]))!;
  await page.mouse.click(box.x + at1.x, box.y + at1.y);
  await expect.poll(async () => ((await call<string[]>(page, 'selectedIds')) ?? []).slice().sort()).toEqual(ids.slice().sort());
  await page.waitForTimeout(800);
  expect(((await call<string[]>(page, 'selectedIds')) ?? []).slice().sort()).toEqual(ids.slice().sort());

  // And it splits again from the same menu.
  await expect(async () => {
    const at = (await call<P2>(page, 'screenOf', ids[1]))!;
    await page.mouse.click(box.x + at.x, box.y + at.y, { button: 'right' });
    const fold = page.getByTestId('3d-object-menu').getByTestId('3d-fold-build');
    if ((await fold.getAttribute('aria-expanded')) !== 'true') await fold.click();
    await expect(page.getByTestId('3d-object-menu').getByTestId('ungroup-shapes')).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 30000 });
  await expect(page.getByTestId('3d-object-menu').getByTestId('ungroup-shapes')).toContainText('Dela upp möbeln');
  await page.getByTestId('3d-object-menu').getByTestId('ungroup-shapes').click();
  await expect.poll(groupIdsOf).toEqual([null, null]);
});

test('Möbelvyn: bara skivorna syns i 3D, en kopia går med i möbeln, Esc visar rummet och planen är orörd', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  const c = await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const r = document.querySelector('[data-testid="editor-v2-canvas"]')!.getBoundingClientRect();
    return { x: (r.width / 2 - v.panX) / v.zoom, y: (r.height / 2 - v.panY) / v.zoom };
  });
  await page.evaluate((c) => {
    window.__rfEditorDebug!.execute('wall.draw', {
      points: [{ x: c.x - 250, y: c.y - 200 }, { x: c.x + 250, y: c.y - 200 }, { x: c.x + 250, y: c.y + 200 }, { x: c.x - 250, y: c.y + 200 }, { x: c.x - 250, y: c.y - 200 }],
      thicknessMM: 120,
    });
  }, c);
  const naming = page.getByRole('dialog');
  await naming.getByPlaceholder(/Vardagsrum/).fill('Kök');
  await naming.getByRole('button', { name: 'Spara' }).click();
  await expect(naming).toBeHidden();
  const drop = (kind: string, dx: number) =>
    page.evaluate(([c, kind, dx]) => {
      const v = window.__rfEditorDebug!.getView();
      const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
      const rect = container.getBoundingClientRect();
      const dt = new DataTransfer();
      dt.setData('application/x-renofine-object', kind as string);
      const at = { clientX: rect.left + (c.x + (dx as number)) * v.zoom + v.panX, clientY: rect.top + c.y * v.zoom + v.panY };
      for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
    }, [c, kind, dx] as const);
  await drop('custom_box', -100);
  await drop('custom_box', 0);
  await drop('base_cabinet', 150);
  await page.keyboard.press('Escape');
  type S = { id: string; metadata?: Record<string, unknown> };
  const boards = await page.evaluate(() =>
    (window.__rfEditorDebug!.getShapes() as unknown as S[]).filter((s) => s.metadata?.unifiedObjectId === 'custom_box').map((s) => s.id),
  );
  expect(boards).toHaveLength(2);
  const placeBefore = await page.evaluate((ids) =>
    (window.__rfEditorDebug!.getShapes() as unknown as S[]).filter((s) => ids.includes(s.id)).map((s) => [s.metadata?.placementX, s.metadata?.placementY]), boards);

  // From the plan's ⋯: "Bygg vidare på bara de här" opens 3D with only them.
  await page.evaluate((ids) => window.__rfEditorDebug!.select(ids), boards);
  await openSelectionMore(page, 'build');
  await expect(page.getByTestId('show-only')).toContainText('Bygg vidare på bara de här');
  await page.getByTestId('show-only').click();
  await expect(page.getByTestId('isolation-bar')).toBeVisible({ timeout: 60000 });
  await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 30000 });
  await expect.poll(() => call(page, 'counts'), { timeout: 30000 }).toMatchObject({ objects: 2, walls: 0, rooms: 0 });
  if (process.env.SHOTS) { await page.waitForTimeout(1500); await page.screenshot({ path: `${process.env.SHOTS}/mobelvy.png` }); }
  const g = await call<string>(page, 'groupOf', boards[0]);
  expect(g).toBeTruthy();
  expect(await call<string>(page, 'groupOf', boards[1])).toBe(g);

  // A copy made here joins the möbel and is shown.
  await expect.poll(async () => ((await call<string[]>(page, 'selectedIds')) ?? []).length).toBe(2);
  await page.keyboard.press('Meta+d');
  await expect.poll(() => call(page, 'counts')).toMatchObject({ objects: 4 });
  const ids = (await call<string[]>(page, 'selectedIds'))!;
  for (const id of ids) expect(await call<string>(page, 'groupOf', id)).toBe(g);

  // Esc: the room again, nothing moved in the plan.
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('isolation-bar')).toBeHidden();
  await expect.poll(() => call(page, 'counts')).toMatchObject({ objects: 5, walls: 4 });
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-plan').click();
  await expect.poll(() => page.evaluate((ids) =>
    (window.__rfEditorDebug?.getShapes() as unknown as S[] | undefined)?.filter((s) => ids.includes(s.id)).map((s) => [s.metadata?.placementX, s.metadata?.placementY]) ?? null, boards), { timeout: 30000 }).toEqual(placeBefore);
});

test('Egen möbel i biblioteket: hittas på "bokhylla", ett släpp öppnar möbelvyn med en skiva, nästa skiva går med', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  await page.getByTestId('tool-objects').click();
  await page.getByPlaceholder(/Sök objekt/).fill('bokhylla');
  await expect(page.getByTitle('Egen möbel', { exact: true }).first()).toBeVisible();
  await page.keyboard.press('Escape');
  await page.evaluate(() => {
    const v = window.__rfEditorDebug!.getView();
    const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
    const rect = container.getBoundingClientRect();
    const dt = new DataTransfer();
    dt.setData('application/x-renofine-object', 'own_furniture');
    const at = { clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2 };
    void v;
    for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
  });
  await expect(page.getByTestId('isolation-bar')).toBeVisible({ timeout: 60000 });
  await expect(page.getByTestId('isolation-bar')).toContainText('Egen möbel');
  await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 30000 });
  await expect.poll(() => call(page, 'counts'), { timeout: 30000 }).toMatchObject({ objects: 1 });
  const first = ((await call<string[]>(page, 'selectedIds')) ?? [])[0];
  expect(first).toBeTruthy();
  const g = await call<string>(page, 'groupOf', first);
  expect(g).toBeTruthy();
  await page.keyboard.press('Meta+d');
  await expect.poll(() => call(page, 'counts')).toMatchObject({ objects: 2 });
  const copy = ((await call<string[]>(page, 'selectedIds')) ?? []).find((id) => id !== first)!;
  expect(await call<string>(page, 'groupOf', copy)).toBe(g);
});

test('Utseende först i 3D-menyn: material och kulör på en skiva utan Detaljer, ett Ångra per val', async ({ page }) => {
  await openDemoPlanner(page, { blank: true });
  await page.evaluate(() => {
    const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
    const rect = container.getBoundingClientRect();
    const dt = new DataTransfer();
    dt.setData('application/x-renofine-object', 'custom_box');
    const at = { clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2 };
    for (const type of ['dragover', 'drop']) container.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...at }));
  });
  await page.keyboard.press('Escape');
  const id = await page.evaluate(() =>
    (window.__rfEditorDebug!.getShapes() as unknown as { id: string; metadata?: Record<string, unknown> }[]).find((s) => s.metadata?.unifiedObjectId === 'custom_box')!.id);
  // A board to hit with a right-click: 600 high on edge (a new one lies 19 mm thin since 8 dec).
  await page.evaluate((id) => {
    const d = window.__rfEditorDebug!;
    const s = d.getShapes().find((x) => x.id === id) as unknown as { metadata: Record<string, unknown> };
    d.execute('shape.update', { id, updates: { metadata: { ...s.metadata, customDepthMM: 600, elevationHeight: 750 } } });
  }, id);
  await page.evaluate((id) => window.__rfEditorDebug!.select([id]), id);
  await page.getByTestId('view-switch').click();
  await page.getByTestId('view-3d').click();
  await expect.poll(() => call(page, 'counts'), { timeout: 60000 }).toMatchObject({ objects: 1 });
  await expect(page.getByTestId('3d-loading')).toBeHidden({ timeout: 30000 });
  const box = (await page.locator('canvas').last().boundingBox())!;
  await expect(async () => {
    const at = (await call<P2>(page, 'frontOf', id))!;
    await page.mouse.click(box.x + at.x, box.y + at.y, { button: 'right' });
    await expect(page.getByTestId('appearance-menu')).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 30000 });
  const menu = page.getByTestId('3d-object-menu');
  // Utseende is the first thing under the name.
  await expect(menu.locator('[data-testid="appearance-menu"]')).toBeVisible();
  await menu.getByTestId('appearance-material-plywood').click();
  await expect.poll(async () => (await call<{ material: string | null }>(page, 'lookOf', id))?.material).toBe('plywood');
  await expect(menu.getByTestId('appearance-material-plywood')).toHaveAttribute('aria-pressed', 'true');
  if (process.env.SHOTS) {
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${process.env.SHOTS}/utseende-3d.png` });
    const f = (await call<P2>(page, 'frontOf', id))!;
    await page.screenshot({ path: `${process.env.SHOTS}/utseende-skiva.png`, clip: { x: box.x + f.x - 160, y: box.y + f.y - 160, width: 320, height: 320 } });
  }
  const before = (await call<{ color: string | null }>(page, 'lookOf', id))?.color ?? null;
  const swatch = menu.getByTestId('appearance-swatch').nth(2);
  await swatch.click();
  await expect.poll(async () => (await call<{ color: string | null }>(page, 'lookOf', id))?.color).not.toBe(before);
  await expect(swatch).toHaveAttribute('aria-pressed', 'true');
  // The menu stays open to try another; Ångra takes the colour back and keeps the material.
  await page.keyboard.press('Escape');
  await page.keyboard.press('Meta+z');
  await expect.poll(async () => (await call<{ color: string | null }>(page, 'lookOf', id))?.color ?? null).toBe(before);
  expect((await call<{ material: string | null }>(page, 'lookOf', id))?.material).toBe('plywood');
});
