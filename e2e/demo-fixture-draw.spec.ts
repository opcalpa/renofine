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

test('draw the demo flat', async ({ page }) => {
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
    const seeded = d.getShapes().filter((s) => s.metadata?.demoFixture).map((s) => s.id);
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

    // The rest of the flat furnished and lit (startsidan-ritningen-star-kvar punkt 1, 23 nov): a guest
    // should recognise a home, not five empty boxes. Windows on the outer walls, furniture against the
    // walls clear of the doors' swings, and one written instruction in every room, as a firm would write it.
    const kitchenBath = new Set(d.getShapes().filter((s) => !before.has(s.id)).map((s) => s.id));
    const v = box('Vardagsrum'), so = box('Sovrum'), h = box('Hall');
    const walls = () => d.getShapes().filter((s) => s.type === 'wall' && before.has(s.id));
    const wallNear = (p: P) => {
      let best: { id: string; t: number; dist: number } | null = null;
      for (const w of walls()) {
        const c = w.coordinates!;
        const dx = c.x2! - c.x1!, dy = c.y2! - c.y1!;
        const t = Math.max(0, Math.min(1, ((p.x - c.x1!) * dx + (p.y - c.y1!) * dy) / (dx * dx + dy * dy)));
        const dist = Math.hypot(c.x1! + t * dx - p.x, c.y1! + t * dy - p.y);
        if (!best || dist < best.dist) best = { id: w.id, t, dist };
      }
      return best!;
    };
    const windowAt = (p: P, widthMM: number) => {
      const w = wallNear(p);
      if (!d.execute('opening.add', { wallId: w.id, t: w.t, kind: 'window', widthMM })) throw new Error('could not add window');
    };
    windowAt({ x: k.x0, y: k.y0 + 1000 * mm }, 1000);
    windowAt({ x: v.x0, y: v.y0 + 1000 * mm }, 1200);
    windowAt({ x: v.x0, y: v.y0 + 3000 * mm }, 1200);
    windowAt({ x: so.x0 + 1500 * mm, y: so.y1 }, 1200);

    // Vardagsrum: the sofa against the papered wall, the TV opposite beside the door, a dining table by the windows.
    put('furniture_sofa_3', { x: v.x0 + 3900 * mm, y: v.y1 - 100 * mm });
    put('furniture_coffee_table', { x: v.x0 + 3900 * mm, y: v.y1 - 1300 * mm });
    put('furniture_tv_bench', { x: v.x0 + 3900 * mm, y: v.y0 + 100 * mm });
    put('furniture_bookshelf', { x: v.x1 - 100 * mm, y: v.y0 + 1700 * mm });
    put('furniture_dining_table', { x: v.x0 + 1300 * mm, y: v.y0 + 1200 * mm });
    for (const [cx, cy] of [[900, 500], [1700, 500], [900, 1900], [1700, 1900]]) put('furniture_chair', { x: v.x0 + cx * mm, y: v.y0 + cy * mm });
    put('furniture_armchair', { x: v.x0 + 1200 * mm, y: v.y1 - 900 * mm });
    // Sovrum: the bed's head against the outer wall, a wardrobe in the corner clear of the door, a desk under the window.
    put('furniture_bed_double', { x: so.x1 - 100 * mm, y: so.y0 + 2000 * mm });
    // One wardrobe in the corner: the top wall holds 1 900 free, so a second ran out through the outer wall.
    // Dropped at its own centre: a point 100 in from this wall snapped it to the wall's outside.
    put('furniture_wardrobe', { x: so.x0 + 2500 * mm, y: so.y0 + 300 * mm });
    put('furniture_desk', { x: so.x0 + 1500 * mm, y: so.y1 - 100 * mm });
    // Hall: a wardrobe between the kitchen and bath doors, clear of the hall's length label.
    put('furniture_wardrobe', { x: h.x0 + 3600 * mm, y: h.y0 + 100 * mm });

    // One instruction per room, on the thing it is about (what the worker's card pictures).
    const instructions: [string, string, string][] = [
      ['Kök', 'refrigerator', 'Eluttag bakom kylen, 300 mm över golv. Lämna 50 mm luft bakom för ventilationen.'],
      ['Kök', 'kitchen_sink', 'Diskhon underlimmas i bänkskivan. Blandaren 50 mm från väggen, avstängning i underskåpet.'],
      ['Badrum', 'plumbing_shower', 'Golvbrunnen flyttas till hörnet. Fall 1:50 mot brunnen inom duschen, 1:100 i resten av rummet.'],
      ['Badrum', 'plumbing_sink', 'Kommoden hängs på 850 mm till ovankant. Blandaren i väggen, rören dolda.'],
      ['Vardagsrum', 'furniture_tv_bench', 'Dubbeluttag och antenn bakom TV-bänken, 400 mm över golv. Kabelkanal i väggen upp till TV:n.'],
      ['Sovrum', 'furniture_bed_double', 'Två uttag med USB vid sängens sidor, 600 mm över golv. Lamputtag i taket ovanför fotänden.'],
      ['Hall', 'furniture_wardrobe', 'Garderoben står kvar under arbetet. Täck den med papp och tejp innan spackling och slipning.'],
    ];
    for (const [room, objectId, text] of instructions) {
      const roomId = d.getShapes().find((s) => s.type === 'room' && s.name === room)?.roomId;
      const target = d.getShapes().find((s) => !before.has(s.id) && s.roomId === roomId && s.metadata?.unifiedObjectId === objectId);
      if (!target) throw new Error(`no ${objectId} in ${room} for its instruction`);
      d.execute('shape.update', { id: target.id, updates: { notes: text } });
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
    let text = JSON.stringify(added.map((s) => ({ ...s, fixture: kitchenBath.has(s.id) ? 'kitchen-bath' : 'home', planId: '__PLAN__', roomId: s.roomId ? `__ROOM_${roomName.get(s.roomId)}__` : undefined })));
    added.forEach((s, i) => { text = text.split(s.id).join(`__ID_${i}__`); });
    for (const [id, key] of wallKey) text = text.split(id).join(key);
    return JSON.parse(text);
  });
  // A look at what was drawn before it becomes the seed: DEMO_FIXTURE_SHOT=<path.png>.
  if (process.env.DEMO_FIXTURE_SHOT) {
    await page.evaluate(() => window.__rfEditorDebug?.select?.([]));
    await page.waitForTimeout(300);
  }
  if (process.env.DEMO_FIXTURE_SHOT) await page.screenshot({ path: process.env.DEMO_FIXTURE_SHOT });
  writeFileSync('supabase/fixtures/demo-kitchen-bath.json', `${JSON.stringify(shapes, null, 1)}\n`);
});
