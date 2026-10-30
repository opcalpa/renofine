/**
 * Draws the demo's kitchen and bath with the planner's own placement (the palette's wall snap,
 * room and list mirroring) and writes what the editor made to supabase/fixtures/demo-kitchen-bath.json.
 * The demo is seeded from that file (scripts/demo-fixture-sql.mjs), never from hand-written shape
 * SQL, so the seed can't drift from what the editor writes (card demo-kitchen-bath-objects-2026-10-21).
 *
 * Not part of the suite: run it to redraw the fixture.
 *   DRAW_DEMO_FIXTURE=1 npx playwright test e2e/demo-fixture-draw.spec.ts
 */
import { test } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { openDemoPlanner } from './lib/demoPlanner';

test.skip(!process.env.DRAW_DEMO_FIXTURE, 'redraws the demo fixture; run with DRAW_DEMO_FIXTURE=1');

test('draw the demo kitchen and bath', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openDemoPlanner(page);
  const shapes = await page.evaluate(() => {
    type P = { x: number; y: number };
    type S = { id: string; type: string; name?: string; planId?: string; roomId?: string; coordinates?: { points?: P[]; x1?: number; y1?: number; x2?: number; y2?: number }; metadata?: Record<string, unknown>; wallRelative?: Record<string, unknown> };
    const d = window.__rfEditorDebug as unknown as {
      getShapes: () => S[];
      execute: (n: string, p: Record<string, unknown>) => unknown;
      placeObject: (id: string, at: P) => S | null;
    };
    // The demo already holds the fixture it was seeded with: draw the new one on an empty kitchen and bath.
    const seeded = d.getShapes().filter((s) => s.metadata?.demoFixture === 'kitchen-bath').map((s) => s.id);
    if (seeded.length) d.execute('shape.delete', { ids: seeded, confirmed: true });
    const before = new Set(d.getShapes().map((s) => s.id));
    const box = (n: string) => {
      const pts = d.getShapes().find((s) => s.type === 'room' && s.name === n)!.coordinates!.points!;
      const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
      return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
    };
    const k = box('Kök'), b = box('Badrum');
    const mm = (k.x1 - k.x0) / 4000; // Kök is 4 000 mm wide
    const put = (id: string, p: P) => {
      if (!d.placeObject(id, p)) throw new Error(`could not place ${id}`);
    };
    // Kitchen: a row of six 600 modules along the outer wall, inside its 4 000 (blind review 21 okt:
    // the fridge stood 200 mm past the wall's end and its door swung into the bath). The fridge at
    // the outer corner, the sink and the hob ON their base cabinets (a gap under them made the row
    // read as open ends), the last 400 free by the bath wall. Three outlets above the worktop, none
    // over the fridge or behind the hob.
    const row: [string, number][] = [['refrigerator', 300], ['base_cabinet', 900], ['base_cabinet', 1500], ['dishwasher', 2100], ['base_cabinet', 2700], ['base_cabinet', 3300]];
    for (const [id, x] of row) put(id, { x: k.x0 + x * mm, y: k.y0 + 100 * mm });
    put('kitchen_sink', { x: k.x0 + 1500 * mm, y: k.y0 + 100 * mm });
    put('cooktop', { x: k.x0 + 3300 * mm, y: k.y0 + 100 * mm });
    for (const x of [1200, 2400, 3000]) put('double_outlet', { x: k.x0 + x * mm, y: k.y0 + 10 * mm });
    // Bath: shower behind a shower wall in the corner, drain in it, basin, WC, one outlet.
    const sx = b.x1 - 900 * mm;
    d.execute('wall.draw', { points: [{ x: sx, y: b.y0 }, { x: sx, y: b.y0 + 900 * mm }], thicknessMM: 80 });
    for (const w of d.getShapes().filter((s) => s.type === 'wall' && !before.has(s.id))) {
      d.execute('shape.update', { id: w.id, updates: { metadata: { ...(w.metadata ?? {}), wallKind: 'partition' } } });
    }
    put('plumbing_shower', { x: b.x1 - 450 * mm, y: b.y0 + 450 * mm });
    put('plumbing_floor_drain', { x: b.x1 - 450 * mm, y: b.y0 + 450 * mm });
    put('plumbing_sink', { x: b.x0 + 500 * mm, y: b.y0 + 100 * mm });
    put('plumbing_toilet', { x: b.x1 - 100 * mm, y: b.y0 + 1450 * mm });
    put('double_outlet', { x: b.x0 + 900 * mm, y: b.y0 + 10 * mm });
    // Outlets above the worktop and the washbasin sit at 1 100 on the wall (beslut 27 okt § 12), not
    // in the cabinet the palette may have hosted them on.
    for (const o of d.getShapes().filter((s) => !before.has(s.id) && s.metadata?.unifiedObjectId === 'double_outlet')) {
      const { host: _host, ...metadata } = o.metadata ?? {};
      d.execute('shape.update', { id: o.id, updates: {
        metadata: { ...metadata, elevationBottom: 1100 },
        ...(o.wallRelative ? { wallRelative: { ...o.wallRelative, elevationBottom: 1100 } } : {}),
      } });
    }

    // Placeholders for what differs per seeded project: the plan, the rooms (by name), the walls
    // the seed drew (by their coordinates, which the seed fixes), and the fixture's own ids.
    const all = d.getShapes();
    const added = all.filter((s) => !before.has(s.id));
    const roomName = new Map(all.filter((s) => s.type === 'room' && s.roomId).map((s) => [s.roomId!, s.name!]));
    const wallKey = new Map(all.filter((s) => s.type === 'wall' && before.has(s.id)).map((s) => {
      const c = s.coordinates!;
      return [s.id, `__WALL_${c.x1}_${c.y1}_${c.x2}_${c.y2}__`];
    }));
    let text = JSON.stringify(added.map((s) => ({ ...s, planId: '__PLAN__', roomId: s.roomId ? `__ROOM_${roomName.get(s.roomId)}__` : undefined })));
    added.forEach((s, i) => { text = text.split(s.id).join(`__ID_${i}__`); });
    for (const [id, key] of wallKey) text = text.split(id).join(key);
    return JSON.parse(text);
  });
  writeFileSync('supabase/fixtures/demo-kitchen-bath.json', `${JSON.stringify(shapes, null, 1)}\n`);
});
