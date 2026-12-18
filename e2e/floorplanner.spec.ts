import { test, expect, type Page } from '@playwright/test';
import {
  countShapes,
  openDemoPlanner,
  shapeIds,
  openSelectionMore,
  answerNaming,
} from './lib/demoPlanner';

/** The wall length written nearest a canvas point: its centre on the canvas, and its text. */
const dimNear = (page: Page, x: number, y: number) =>
  page.evaluate(
    ([px, py]) => {
      type Rect = { x: number; y: number; width: number; height: number };
      type Node = { name: () => string; text: () => string; getClientRect: () => Rect; isVisible: () => boolean };
      const stage = (window as unknown as { Konva: { stages: Array<{ find: (s: string) => Node[] }> } }).Konva.stages[0];
      const dims = stage
        .find('Text')
        .filter((n) => n.isVisible() && n.name().startsWith('dim:'))
        .map((n) => {
          const r = n.getClientRect();
          return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: n.text() };
        });
      return dims.sort((a, b) => Math.hypot(a.x - px, a.y - py) - Math.hypot(b.x - px, b.y - py))[0];
    },
    [x, y],
  );

/**
 * Floor planner v2 smoke tests.
 *
 * Runs against the public guest demo (no credentials needed): the landing
 * page's "Öppna exemplet i appen" opens an editable demo project. The v2 editor is
 * opted into via its localStorage flag and asserted through the dev-only
 * window.__rfEditorDebug handle (available in dev builds only, which is what
 * the Playwright webServer runs).
 *
 * The demo ships its OWN floor plan (12 walls, 5 rooms, 5 openings). Every
 * count here is therefore a DELTA — asserting an absolute number would pin the
 * demo's seed data instead of the editor's behaviour, which is what silently
 * broke this suite once the demo gained geometry.
 */

test.describe('Floor planner v2', () => {
  test('draws a mitered wall polyline with wall shapes in the store', async ({ page }) => {
    await openDemoPlanner(page);
    const canvas = page.getByTestId('editor-v2-canvas');
    const box = (await canvas.boundingBox())!;

    await page.keyboard.press('w');
    await page.mouse.move(box.x + 300, box.y + 300);
    await page.mouse.down();
    await page.mouse.up();
    await page.mouse.move(box.x + 600, box.y + 300);
    await page.mouse.down();
    await page.mouse.up();
    await page.mouse.move(box.x + 600, box.y + 500);
    await page.mouse.down();
    await page.mouse.up();
    await page.keyboard.press('Enter');

    const walls = await page.evaluate(() =>
      window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall')
    );
    expect(walls.length).toBeGreaterThanOrEqual(2);
  });

  test('type-to-dimension commits an exact wall length', async ({ page }) => {
    await openDemoPlanner(page);
    const canvas = page.getByTestId('editor-v2-canvas');
    const box = (await canvas.boundingBox())!;

    await page.keyboard.press('w');
    await page.mouse.move(box.x + 300, box.y + 450);
    await page.mouse.down();
    await page.mouse.up();
    // Aim right, type an exact length
    await page.mouse.move(box.x + 500, box.y + 450);
    await page.keyboard.type('2400');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter'); // finish chain

    const lengths = await page.evaluate(() =>
      window.__rfEditorDebug!
        .getShapes()
        .filter((s) => s.type === 'wall')
        .map((s) => s.metadata?.lengthMM)
    );
    expect(lengths).toContain(2400);
  });

  test('closing a wall loop auto-creates a room with correct area', async ({ page }) => {
    await openDemoPlanner(page, { blank: true });
    const canvas = page.getByTestId('editor-v2-canvas');
    const box = (await canvas.boundingBox())!;
    // The demo arrives with its own rooms, so this test is about the room the
    // LOOP creates — identified by id, not by being the only one on the plan.
    const roomsBefore = await shapeIds(page, 'room');
    const click = async (x: number, y: number) => {
      await page.mouse.move(box.x + x, box.y + y);
      await page.mouse.down();
      await page.mouse.up();
      await page.waitForTimeout(60);
    };

    await page.keyboard.press('w');
    // 400×300 world units = 4×3 m = 12 m²
    await click(300, 200);
    await click(700, 200);
    await click(700, 500);
    await click(300, 500);
    await click(300, 200); // close the loop

    const created = await page.evaluate(
      (before) =>
        (window.__rfEditorDebug!.getShapes() as Array<{ id: string; type: string; area?: number }>)
          .filter((s) => s.type === 'room' && !before.includes(s.id))
          .map((s) => ({ id: s.id, area: s.area })),
      roomsBefore
    );
    expect(created.length).toBe(1);
    // Measured to the walls' inner faces (2026-10-12): 4 × 3 m less the wall thickness.
    const t = await page.evaluate(() =>
      (window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall').pop() as { thicknessMM?: number }).thicknessMM ?? 0
    );
    expect(created[0].area).toBeCloseTo(((4000 - t) * (3000 - t)) / 1e6, 1);

    // The naming dialog opens for the new room — cancel keeps the room.
    const namingDialog = page.getByRole('dialog');
    await expect(namingDialog).toBeVisible({ timeout: 5000 });
    await namingDialog.getByRole('button', { name: /behåll/i }).click();
    await expect(namingDialog).not.toBeVisible();

    // Deleting a wall must NOT delete the room (detached, undoable)
    await page.keyboard.press('v');
    await page.mouse.click(box.x + 500, box.y + 200);
    await page.keyboard.press('Delete');
    const stillThere = await page.evaluate(
      (id) => window.__rfEditorDebug!.getShapes().some((s) => s.id === id),
      created[0].id
    );
    expect(stillThere).toBe(true);
  });

  test('door placement snaps to a wall and slides along it', async ({ page }) => {
    await openDemoPlanner(page, { blank: true });
    const canvas = page.getByTestId('editor-v2-canvas');
    const box = (await canvas.boundingBox())!;

    // One wall
    await page.keyboard.press('w');
    await page.mouse.move(box.x + 300, box.y + 350);
    await page.mouse.down();
    await page.mouse.up();
    await page.mouse.move(box.x + 800, box.y + 350);
    await page.mouse.down();
    await page.mouse.up();
    await page.keyboard.press('Enter');

    // Door tool (D) → click near the wall
    await page.keyboard.press('d');
    await page.mouse.move(box.x + 550, box.y + 352);
    await page.waitForTimeout(100);
    await page.mouse.down();
    await page.mouse.up();

    const door = await page.evaluate(() => {
      const d = window.__rfEditorDebug!.getShapes().find((s) => s.type === 'opening') as
        | { openingKind?: string; parentWallId?: string; metadata?: { widthMM?: number } }
        | undefined;
      return d && { kind: d.openingKind, hosted: !!d.parentWallId, widthMM: d.metadata?.widthMM };
    });
    expect(door).toEqual({ kind: 'door', hosted: true, widthMM: 890 });
  });

  test('Cmd+D and Cmd+C/V on a lone door put the copy next to it on the wall (F29/F123)', async ({ page }) => {
    await openDemoPlanner(page, { blank: true });
    const canvas = page.getByTestId('editor-v2-canvas');
    const box = (await canvas.boundingBox())!;
    await page.keyboard.press('w');
    for (const x of [200, 900]) {
      await page.mouse.move(box.x + x, box.y + 350);
      await page.mouse.down();
      await page.mouse.up();
    }
    await page.keyboard.press('Enter');
    await page.keyboard.press('d');
    await page.mouse.move(box.x + 350, box.y + 352);
    await page.waitForTimeout(100);
    await page.mouse.down();
    await page.mouse.up();
    await page.keyboard.press('Escape');

    const doors = () =>
      page.evaluate(() =>
        (window.__rfEditorDebug!.getShapes() as Array<{ id: string; type: string; parentWallId?: string; positionOnWall?: number }>)
          .filter((s) => s.type === 'opening')
          .map((s) => ({ id: s.id, wall: s.parentWallId, t: s.positionOnWall ?? 0 }))
      );
    const [first] = await doors();
    const mod = process.platform === 'darwin' ? 'Meta' : 'Control';

    await page.evaluate((id) => window.__rfEditorDebug!.execute('selection.duplicate', { ids: [id] }), first.id);
    let now = await doors();
    expect(now.length).toBe(2);
    expect(now[1].wall).toBe(first.wall);
    expect(now[1].t).not.toBeCloseTo(first.t, 2);

    // Keyboard path: click the original door, copy, paste.
    await page.mouse.click(box.x + 350, box.y + 350);
    await page.keyboard.press(`${mod}+c`);
    await page.keyboard.press(`${mod}+v`);
    now = await doors();
    expect(now.length).toBe(3);
    expect(new Set(now.map((d) => d.wall)).size).toBe(1);
  });

  test('measure tool lays down a measurement without creating shapes', async ({ page }) => {
    await openDemoPlanner(page);
    const canvas = page.getByTestId('editor-v2-canvas');
    const box = (await canvas.boundingBox())!;

    const shapeCount = () => page.evaluate(() => window.__rfEditorDebug!.getShapes().length);
    const before = await shapeCount();

    await page.keyboard.press('t');
    await page.mouse.move(box.x + 300, box.y + 300);
    await page.mouse.down();
    await page.mouse.up();
    await page.mouse.move(box.x + 500, box.y + 300);
    await page.mouse.down();
    await page.mouse.up();

    const measurements = await page.evaluate(
      () => window.__rfEditorDebug!.getUi().measurements
    );
    expect(measurements.length).toBe(1);
    expect(await shapeCount()).toBe(before);

    // Switching back to select clears the measurements (ephemeral by design)
    await page.keyboard.press('v');
    expect(
      await page.evaluate(() => window.__rfEditorDebug!.getUi().measurements.length)
    ).toBe(0);
  });

  test('duplicate (Cmd+D) copies the selection and undoes as one step', async ({ page }) => {
    await openDemoPlanner(page);
    const wallsBefore = await countShapes(page, 'wall');
    const canvas = page.getByTestId('editor-v2-canvas');
    const box = (await canvas.boundingBox())!;

    await page.keyboard.press('w');
    await page.mouse.move(box.x + 300, box.y + 300);
    await page.mouse.down();
    await page.mouse.up();
    await page.mouse.move(box.x + 500, box.y + 300);
    await page.mouse.down();
    await page.mouse.up();
    await page.keyboard.press('Enter');

    const wallCount = () => countShapes(page, 'wall');
    // Select-all now grabs the demo's own walls too, so the honest assertion
    // is that duplicating EVERYTHING doubles everything — and that one undo
    // puts all of it back. Both hold whatever the plan started with.
    const total = await wallCount();
    expect(total).toBeGreaterThan(wallsBefore); // the chain was drawn

    await page.keyboard.press('v');
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('ControlOrMeta+d');
    expect(await wallCount()).toBe(total * 2);
    await page.keyboard.press('ControlOrMeta+z');
    expect(await wallCount()).toBe(total);
  });

  test('copy/paste (Cmd+C/V) recreates the selection with fresh ids', async ({ page }) => {
    await openDemoPlanner(page);
    const canvas = page.getByTestId('editor-v2-canvas');
    const box = (await canvas.boundingBox())!;

    await page.keyboard.press('w');
    await page.mouse.move(box.x + 320, box.y + 420);
    await page.mouse.down();
    await page.mouse.up();
    await page.mouse.move(box.x + 520, box.y + 420);
    await page.mouse.down();
    await page.mouse.up();
    await page.keyboard.press('Enter');

    const wallIds = () =>
      page.evaluate(() =>
        window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall').map((s) => s.id)
      );
    const before = await wallIds();

    await page.keyboard.press('v');
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('ControlOrMeta+c');
    await page.keyboard.press('ControlOrMeta+v');

    const after = await wallIds();
    expect(after.length).toBe(before.length * 2);
    expect(new Set(after).size).toBe(after.length);
  });

  test('selection toolbar rotates a wall 90 degrees', async ({ page }) => {
    // On a blank sheet: the example is furnished (23 nov), and a click in its living room selects the sofa.
    await openDemoPlanner(page, { blank: true });
    const canvas = page.getByTestId('editor-v2-canvas');
    const box = (await canvas.boundingBox())!;

    // One horizontal wall
    await page.keyboard.press('w');
    await page.mouse.move(box.x + 300, box.y + 350);
    await page.mouse.down();
    await page.mouse.up();
    await page.mouse.move(box.x + 500, box.y + 350);
    await page.mouse.down();
    await page.mouse.up();
    await page.keyboard.press('Enter');

    // Select it → floating toolbar appears → rotate
    await page.keyboard.press('v');
    await page.mouse.click(box.x + 400, box.y + 350);
    await expect(page.getByTestId('selection-toolbar')).toBeVisible();
    await openSelectionMore(page, 'more');
    await page.getByTestId('selection-more-menu').getByText('Rotera 90°').click();

    const wall = await page.evaluate(() => {
      const walls = window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall');
      return walls[walls.length - 1].coordinates as { x1: number; y1: number; x2: number; y2: number };
    });
    // Horizontal → vertical
    expect(Math.abs(wall.x1 - wall.x2)).toBeLessThan(1);
    expect(Math.abs(wall.y1 - wall.y2)).toBeGreaterThan(100);
  });

  test('opening width edits from the selection toolbar and shows corner distances', async ({ page }) => {
    await openDemoPlanner(page, { blank: true });
    const canvas = page.getByTestId('editor-v2-canvas');
    const box = (await canvas.boundingBox())!;

    // Wall + door in the middle
    await page.keyboard.press('w');
    await page.mouse.move(box.x + 300, box.y + 350);
    await page.mouse.down();
    await page.mouse.up();
    await page.mouse.move(box.x + 800, box.y + 350);
    await page.mouse.down();
    await page.mouse.up();
    await page.keyboard.press('Enter');
    await page.keyboard.press('d');
    await page.mouse.move(box.x + 550, box.y + 352);
    await page.waitForTimeout(100);
    // Aiming shows the corner-distance readout
    const aimGuides = await page.evaluate(
      () => window.__rfEditorDebug!.getUi().snapGuides.filter((g) => g.distanceLabel).length
    );
    expect(aimGuides).toBe(2);
    await page.mouse.down();
    await page.mouse.up();

    // Select the door → width input appears → set 1200 mm
    await page.keyboard.press('v');
    await page.mouse.click(box.x + 550, box.y + 350);
    const input = page.getByTestId('selection-toolbar').locator('input[type="number"]');
    await expect(input).toBeVisible();
    await input.fill('1200');
    await input.press('Enter');

    const width = await page.evaluate(
      () =>
        (window.__rfEditorDebug!.getShapes().find((s) => s.type === 'opening') as {
          metadata?: { widthMM?: number };
        })?.metadata?.widthMM
    );
    expect(width).toBe(1200);
  });

  test('moving wall and opening together moves the opening once, with synced coordinates', async ({ page }) => {
    // Regression: when an opening AND its host wall were both selected, the
    // opening both slid along the wall and rode the wall's translation —
    // moving double. It must ride along only.
    await openDemoPlanner(page);
    const canvas = page.getByTestId('editor-v2-canvas');
    const box = (await canvas.boundingBox())!;

    await page.keyboard.press('w');
    await page.mouse.move(box.x + 300, box.y + 350);
    await page.mouse.down();
    await page.mouse.up();
    await page.mouse.move(box.x + 800, box.y + 350);
    await page.mouse.down();
    await page.mouse.up();
    await page.keyboard.press('Enter');
    await page.keyboard.press('d');
    await page.mouse.move(box.x + 550, box.y + 352);
    await page.waitForTimeout(100);
    await page.mouse.down();
    await page.mouse.up();

    const doorState = () =>
      page.evaluate(() => {
        const d = window.__rfEditorDebug!.getShapes().find((s) => s.type === 'opening') as {
          positionOnWall?: number;
          coordinates: { x1: number };
        };
        return { pos: d.positionOnWall, x1: d.coordinates.x1 };
      });
    const before = await doorState();
    // The executor sync writes real derived coordinates (elevation reads them)
    expect(before.x1).toBeGreaterThan(0);

    // Select everything and nudge right (Shift = 100 mm = 10 world units)
    await page.keyboard.press('v');
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('Shift+ArrowRight');
    const after = await doorState();
    expect(after.pos).toBeCloseTo(before.pos!, 5);
    expect(after.x1 - before.x1).toBeCloseTo(10, 1);
  });

  test('clicking a dimension label and typing a new length moves the wall', async ({ page }) => {
    await openDemoPlanner(page, { blank: true });
    const canvas = page.getByTestId('editor-v2-canvas');
    const box = (await canvas.boundingBox())!;

    // One horizontal wall 300→600 (3000 mm)
    await page.keyboard.press('w');
    await page.mouse.move(box.x + 300, box.y + 300);
    await page.mouse.down();
    await page.mouse.up();
    await page.mouse.move(box.x + 600, box.y + 300);
    await page.mouse.down();
    await page.mouse.up();
    await page.keyboard.press('Enter');

    // Click the label beside the wall midpoint → inline editor opens.
    await page.keyboard.press('v');
    const label = await dimNear(page, 450, 300);
    await page.mouse.click(box.x + label.x, box.y + label.y);
    const input = page.getByTestId('wall-length-input');
    await expect(input).toBeVisible();
    await expect(input).toHaveValue('3000');
    await input.fill('4000');
    await input.press('Enter');

    const length = await page.evaluate(() => {
      const w = window.__rfEditorDebug!.getShapes().find((s) => s.type === 'wall')!;
      const c = w.coordinates as { x1: number; y1: number; x2: number; y2: number };
      return Math.round(Math.hypot(c.x2 - c.x1, c.y2 - c.y1) * 10);
    });
    expect(length).toBe(4000);
  });

  test('a room keeps its corners: typed length and wall drag (user test F11/F27)', async ({ page }) => {
    await openDemoPlanner(page, { blank: true });
    const canvas = page.getByTestId('editor-v2-canvas');
    const box = (await canvas.boundingBox())!;
    const roomsBefore = await shapeIds(page, 'room');
    const click = async (x: number, y: number) => {
      await page.mouse.move(box.x + x, box.y + y);
      await page.mouse.down();
      await page.mouse.up();
      await page.waitForTimeout(60);
    };
    await page.keyboard.press('w');
    await click(300, 200);
    await click(700, 200);
    await click(700, 500);
    await click(300, 500);
    await click(300, 200);
    const naming = page.getByRole('dialog');
    await expect(naming).toBeVisible({ timeout: 5000 });
    await naming.getByRole('button', { name: /behåll/i }).click();
    await expect(naming).not.toBeVisible();

    const room = async () =>
      page.evaluate((before) => {
        const shapes = window.__rfEditorDebug!.getShapes() as Array<{ id: string; type: string; area?: number; coordinates?: unknown }>;
        const r = shapes.find((s) => s.type === 'room' && !before.includes(s.id))!;
        const pts = (r.coordinates as { points: { x: number; y: number }[] }).points;
        const xs = pts.map((p) => Math.round(p.x * 10));
        const ys = pts.map((p) => Math.round(p.y * 10));
        return { area: r.area!, corners: pts.length, w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
      }, roomsBefore);

    // Type 3000 on the top wall (4000): the far wall is pushed, the room stays a rectangle.
    // The figure is read from the room, so 3000 is the room's inside (21 okt).
    await page.keyboard.press('v');
    const label = await dimNear(page, 500, 200);
    await page.mouse.click(box.x + label.x, box.y + label.y);
    const input = page.getByTestId('wall-length-input');
    await expect(input).toBeVisible();
    await input.fill('3000');
    await input.press('Enter');
    // The room is measured to the walls' inner faces.
    const t = await page.evaluate(() =>
      (window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall').pop() as { thicknessMM?: number }).thicknessMM ?? 0
    );
    let r = await room();
    expect(r.corners).toBe(4);
    expect(r.w).toBe(3000);
    expect(r.h).toBe(3000 - t);

    // Drag the bottom wall 50 px down: side walls stretch, the room grows 500 deeper.
    await page.mouse.move(box.x + 450, box.y + 500);
    await page.mouse.down();
    await page.mouse.move(box.x + 470, box.y + 525, { steps: 5 });
    await page.mouse.move(box.x + 470, box.y + 550, { steps: 5 });
    await page.mouse.up();
    r = await room();
    expect(r.corners).toBe(4);
    expect(r.w).toBe(3000);
    expect(r.h).toBe(3500 - t);
  });

  test('a dragged corner straightens off-grid walls (import drift)', async ({ page }) => {
    await openDemoPlanner(page, { blank: true });
    const canvas = page.getByTestId('editor-v2-canvas');
    const box = (await canvas.boundingBox())!;
    const isMac = process.platform === 'darwin';
    const mod = isMac ? 'Meta' : 'Control';
    // Draw an L with snapping off (Cmd/Ctrl held), so the ends sit off the grid like an import.
    await page.keyboard.press('w');
    await page.keyboard.down(mod);
    for (const [x, y] of [[303, 207], [707, 203], [704, 503]] as const) {
      await page.mouse.move(box.x + x, box.y + y);
      await page.mouse.down();
      await page.mouse.up();
      await page.waitForTimeout(60);
    }
    await page.keyboard.up(mod);
    await page.keyboard.press('Enter');

    const walls = async () =>
      page.evaluate(() =>
        (window.__rfEditorDebug!.getShapes() as Array<{ type: string; coordinates: { x1: number; y1: number; x2: number; y2: number } }>)
          .filter((s) => s.type === 'wall')
          .slice(-2)
          .map((s) => s.coordinates)
      );
    const [top, side] = await walls();
    // Select the top wall so its corner handles show, then drag the shared corner a little.
    await page.keyboard.press('v');
    await page.mouse.click(box.x + 500, box.y + (top.y1 + top.y2) / 2);
    await page.mouse.move(box.x + top.x2, box.y + top.y2);
    await page.mouse.down();
    await page.mouse.move(box.x + top.x2 + 6, box.y + top.y2 + 4, { steps: 4 });
    await page.mouse.move(box.x + top.x2 + 10, box.y + top.y2 + 6, { steps: 4 });
    await page.mouse.up();

    const [t2, s2] = await walls();
    // Both walls are straight again: the top runs level, the side runs plumb.
    expect(Math.abs(t2.y2 - t2.y1)).toBeLessThan(0.01);
    expect(Math.abs(s2.x2 - s2.x1)).toBeLessThan(0.01);
    expect(t2.y1).toBeCloseTo(top.y1, 2);
    expect(s2.x2).toBeCloseTo(side.x2, 2);
  });

  test('fast drawing of separate wall chains commits every chain', async ({ page }) => {
    // Regression: Konva synthesizes a dblclick across a finished chain (the
    // Enter that ended it), which used to swallow the next chain's first
    // vertex when drawing quickly.
    await openDemoPlanner(page);
    const wallsBefore = await countShapes(page, 'wall');
    const canvas = page.getByTestId('editor-v2-canvas');
    const box = (await canvas.boundingBox())!;
    const click = async (x: number, y: number) => {
      await page.mouse.move(box.x + x, box.y + y);
      await page.mouse.down();
      await page.mouse.up();
    };

    await page.keyboard.press('w');
    await click(300, 300);
    await click(400, 300);
    await page.keyboard.press('Enter');
    await click(500, 360);
    await click(600, 360);
    await page.keyboard.press('Enter');
    await click(700, 420);
    await click(800, 420);
    await page.keyboard.press('Enter');

    // Three chains of one segment each — counted as a delta over the demo's
    // own walls, so this pins the editor and not the seed data. A chain that
    // ends a doorway from a demo wall may part a room with a boundary (a wall
    // of its own kind, 20 okt): that is no chain, so it is not counted.
    const drawnWalls = () =>
      page.evaluate(() => (window.__rfEditorDebug?.getShapes() ?? []).filter((s) => s.type === 'wall' && s.metadata?.wallKind !== 'boundary').length);
    expect((await drawnWalls()) - wallsBefore).toBe(3);
  });

  test('library object: place with wall snap + auto-rotate, slide, release, R-rotate', async ({ page }) => {
    await openDemoPlanner(page, { blank: true });
    const canvas = page.getByTestId('editor-v2-canvas');
    const box = (await canvas.boundingBox())!;

    // Wall to host the toilet
    await page.keyboard.press('w');
    await page.mouse.move(box.x + 300, box.y + 300);
    await page.mouse.down();
    await page.mouse.up();
    await page.mouse.move(box.x + 900, box.y + 300);
    await page.mouse.down();
    await page.mouse.up();
    await page.keyboard.press('Enter');
    await page.keyboard.press('v');

    // Pick "Toalett" from the object library panel (v2 rail slot)
    await page.getByTestId('tool-objects').click();
    await page.getByRole('button', { name: /Badrum & VVS/ }).click();
    await page.locator('button[title="Toalett"]').click();

    // Aim near the wall → placed snapped + auto-rotated flush
    await page.mouse.move(box.x + 550, box.y + 345);
    await page.waitForTimeout(150);
    await page.mouse.down();
    await page.mouse.up();

    const objState = () =>
      page.evaluate(() => {
        const o = window.__rfEditorDebug!.getShapes().find(
          (s) => (s as { metadata?: { isUnifiedObject?: boolean } }).metadata?.isUnifiedObject
        ) as unknown as {
          rotation?: number;
          metadata: { placementX: number; placementY: number };
          wallRelative?: { distanceFromWallStart: number; width: number };
        };
        return o && {
          rot: o.rotation ?? 0,
          y: o.metadata.placementY,
          attached: !!o.wallRelative,
          dist: o.wallRelative?.distanceFromWallStart,
          wrWidth: o.wallRelative?.width,
        };
      });

    const placed = await objState();
    expect(placed.attached).toBe(true);
    expect(placed.rot).toBe(0);
    // wallRelative is stored in mm: (550-300)=250 world = 2500 mm minus half width 185
    expect(placed.dist).toBeCloseTo(2315, 0);
    expect(placed.wrWidth).toBe(370);

    // Slide along the wall: drag right — stays flush (same y), dist grows
    await page.mouse.move(box.x + 550, box.y + placed.y);
    await page.mouse.down();
    await page.mouse.move(box.x + 650, box.y + placed.y + 5);
    await page.mouse.up();
    const slid = await objState();
    expect(slid.attached).toBe(true);
    expect(slid.y).toBeCloseTo(placed.y, 1);
    expect(slid.dist!).toBeGreaterThan(placed.dist!);

    // R rotates 90° in place and releases the wall hosting
    await page.keyboard.press('r');
    const rotated = await objState();
    expect(rotated.rot).toBe(90);
    expect(rotated.attached).toBe(false);
  });

  test('undo and redo work as single steps', async ({ page }) => {
    await openDemoPlanner(page);
    const canvas = page.getByTestId('editor-v2-canvas');
    const box = (await canvas.boundingBox())!;

    await page.keyboard.press('w');
    await page.mouse.move(box.x + 300, box.y + 400);
    await page.mouse.down();
    await page.mouse.up();
    await page.mouse.move(box.x + 500, box.y + 400);
    await page.mouse.down();
    await page.mouse.up();
    await page.keyboard.press('Enter');

    const count = () =>
      page.evaluate(() => window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall').length);

    const drawn = await count();
    await page.keyboard.press('ControlOrMeta+z');
    expect(await count()).toBe(drawn - 1);
    await page.keyboard.press('ControlOrMeta+Shift+z');
    expect(await count()).toBe(drawn);
  });

  test('v2 top bar names the three views and the zoom cluster zooms', async ({ page }) => {
    await openDemoPlanner(page);

    // Segment control: Plan · Vägg · 3D, the trade's words (Carl 2026-10-21).
    await expect(page.getByTestId('view-switch')).toContainText('Plan');
    await page.getByTestId('view-switch').click();
    await expect(page.getByTestId('view-wall')).toBeVisible();
    await expect(page.getByTestId('view-3d')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: '2D', exact: true })).toHaveCount(0);

    const cluster = page.getByTestId('zoom-cluster');
    await expect(cluster).toBeVisible();
    const pct = async () => parseInt((await cluster.textContent())!.match(/(\d+)%/)![1], 10);
    const before = await pct();
    await cluster.locator('button').first().click(); // −
    expect(await pct()).toBeLessThan(before);
    await cluster.locator('button').last().click(); // +
    expect(await pct()).toBe(before);
  });

  test('selecting a wall offers "Väggvy" and opens elevation with breadcrumb', async ({ page }) => {
    await openDemoPlanner(page, { blank: true });
    const canvas = page.getByTestId('editor-v2-canvas');
    const box = (await canvas.boundingBox())!;
    const click = async (x: number, y: number) => {
      await page.mouse.move(box.x + x, box.y + y);
      await page.mouse.down();
      await page.mouse.up();
    };

    // Closed loop → auto-room
    await page.keyboard.press('w');
    await click(300, 300);
    await click(600, 300);
    await click(600, 500);
    await click(300, 500);
    await click(300, 300);

    // Select the bottom wall → wall-view button appears in the selection toolbar
    await page.keyboard.press('v');
    await click(450, 500);
    const wallViewBtn = page.getByTestId('show-wall-view');
    await expect(wallViewBtn).toBeVisible();
    await wallViewBtn.click();

    // Elevation opens directly (no room picker) with the wall counter breadcrumb
    await expect(page.getByText(/Vägg \d+ av 4/)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Välj rum för väggvy' })).toHaveCount(0);

    // v2 shell: compact left rail replaces the amber placement strip
    await expect(page.getByTestId('editor-v2-toolbar')).toBeVisible();
    await expect(page.locator('.bg-amber-50')).toHaveCount(0);

    // Breadcrumb back returns to the floor plan. The plan PICKER carries the
    // same label, so take the breadcrumb's copy (rendered after the picker)
    // rather than hoping for a single match.
    await page.getByRole('button', { name: 'Planritning' }).last().click();
    await expect(page.getByTestId('editor-v2-canvas')).toBeVisible();
  });

  test('object placed inside a linked room gets the room id stamped (E3 mirror)', async ({ page }) => {
    await openDemoPlanner(page, { blank: true });
    const canvas = page.getByTestId('editor-v2-canvas');
    const box = (await canvas.boundingBox())!;
    const click = async (x: number, y: number) => {
      await page.mouse.move(box.x + x, box.y + y);
      await page.mouse.down();
      await page.mouse.up();
    };

    // Closed loop → auto-room, then link it to the existing project room "Hall"
    await page.keyboard.press('w');
    await click(300, 300);
    await click(600, 300);
    await click(600, 500);
    await click(300, 500);
    await click(300, 300);
    await page.keyboard.press('v');
    await page.mouse.dblclick(box.x + 450, box.y + 400);
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    // Wait for the project-rooms section (async fetch) so we hit the LINK
    // button, not the identically named "Vanliga rum" preset.
    await expect(dialog.getByText('Projektets rum')).toBeVisible();
    // One click on the project room links it and closes (beslut 27 okt).
    await dialog.getByRole('button', { name: 'Hall', exact: true }).first().click();
    await expect(dialog).not.toBeVisible();
    // The link stamps roomId asynchronously after the dialog closes.
    await page.waitForFunction(() =>
      window.__rfEditorDebug!.getShapes().some((s) => s.type === 'room' && (s as { roomId?: string }).roomId)
    );

    // Place an electrical object inside the room via the rail's object panel
    await page.getByTestId('tool-objects').click();
    // The panel opens on the shelf for the viewer's role (a guest: furniture),
    // so find the outlet by name rather than assuming Electrical is open.
    await page.getByPlaceholder(/Sök objekt|Search objects/).fill('Enkeluttag');
    await page.getByRole('button', { name: /Enkeluttag/ }).first().click();
    await page.mouse.move(box.x + 450, box.y + 400);
    await page.mouse.down();
    await page.mouse.up();

    const placed = await page.evaluate(() => {
      const obj = window.__rfEditorDebug!
        .getShapes()
        .find((s) => (s as { metadata?: { isUnifiedObject?: boolean } }).metadata?.isUnifiedObject) as
        | { roomId?: string; name?: string }
        | undefined;
      const room = window.__rfEditorDebug!.getShapes().find((s) => s.type === 'room') as
        | { roomId?: string }
        | undefined;
      return { objRoomId: obj?.roomId ?? null, roomRoomId: room?.roomId ?? null };
    });
    expect(placed.roomRoomId).toBeTruthy();
    expect(placed.objRoomId).toBe(placed.roomRoomId);
  });

  test('drag-and-drop from the object panel places a wall-snapped object', async ({ page }) => {
    await openDemoPlanner(page, { blank: true });
    const canvas = page.getByTestId('editor-v2-canvas');
    const box = (await canvas.boundingBox())!;
    const click = async (x: number, y: number) => {
      await page.mouse.move(box.x + x, box.y + y);
      await page.mouse.down();
      await page.mouse.up();
    };

    await page.keyboard.press('w');
    await click(300, 300);
    await click(600, 300);
    await click(600, 500);
    await click(300, 500);
    await click(300, 300);
    await page.keyboard.press('Escape');

    const result = await page.evaluate(() => {
      const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
      const rect = container.getBoundingClientRect();
      const dt = new DataTransfer();
      dt.setData('application/x-renofine-object', 'plumbing_toilet');
      const mk = (type: string, x: number, y: number) =>
        new DragEvent(type, {
          bubbles: true,
          cancelable: true,
          clientX: rect.left + x,
          clientY: rect.top + y,
          dataTransfer: dt,
        });
      container.dispatchEvent(mk('dragover', 450, 490));
      container.dispatchEvent(mk('drop', 450, 490));
      const objs = window
        .__rfEditorDebug!.getShapes()
        .filter((s) => (s as { metadata?: { isUnifiedObject?: boolean } }).metadata?.isUnifiedObject) as Array<{
        name?: string;
        wallRelative?: unknown;
      }>;
      const dropped = objs[objs.length - 1];
      return { count: objs.length, name: dropped?.name, wallAttached: !!dropped?.wallRelative };
    });
    expect(result.count).toBe(1);
    expect(result.name).toBe('Toalett');
    expect(result.wallAttached).toBe(true);
  });

  test('custom DIY object: place, rename and set real dimensions', async ({ page }) => {
    await openDemoPlanner(page);

    // Drop a custom box on the empty canvas
    await page.evaluate(() => {
      const container = document.querySelector('[data-testid="editor-v2-canvas"]')!;
      const rect = container.getBoundingClientRect();
      const dt = new DataTransfer();
      dt.setData('application/x-renofine-object', 'custom_box');
      const mk = (type: string) =>
        new DragEvent(type, {
          bubbles: true,
          cancelable: true,
          clientX: rect.left + 500,
          clientY: rect.top + 400,
          dataTransfer: dt,
        });
      container.dispatchEvent(mk('dragover'));
      container.dispatchEvent(mk('drop'));
    });

    // Selection toolbar shows name + dimension inputs for the custom object
    const toolbar = page.getByTestId('selection-toolbar');
    await expect(toolbar).toBeVisible();
    const inputs = toolbar.locator('input');
    await inputs.nth(0).fill('Platsbyggd bänk');
    await inputs.nth(0).press('Enter');
    await inputs.nth(1).fill('2400');
    await inputs.nth(1).press('Enter');

    const custom = await page.evaluate(() => {
      const s = window.__rfEditorDebug!
        .getShapes()
        .find(
          (sh) =>
            (sh as { metadata?: { unifiedObjectId?: string } }).metadata?.unifiedObjectId ===
            'custom_box'
        ) as { name?: string; metadata?: { customWidthMM?: number; customDepthMM?: number } };
      return { name: s?.name, w: s?.metadata?.customWidthMM, d: s?.metadata?.customDepthMM };
    });
    expect(custom.name).toBe('Platsbyggd bänk');
    expect(custom.w).toBe(2400);
    expect(custom.d).toBe(300); // a new Skiva is 600 × 300 × 19 since 8 dec; only the width was typed
  });

  test('opening can be placed directly in the wall view at the clicked position', async ({ page }) => {
    await openDemoPlanner(page, { blank: true });
    const canvas = page.getByTestId('editor-v2-canvas');
    const box = (await canvas.boundingBox())!;
    const click = async (x: number, y: number) => {
      await page.mouse.move(box.x + x, box.y + y);
      await page.mouse.down();
      await page.mouse.up();
    };

    // Room, then into the wall view via the selected top wall
    await page.keyboard.press('w');
    await click(300, 300);
    await click(600, 300);
    await click(600, 500);
    await click(300, 500);
    await click(300, 300);
    // Dismiss the naming dialog if it opened for the new auto-room
    const dialog = page.getByRole('dialog');
    // isVisible() looks once and ignores a timeout: wait for the dialog instead (feedback: isvisible-never-waits).
    if (await dialog.waitFor({ state: 'visible', timeout: 1500 }).then(() => true, () => false)) {
      // The naming card has no Avbryt: name the room and save, as the other specs do.
      await dialog.getByPlaceholder(/Vardagsrum/).fill('Rum');
      await dialog.getByRole('button', { name: 'Spara' }).click();
    }
    await page.keyboard.press('v');
    await click(450, 300);
    await page.getByTestId('show-wall-view').click();
    await expect(page.getByText(/Vägg \d+ av 4/)).toBeVisible();

    // Arm the door tool from the elevation rail and click mid-wall
    await page.getByTestId('tool-opening').click();
    await page.getByRole('button', { name: 'Dörr', exact: true }).click();
    const elevCanvas = page.locator('[data-elevation-objects] .konvajs-content canvas').last();
    const eb = (await elevCanvas.boundingBox())!;
    await elevCanvas.click({ position: { x: eb.width / 2, y: eb.height / 2 } });

    // Back on the floor plan the opening exists mid-wall on a real wall
    await page.getByRole('button', { name: 'Planritning' }).last().click();
    await expect(page.getByTestId('editor-v2-canvas')).toBeVisible();
    const opening = await page.evaluate(() => {
      const o = window.__rfEditorDebug!
        .getShapes()
        .find((s) => s.type === 'opening') as
        | { openingKind?: string; parentWallId?: string; positionOnWall?: number }
        | undefined;
      return { kind: o?.openingKind, hasWall: !!o?.parentWallId, t: o?.positionOnWall };
    });
    expect(opening.kind).toBe('door');
    expect(opening.hasWall).toBe(true);
    expect(opening.t!).toBeGreaterThan(0.3);
    expect(opening.t!).toBeLessThan(0.7);
  });

  test('wall view: text note placement and per-wall surface instruction', async ({ page }) => {
    await openDemoPlanner(page, { blank: true });
    const canvas = page.getByTestId('editor-v2-canvas');
    const box = (await canvas.boundingBox())!;
    const click = async (x: number, y: number) => {
      await page.mouse.move(box.x + x, box.y + y);
      await page.mouse.down();
      await page.mouse.up();
    };

    await page.keyboard.press('w');
    await click(300, 300);
    await click(600, 300);
    await click(600, 500);
    await click(300, 500);
    await click(300, 300);
    const dialog = page.getByRole('dialog');
    // isVisible() looks once and ignores a timeout: wait for the dialog instead (feedback: isvisible-never-waits).
    if (await dialog.waitFor({ state: 'visible', timeout: 1500 }).then(() => true, () => false)) {
      // The naming card has no Avbryt: name the room and save, as the other specs do.
      await dialog.getByPlaceholder(/Vardagsrum/).fill('Rum');
      await dialog.getByRole('button', { name: 'Spara' }).click();
    }
    await page.keyboard.press('v');
    await click(450, 300);
    await page.getByTestId('show-wall-view').click();
    await expect(page.getByText(/Vägg \d+ av 4/)).toBeVisible();

    // Text note: arm, click the wall, type, Enter
    await page.getByTestId('tool-text').click();
    const elevCanvas = page.locator('[data-elevation-objects] .konvajs-content canvas').last();
    const eb = (await elevCanvas.boundingBox())!;
    await elevCanvas.click({ position: { x: eb.width * 0.5, y: eb.height * 0.4 } });
    const noteInput = page.getByPlaceholder('Skriv anteckningen…');
    await expect(noteInput).toBeVisible();
    await noteInput.fill('Spotlights 3 st');
    await noteInput.press('Enter');

    // Surface instruction: open the chip, set material, blur commits
    await page.getByTestId('wall-surface-chip').click();
    await page.getByTestId('row-wall-construction-toggle').click();
    const materialInput = page.getByPlaceholder('Gips, betong…');
    await materialInput.fill('Gips');
    await materialInput.blur();
    await expect(page.getByTestId('wall-surface-chip')).toContainText('Gips');

    // Back on the plan: the note exists wall-anchored and stays out of the floor view
    await page.getByRole('button', { name: 'Planritning' }).last().click();
    await expect(page.getByTestId('editor-v2-canvas')).toBeVisible();
    const result = await page.evaluate(() => {
      const shapes = window.__rfEditorDebug!.getShapes();
      const note = shapes.find(
        (s) => s.type === 'text' && (s as { shapeViewMode?: string }).shapeViewMode === 'elevation'
      ) as { text?: string; wallRelative?: { wallId?: string } } | undefined;
      const wall = shapes.find(
        (s) => s.id === note?.wallRelative?.wallId
      ) as { material?: string } | undefined;
      return { noteText: note?.text, anchored: !!note?.wallRelative?.wallId, wallMaterial: wall?.material };
    });
    expect(result.noteText).toBe('Spotlights 3 st');
    expect(result.anchored).toBe(true);
    expect(result.wallMaterial).toBe('Gips');
  });

  test('floor finish pattern renders from shape data and toggles in view settings', async ({ page }) => {
    await openDemoPlanner(page);
    // The demo has rooms of its own, so no walls are drawn here: a drawn loop
    // used to raise one naming dialog per new room, late and on top of the
    // view settings (flake 21 okt).
    await expect(page.getByTestId('editor-v2-canvas')).toBeVisible();

    // Stamp a floor finish (what room enrichment resolves from floor_spec)
    const stamped = await page.evaluate(() => {
      const dbg = window.__rfEditorDebug! as unknown as {
        getShapes: () => Array<{ id: string; type: string; surfacePattern?: string }>;
        execute: (name: string, params: unknown) => unknown;
      };
      const room = dbg.getShapes().find((s) => s.type === 'room')!;
      dbg.execute('shape.update', {
        id: room.id,
        updates: { surfaceTint: '#d8b98a', surfaceLabel: 'Ekparkett', surfacePattern: 'herringbone' },
      });
      return dbg.getShapes().find((s) => s.type === 'room')!.surfacePattern;
    });
    expect(stamped).toBe('herringbone');

    // View settings: Golvmönster is a detail under Golv and flips off on its own
    await page.getByTestId('sheet-picker').click();
    await page.getByTestId('plan-layer-expand-floor').click();
    const patterns = page.getByTestId('plan-layer-detail-floorPatterns');
    await patterns.click();
    await expect(patterns).toHaveAttribute('aria-checked', 'false');
    await expect(page.getByTestId('plan-layer-group-floor')).toHaveAttribute('aria-checked', 'mixed');

    // A half group's tick hides the rest first; the next click brings the whole floor back
    await page.getByTestId('plan-layer-group-floor').click();
    await expect(page.getByTestId('plan-layer-group-floor')).toHaveAttribute('aria-checked', 'false');
    await page.getByTestId('plan-layer-group-floor').click();
    await expect(patterns).toHaveAttribute('aria-checked', 'true');
  });

  test('object colour code from Objektdetaljer lands in metadata as the finish line', async ({ page }) => {
    await openDemoPlanner(page);
    const canvas = page.getByTestId('editor-v2-canvas');
    const box = (await canvas.boundingBox())!;

    // Place a toilet free-standing
    await page.getByTestId('tool-objects').click();
    await page.getByRole('button', { name: /Badrum & VVS/ }).click();
    await page.locator('button[title="Toalett"]').click();
    await page.mouse.move(box.x + 500, box.y + 400);
    await page.waitForTimeout(150);
    await page.mouse.down();
    await page.mouse.up();

    // Open Objektdetaljer → the colour code goes in its paint picker and is
    // written back as the one-line finish the wall view and worker view read.
    // Where the toilet stands: the spot is one of the demo's dining chairs, and a thing is never set down in another
    // (nattvandraren 18 dec), so it stands clear of the chair, where the ghost showed it.
    const at = await page.evaluate(() => {
      const d = window.__rfEditorDebug!;
      const o = d.getShapes().find((s) => {
        const m = (s as { metadata?: { isUnifiedObject?: boolean; demoFixture?: string } }).metadata;
        return m?.isUnifiedObject && !m.demoFixture;
      }) as unknown as { metadata: { placementX: number; placementY: number } };
      const v = d.getView();
      return { x: o.metadata.placementX * v.zoom + v.panX, y: o.metadata.placementY * v.zoom + v.panY };
    });
    await page.keyboard.press('v');
    await page.mouse.dblclick(box.x + at.x, box.y + at.y);
    await expect(page.getByTestId('object-details-panel')).toBeVisible();
    await page.getByTestId('row-object-look-toggle').click();
    const finishInput = page.getByTestId('object-details-panel').getByLabel('Kulörkod');
    await finishInput.fill('ncs s 3005-g80y');
    await finishInput.press('Enter');

    const finishOf = () =>
      page.evaluate(() => {
        // The toilet this test placed, not one of the demo's own (its kitchen and bath have objects).
        const o = window.__rfEditorDebug!.getShapes().find((s) => {
          const m = (s as { metadata?: { isUnifiedObject?: boolean; demoFixture?: string } }).metadata;
          return m?.isUnifiedObject && !m.demoFixture;
        }) as unknown as { metadata?: { finishColor?: string } };
        return o?.metadata?.finishColor;
      });
    await expect.poll(finishOf).toBe('NCS S 3005-G80Y');

    // View settings: the wall colour-code toggle exists
    await page.keyboard.press('Escape');
    await page.getByTestId('sheet-picker').click();
    await expect(page.locator('#v2-show-finish-labels')).toHaveAttribute('data-state', 'checked');
  });

  test('Mallar-fliken är borta: Spara som mall ligger på det markerades högerklick', async ({ page }) => {
    // Avskalningen 31 okt: the 25 built-in templates repeated Objekt and Öppning; the person's own are
    // the last shelf in Objekt (shown once there is one; placement is unit-tested in ownTemplates.test.ts).
    await openDemoPlanner(page, { blank: true });
    await expect(page.getByRole('button', { name: /Planritning|Floor Plan|Plan 1/i }).first()).toBeVisible({ timeout: 15000 });
    const ids = await page.evaluate(() => {
      const dbg = window.__rfEditorDebug!;
      dbg.placeObject!('base_cabinet', { x: 300, y: 300 });
      dbg.placeObject!('tall_cabinet_oven', { x: 400, y: 300 });
      return dbg.getShapes().filter((s) => (s as { metadata?: { isUnifiedObject?: boolean } }).metadata?.isUnifiedObject).map((s) => s.id);
    });
    expect(ids.length).toBe(2);
    await page.evaluate((ids) => window.__rfEditorDebug!.select!(ids), ids);
    const at = await page.evaluate(() => {
      const v = window.__rfEditorDebug!.getView();
      const r = document.querySelector('[data-testid="editor-v2-canvas"] .konvajs-content')!.getBoundingClientRect();
      return { x: r.left + 300 * v.zoom + v.panX, y: r.top + 300 * v.zoom + v.panY };
    });
    await page.mouse.click(at.x, at.y, { button: 'right' });
    await page.getByTestId('editor-context-menu').getByTestId('context-fold-more').click();
    await page.getByTestId('editor-context-menu').getByTestId('context-save-template').click();
    await expect(page.getByRole('dialog')).toContainText('Spara 2 objekt');
    await expect(page.locator('#template-name')).toBeVisible();
    await page.keyboard.press('Escape');

    await page.getByTestId('tool-objects').click();
    await expect(page.getByPlaceholder('Sök objekt...')).toBeVisible();
    await expect(page.getByTestId('objects-tab-templates')).toHaveCount(0);
  });

  test('subtab=floorplan survives a reload (deep-link round trip)', async ({ page }) => {
    await openDemoPlanner(page);
    // The mirror effect should have written the restorable location
    await expect(page).toHaveURL(/tab=spaceplanner/);
    await expect(page).toHaveURL(/subtab=floorplan/);

    // Hard reload on the same URL → straight back into the drawing view,
    // no manual navigation to Planer needed (was: landed in Rumshantering)
    await page.reload();
    await expect(page.getByTestId('editor-v2-canvas')).toBeVisible({ timeout: 15000 });
    await expect(page).toHaveURL(/subtab=floorplan/);
  });

  test('v2 Lager filters placed objects by work type', async ({ page }) => {
    await openDemoPlanner(page);
    const canvas = page.getByTestId('editor-v2-canvas');
    const box = (await canvas.boundingBox())!;

    // Place a plumbing object so a work-type category is present on the canvas
    await page.getByTestId('tool-objects').click();
    await page.getByRole('button', { name: /Badrum & VVS/ }).click();
    await page.locator('button[title="Toalett"]').click();
    await page.mouse.move(box.x + 500, box.y + 400);
    await page.waitForTimeout(150);
    await page.mouse.down();
    await page.mouse.up();
    await page.keyboard.press('v');
    await page.keyboard.press('Escape');

    // Visa's group "Inredning" (fixed furnishing takes the plumbing) hides it
    await page.getByTestId('sheet-picker').click();
    const toggle = page.getByTestId('plan-layer-group-furnishing');
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
  });

  test('free shapes: draw, group into one named object, then ungroup', async ({ page }) => {
    // Blank: select-all would take the demo's own furniture into the group.
    await openDemoPlanner(page, { blank: true });
    const canvas = page.getByTestId('editor-v2-canvas');
    const box = (await canvas.boundingBox())!;
    const dragRect = async (x1: number, y1: number, x2: number, y2: number) => {
      await page.mouse.move(box.x + x1, box.y + y1);
      await page.mouse.down();
      await page.mouse.move(box.x + x2, box.y + y2);
      await page.mouse.up();
    };

    // Former flyout → rectangle tool, draw two rectangles
    await page.getByTestId('tool-shapes').click();
    await page.getByTestId('tool-shape-rectangle').click();
    await dragRect(300, 300, 420, 400);
    await dragRect(460, 300, 580, 400);

    const rectCount = () =>
      page.evaluate(
        () => window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'rectangle').length
      );
    expect(await rectCount()).toBe(2);

    // Select both → floating toolbar → Gruppera
    await page.keyboard.press('v');
    await page.keyboard.press('ControlOrMeta+a');
    await expect(page.getByTestId('selection-toolbar')).toBeVisible();
    await page.getByTestId('group-shapes').click();

    const grouped = await page.evaluate(() => {
      const rects = window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'rectangle') as Array<{
        groupId?: string;
        isGroupLeader?: boolean;
        name?: string;
        templateInfo?: { boundsWidth?: number };
      }>;
      return {
        count: rects.length,
        oneGroup: new Set(rects.map((r) => r.groupId)).size === 1 && rects.every((r) => r.groupId),
        leaders: rects.filter((r) => r.isGroupLeader).length,
        leaderName: rects.find((r) => r.isGroupLeader)?.name,
        bounds: rects.find((r) => r.isGroupLeader)?.templateInfo?.boundsWidth,
      };
    });
    expect(grouped.oneGroup).toBe(true);
    expect(grouped.leaders).toBe(1);
    expect(grouped.leaderName).toBe('Eget objekt');
    expect(grouped.bounds!).toBeGreaterThan(0);

    // Rename the group via the toolbar name input
    const nameInput = page.getByPlaceholder('Namnge objektet');
    await expect(nameInput).toBeVisible();
    await nameInput.fill('Platsbyggd hylla');
    await nameInput.press('Enter');
    const renamed = await page.evaluate(
      () =>
        (
          window.__rfEditorDebug!.getShapes().find(
            (s) => s.type === 'rectangle' && (s as { isGroupLeader?: boolean }).isGroupLeader
          ) as { name?: string }
        )?.name
    );
    expect(renamed).toBe('Platsbyggd hylla');

    // Clicking one member re-selects the whole group (Figma-style): the group
    // name input only shows for a coherent multi-shape group selection.
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('selection-toolbar')).toHaveCount(0);
    await page.mouse.click(box.x + 360, box.y + 350);
    await expect(page.getByPlaceholder('Namnge objektet')).toBeVisible();

    // Ungroup clears the grouping from every member
    await page.getByTestId('ungroup-shapes').click();
    const afterUngroup = await page.evaluate(() =>
      window.__rfEditorDebug!
        .getShapes()
        .filter((s) => s.type === 'rectangle')
        .some((s) => (s as { groupId?: string }).groupId)
    );
    expect(afterUngroup).toBe(false);
  });

  test('right-click context menu: tools + recent objects + wall actions', async ({ page }) => {
    await openDemoPlanner(page, { blank: true });
    const canvas = page.getByTestId('editor-v2-canvas');
    const box = (await canvas.boundingBox())!;

    // A wall to right-click on later
    await page.keyboard.press('w');
    await page.mouse.move(box.x + 300, box.y + 300);
    await page.mouse.down();
    await page.mouse.up();
    await page.mouse.move(box.x + 700, box.y + 300);
    await page.mouse.down();
    await page.mouse.up();
    await page.keyboard.press('Enter');

    // Place a toilet → lands in the "recent objects" MRU
    await page.getByTestId('tool-objects').click();
    await page.getByRole('button', { name: /Badrum & VVS/ }).click();
    await page.locator('button[title="Toalett"]').click();
    await page.mouse.move(box.x + 500, box.y + 450);
    await page.waitForTimeout(150);
    await page.mouse.down();
    await page.mouse.up();
    await page.keyboard.press('v');
    await page.keyboard.press('Escape');

    // Right-click empty canvas: tools + recent objects
    await page.mouse.click(box.x + 850, box.y + 550, { button: 'right' });
    const menu = page.getByTestId('editor-context-menu');
    await expect(menu).toBeVisible();
    await expect(menu.getByText('Verktyg')).toBeVisible();
    await expect(menu.getByText('Senaste objekt')).toBeVisible();
    await expect(menu.getByText('Toalett')).toBeVisible();

    // Recent object entry arms the object tool with that definition
    await menu.getByText('Toalett').click();
    await expect(menu).toHaveCount(0);
    expect(await page.evaluate(() => window.__rfEditorDebug!.getTool())).toBe('object');
    await page.keyboard.press('Escape');
    await page.keyboard.press('v');

    // Right-click ON the wall: selects it and offers wall actions
    await page.mouse.click(box.x + 350, box.y + 300, { button: 'right' });
    await expect(menu).toBeVisible();
    await expect(menu.getByTestId('menu-remove')).toHaveText(/^Ta bort/);
    // A wall's Rotera is under Mer › (fakta i raden, verb i menyn, 10 dec).
    await menu.getByTestId('context-fold-more').click();
    await expect(menu.getByText('Rotera 90°')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
  });

  test('resize handles: dragging a corner grows the rectangle (B2)', async ({ page }) => {
    await openDemoPlanner(page);
    const canvas = page.getByTestId('editor-v2-canvas');
    const box = (await canvas.boundingBox())!;

    // Draw a rectangle from (300,300) to (430,410)
    await page.getByTestId('tool-shapes').click();
    await page.getByTestId('tool-shape-rectangle').click();
    await page.mouse.move(box.x + 300, box.y + 300);
    await page.mouse.down();
    await page.mouse.move(box.x + 430, box.y + 410);
    await page.mouse.up();

    // Select it deterministically → the resize transformer attaches
    await page.keyboard.press('v');
    const id = await page.evaluate(() => {
      const dbg = window.__rfEditorDebug! as unknown as {
        getShapes: () => Array<{ id: string; type: string; coordinates: { width: number } }>;
        select: (ids: string[]) => void;
      };
      const r = dbg.getShapes().find((s) => s.type === 'rectangle')!;
      dbg.select([r.id]);
      return r.id;
    });
    await page.waitForTimeout(150);

    // Compute the actual bottom-right corner on screen from the shape's world
    // coords + the view transform (grid snap may have moved it off the cursor).
    const bottomRight = await page.evaluate((rid) => {
      const dbg = window.__rfEditorDebug! as unknown as {
        getShapes: () => Array<{ id: string; coordinates: { left: number; top: number; width: number; height: number } }>;
        getView: () => { zoom: number; panX: number; panY: number };
      };
      const c = dbg.getShapes().find((s) => s.id === rid)!.coordinates;
      const v = dbg.getView();
      return {
        x: (c.left + c.width) * v.zoom + v.panX,
        y: (c.top + c.height) * v.zoom + v.panY,
        width: c.width,
      };
    }, id);
    const widthBefore = bottomRight.width;

    // Drag the bottom-right handle outward (real mouse — Konva transformer)
    await page.mouse.move(box.x + bottomRight.x, box.y + bottomRight.y);
    await page.mouse.down();
    await page.mouse.move(box.x + bottomRight.x + 80, box.y + bottomRight.y + 80, { steps: 6 });
    await page.mouse.up();

    const widthAfter = await page.evaluate((rid) => {
      const r = window.__rfEditorDebug!.getShapes().find((s) => s.id === rid) as
        | { coordinates: { width: number } }
        | undefined;
      return r!.coordinates.width;
    }, id);
    expect(widthAfter).toBeGreaterThan(widthBefore);
  });

  test('closeout controls: shape fill colour, z-order, and text bold/size', async ({ page }) => {
    await openDemoPlanner(page, { blank: true });
    const canvas = page.getByTestId('editor-v2-canvas');
    const box = (await canvas.boundingBox())!;

    // Draw a rectangle → select → set fill via the toolbar colour input
    await page.getByTestId('tool-shapes').click();
    await page.getByTestId('tool-shape-rectangle').click();
    await page.mouse.move(box.x + 300, box.y + 300);
    await page.mouse.down();
    await page.mouse.move(box.x + 430, box.y + 410);
    await page.mouse.up();
    await page.keyboard.press('v');
    await page.keyboard.press('ControlOrMeta+a');
    await expect(page.getByTestId('selection-toolbar')).toBeVisible();
    await page.getByTestId('shape-fill').fill('#ff0000');

    const rect = await page.evaluate(() => {
      const r = window.__rfEditorDebug!.getShapes().find((s) => s.type === 'rectangle') as
        | { id: string; color?: string }
        | undefined;
      return { id: r?.id ?? '', color: r?.color };
    });
    expect(rect.color).toBe('#ff0000');

    // Bring to front → highest zIndex among non-room shapes
    const z = await page.evaluate((id) => {
      const dbg = window.__rfEditorDebug! as unknown as {
        execute: (n: string, p: unknown) => void;
        getShapes: () => Array<{ id: string; type: string; zIndex?: number }>;
      };
      dbg.execute('selection.reorder', { ids: [id], mode: 'front' });
      const shapes = dbg.getShapes();
      const mine = shapes.find((s) => s.id === id)!.zIndex ?? 0;
      const maxOther = Math.max(
        -Infinity,
        ...shapes.filter((s) => s.id !== id && s.type !== 'room').map((s) => s.zIndex ?? 0)
      );
      return { mine, maxOther };
    }, rect.id);
    expect(z.mine).toBeGreaterThan(z.maxOther);

    // Add a text shape, select it, toggle bold + set size via the toolbar
    const textId = await page.evaluate(() => {
      const dbg = window.__rfEditorDebug! as unknown as {
        execute: (n: string, p: unknown) => { id: string };
        select: (ids: string[]) => void;
      };
      const s = dbg.execute('shape.add', {
        shape: { type: 'text', text: 'Hej', coordinates: { x: 200, y: 200 }, fontSize: 16 },
      });
      dbg.select([s.id]);
      return s.id;
    });
    await page.getByTestId('text-bold').click();
    const sizeInput = page.getByTestId('text-size');
    await sizeInput.fill('28');
    await sizeInput.press('Enter');

    const text = await page.evaluate((id) => {
      const s = window.__rfEditorDebug!.getShapes().find((sh) => sh.id === id) as
        | { fontSize?: number; textStyle?: { isBold?: boolean } }
        | undefined;
      return { bold: s?.textStyle?.isBold, size: s?.fontSize };
    }, textId);
    expect(text.bold).toBe(true);
    expect(text.size).toBe(28);
  });

  test('trace image: scale to real width + opacity from the selection toolbar', async ({ page }) => {
    await openDemoPlanner(page);
    await page.keyboard.press('v');

    // Add a materialized background image (400×300 world units) and select it
    const id = await page.evaluate(() => {
      const dbg = window.__rfEditorDebug! as unknown as {
        execute: (n: string, p: unknown) => { id: string };
        select: (ids: string[]) => void;
      };
      const shape = dbg.execute('shape.add', {
        shape: {
          type: 'image',
          coordinates: { x: 100, y: 100, width: 400, height: 300 },
          imageUrl: 'data:image/png;base64,iVBORw0KGgo=',
          imageOpacity: 0.5,
        },
      });
      dbg.select([shape.id]);
      return shape.id;
    });

    // Toolbar shows image controls
    await expect(page.getByTestId('selection-toolbar')).toBeVisible();
    await expect(page.getByTestId('image-opacity')).toBeVisible();

    // Scale so the image spans 8 m → width 800 world (mm→world = ÷10), height keeps ratio
    const widthInput = page.getByTestId('image-width');
    await widthInput.fill('8000');
    await widthInput.press('Enter');

    const scaled = await page.evaluate((imgId) => {
      const s = window.__rfEditorDebug!.getShapes().find((sh) => sh.id === imgId) as
        | { coordinates: { width: number; height: number } }
        | undefined;
      return s?.coordinates;
    }, id);
    expect(scaled!.width).toBeCloseTo(800, 1); // 8000 mm ÷ 10
    expect(scaled!.height).toBeCloseTo(600, 1); // 300 × (800/400) — aspect kept

    // Opacity by dragging the slider like a person: the bar must stay up through
    // the drag (it used to hide on gesture start, unmounting the slider mid-drag).
    const slider = page.getByTestId('image-opacity');
    const sb = (await slider.boundingBox())!;
    await page.mouse.move(sb.x + sb.width * 0.4, sb.y + sb.height / 2);
    await page.mouse.down();
    await page.mouse.move(sb.x + sb.width * 0.1, sb.y + sb.height / 2, { steps: 5 });
    await expect(page.getByTestId('selection-toolbar')).toBeVisible();
    await page.mouse.up();
    await expect(page.getByTestId('selection-toolbar')).toBeVisible();
    const op = await page.evaluate(
      (imgId) => window.__rfEditorDebug!.getShapes().find((s) => s.id === imgId) as { imageOpacity?: number } | undefined,
      id
    );
    expect(op!.imageOpacity!).toBeLessThan(0.3);
  });

  test('"Hela väggen" selects every piece of a straight wall split at T-junctions', async ({ page }) => {
    await openDemoPlanner(page);
    await page.keyboard.press('v');
    const ids = await page.evaluate(() => {
      const dbg = window.__rfEditorDebug! as unknown as {
        execute: (n: string, p: unknown) => { id: string };
        select: (ids: string[]) => void;
      };
      const add = (x1: number, y1: number, x2: number, y2: number) =>
        dbg.execute('shape.add', { shape: { type: 'wall', coordinates: { x1, y1, x2, y2 }, thicknessMM: 120, heightMM: 2500 } }).id;
      const run = [add(100, 600, 200, 600), add(200, 600, 350, 600), add(350, 600, 500, 600)];
      add(200, 600, 200, 700); // a wall meeting the run: not part of it
      dbg.select([run[1]]);
      return run;
    });
    await openSelectionMore(page, 'select');
    await page.getByTestId('select-wall-run').click();
    const selection = await page.evaluate(() => window.__rfEditorDebug!.getSelection());
    expect([...selection].sort()).toEqual([...ids].sort());
  });

  test('wall properties: thickness preset + height edit from the selection toolbar', async ({ page }) => {
    await openDemoPlanner(page);
    const canvas = page.getByTestId('editor-v2-canvas');
    const box = (await canvas.boundingBox())!;

    // One horizontal wall
    await page.keyboard.press('w');
    await page.mouse.move(box.x + 300, box.y + 350);
    await page.mouse.down();
    await page.mouse.up();
    await page.mouse.move(box.x + 700, box.y + 350);
    await page.mouse.down();
    await page.mouse.up();
    await page.keyboard.press('Enter');

    // Select it → wall property inputs appear in the floating toolbar
    await page.keyboard.press('v');
    await page.mouse.click(box.x + 500, box.y + 350);
    await expect(page.getByTestId('selection-toolbar')).toBeVisible();

    const thickness = page.getByTestId('wall-thickness');
    const height = page.getByTestId('wall-height');
    // New walls default to 150 mm / 2400 mm
    await expect(thickness).toHaveValue('150');
    await expect(height).toHaveValue('2400');

    // "Yttervägg" preset sets 300 mm (Väggtyp is behind ⋯; the split room's name is asked first)
    await answerNaming(page);
    await openSelectionMore(page);
    await page.getByTestId('wall-preset').click();
    await page.getByRole('menuitem', { name: /Yttervägg/ }).click();
    await expect(thickness).toHaveValue('300');

    // Custom height commit
    await height.fill('2500');
    await height.press('Enter');

    const wall = await page.evaluate(() => {
      const w = window.__rfEditorDebug!.getShapes().filter((s) => s.type === 'wall').pop() as
        | { thicknessMM?: number; heightMM?: number }
        | undefined;
      return { t: w?.thicknessMM, h: w?.heightMM };
    });
    expect(wall.t).toBe(300);
    expect(wall.h).toBe(2500);
  });
});
