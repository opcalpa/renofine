/**
 * Plan rev B on top of plan rev A (twin-drawings-accumulate). The vakter:
 * - rev A + rev B gives the same plan as rev B imported directly
 * - the same sheet read again changes nothing
 * - a wall the user moved survives rev B, both when rev B moves it and when it leaves it out
 * - rooms keep their name and floor; a room only rev B has gets rev B's name
 * - a rev B that is larger in everything is ONE question, not a conflict per wall
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { execute } from '@/components/floormap/editor/core/commands';
import { commit, resetHistory, transaction, undo } from '@/components/floormap/editor/core/executor';
import { alignRevision, diffPlanRevision, scaleFault, type Seg } from '@/components/floormap/editor/planRevision';
import { applyPlanRevision, planRevision, type IncomingPlan } from '@/components/floormap/editor/planRevisionApply';
import { stampAsDrawn } from '@/components/floormap/editor/importStamp';
import { tidyImport } from '@/components/floormap/editor/importSelfCheck';
import type { FloorMapShape, LineCoordinates } from '@/components/floormap/types';

const memory = new Map<string, string>();
(globalThis as { localStorage?: Storage }).localStorage ??= {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => void memory.set(k, String(v)),
  removeItem: (k: string) => void memory.delete(k),
  clear: () => memory.clear(),
  key: (i: number) => [...memory.keys()][i] ?? null,
  get length() {
    return memory.size;
  },
} as Storage;

const K = 0.1; // world units per mm
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K }, currentPlanId: 'plan', shapes: [] });

const seg = (x1: number, y1: number, x2: number, y2: number, thicknessMM = 120): Seg => ({ x1: x1 * K, y1: y1 * K, x2: x2 * K, y2: y2 * K, thicknessMM });
const rect = (x0: number, y0: number, x1: number, y1: number) => [
  { x: x0 * K, y: y0 * K },
  { x: x1 * K, y: y0 * K },
  { x: x1 * K, y: y1 * K },
  { x: x0 * K, y: y1 * K },
];

/** Rev A: SOVRUM and KÖK side by side, a door between them, a short stub in KÖK. */
const REV_A: IncomingPlan = {
  walls: [
    seg(0, 0, 4000, 0),
    seg(4000, 0, 8000, 0),
    seg(0, 4000, 4000, 4000),
    seg(4000, 4000, 8000, 4000),
    seg(0, 0, 0, 4000),
    seg(8000, 0, 8000, 4000),
    seg(4000, 0, 4000, 4000),
    seg(6000, 0, 6000, 1000),
  ],
  openings: [{ wall: 6, t: 0.5, kind: 'door', widthMM: 900 }],
  rooms: [
    { points: rect(0, 0, 4000, 4000), name: 'SOVRUM', unnamed: false, balcony: false, areaM2: 16 },
    { points: rect(4000, 0, 8000, 4000), name: 'KÖK', unnamed: false, balcony: false, areaM2: 16 },
  ],
};

/** Rev B: KÖK 500 wider (east wall moved), the stub gone, a new wall splits off FÖRRÅD from SOVRUM with a door. */
const REV_B: IncomingPlan = {
  walls: [
    seg(0, 0, 4000, 0),
    seg(4000, 0, 8500, 0),
    seg(0, 4000, 4000, 4000),
    seg(4000, 4000, 8500, 4000),
    seg(0, 0, 0, 4000),
    seg(8500, 0, 8500, 4000),
    seg(4000, 0, 4000, 4000),
    seg(0, 2500, 4000, 2500),
  ],
  openings: [
    { wall: 6, t: 0.5, kind: 'door', widthMM: 900 },
    { wall: 7, t: 0.75, kind: 'door', widthMM: 800 },
  ],
  rooms: [
    { points: rect(0, 0, 4000, 2500), name: 'SOVRUM', unnamed: false, balcony: false, areaM2: 10 },
    { points: rect(0, 2500, 4000, 4000), name: 'FÖRRÅD', unnamed: false, balcony: false, areaM2: 6 },
    { points: rect(4000, 0, 8500, 4000), name: 'KÖK', unnamed: false, balcony: false, areaM2: 18 },
  ],
};

const shift = (p: IncomingPlan, dx: number, dy: number, f = 1): IncomingPlan => ({
  ...p,
  walls: p.walls.map((w) => ({ ...w, x1: w.x1 * f + dx * K, y1: w.y1 * f + dy * K, x2: w.x2 * f + dx * K, y2: w.y2 * f + dy * K })),
  rooms: p.rooms.map((r) => ({ ...r, points: r.points.map((q) => ({ x: q.x * f + dx * K, y: q.y * f + dy * K })) })),
});

/** A first import of a plan, the way vectorImport places one: rooms first, walls, doors, then each part remembers. */
function importFirst(plan: IncomingPlan, drawingId = 'vector-import-1') {
  const origin = { drawingId, kind: 'plan' as const, rev: 1 };
  const meta = { importId: drawingId, importName: 'plan-rev-a.pdf', origin };
  transaction('Läs väggar ur PDF', () => {
    const rooms: FloorMapShape[] = plan.rooms.map((r, i) => ({ id: `room-${i}`, type: 'room', planId: 'plan', name: r.name, area: r.areaM2, zIndex: -10, coordinates: { points: r.points }, metadata: { ...meta } }));
    const walls: FloorMapShape[] = plan.walls.map((w, i) => ({
      id: `wall-${i}`,
      type: 'wall',
      planId: 'plan',
      thicknessMM: w.thicknessMM,
      heightMM: 2700,
      coordinates: { x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2 },
      metadata: { ...meta, readAs: { ...w } },
    }));
    commit('Läs väggar ur PDF', [...rooms, ...walls].map((shape) => ({ op: 'add' as const, shape })));
    const ids = new Set(walls.map((w) => w.id));
    for (const o of plan.openings) {
      const added = execute('opening.add', { wallId: walls[o.wall].id, t: o.t, kind: o.kind as 'door', widthMM: o.widthMM, importId: drawingId });
      if (!added) continue;
      const w = plan.walls[o.wall];
      execute('shape.update', { id: added.id, updates: { metadata: { ...added.metadata, origin, readAs: { x: w.x1 + (w.x2 - w.x1) * o.t, y: w.y1 + (w.y2 - w.y1) * o.t, widthMM: o.widthMM, kind: o.kind } } } });
      ids.add(added.id);
    }
    // As the app's import does (finishWalls): a wall cut where another meets it is one again.
    tidyImport(drawingId);
    stampAsDrawn(ids, 'Läs väggar ur PDF');
  });
}

const reset = () => {
  useFloorMapStore.setState({ shapes: [], currentPlanId: 'plan' });
  resetHistory();
};
const shapes = () => useFloorMapStore.getState().shapes;
const r = (n: number) => Math.round(n / K);
/** The plan as values: walls as rounded mm segments (either way round), openings as their middles, rooms as name + area. */
function model() {
  const walls = shapes().filter((s) => s.type === 'wall');
  const key = (c: LineCoordinates) => {
    const a = `${r(c.x1)},${r(c.y1)}`, b = `${r(c.x2)},${r(c.y2)}`;
    return a < b ? `${a}-${b}` : `${b}-${a}`;
  };
  const byId = new Map(walls.map((w) => [w.id, w]));
  return {
    walls: walls.map((w) => key(w.coordinates as LineCoordinates)).sort(),
    openings: shapes()
      .filter((s) => s.type === 'opening')
      .map((o) => {
        const c = byId.get(o.parentWallId!)!.coordinates as LineCoordinates;
        const t = o.positionOnWall ?? 0.5;
        return `${o.openingKind}@${r(c.x1 + (c.x2 - c.x1) * t)},${r(c.y1 + (c.y2 - c.y1) * t)}/${o.metadata?.widthMM}`;
      })
      .sort(),
    rooms: shapes()
      .filter((s) => s.type === 'room')
      .map((s) => `${s.name}:${Math.round(s.area ?? 0)}`)
      .sort(),
  };
}

test('rev B laid over rev A wherever the sheet sits: the shift comes out of the walls', () => {
  const fit = alignRevision(REV_A.walls, shift(REV_A, 3000, -2000).walls, K);
  // Counted in pieces cut at the T's (cutAtTees): every wall of rev A lands, the top one in two.
  assert.equal(fit.matched, REV_A.walls.length + 1);
  assert.ok(Math.abs(fit.dx + 300) < 0.5 && Math.abs(fit.dy - 200) < 0.5, `shift ${fit.dx}, ${fit.dy}`);
  assert.ok(Math.abs(fit.k - 1) < 1e-6);
});

test('the same sheet read again changes nothing', () => {
  const old = REV_A.walls.map((as, i) => ({ id: `w${i}`, as, handEdited: false }));
  const fit = alignRevision(REV_A.walls, REV_A.walls, K);
  const diff = diffPlanRevision(old, [], REV_A.walls, [], fit, K);
  assert.equal(diff.walls.same.length, REV_A.walls.length);
  assert.deepEqual([diff.walls.moved, diff.walls.added, diff.walls.removed, diff.walls.kept], [[], [], [], []]);
});

test('rev A + rev B = rev B imported directly; one Ångra takes rev B back', () => {
  reset();
  importFirst(REV_B, 'vector-import-direct');
  const direct = model();
  reset();
  importFirst(REV_A);
  const a = model();
  const plan = planRevision('vector-import-1', shift(REV_B, 700, 300), shapes(), 'plan');
  assert.equal(plan.fits, true);
  assert.equal(plan.scaleFactor, null);
  assert.equal(plan.rev, 2);
  const done = applyPlanRevision({ drawingId: 'vector-import-1', incoming: shift(REV_B, 700, 300), importName: 'plan-rev-b.pdf', undoLabel: 'Ny version av ritningen' });
  assert.deepEqual({ ...done, kept: 0 }, { moved: 3, added: 1, removed: 1, kept: 0, doorsMoved: 0, doorsAdded: 1, doorsRemoved: 0, roomsAdded: 1 });
  assert.deepEqual(model(), direct);
  // Every part now says it is rev B of the same drawing.
  const walls = shapes().filter((s) => s.type === 'wall');
  assert.ok(walls.every((w) => w.metadata?.origin?.drawingId === 'vector-import-1' && w.metadata.origin.rev === 2));
  undo();
  assert.deepEqual(model(), a);
});

test('a wall the user moved stands, whether rev B moves it or leaves it out', () => {
  reset();
  importFirst(REV_A);
  // The user pulls the east wall 200 mm in and stretches the stub.
  const east = shapes().find((s) => s.id === 'wall-5')!;
  const c = east.coordinates as LineCoordinates;
  execute('shape.update', { id: 'wall-5', updates: { coordinates: { ...c, x1: c.x1 - 20, x2: c.x2 - 20 } } });
  const stub = shapes().find((s) => s.id === 'wall-7')!;
  execute('shape.update', { id: 'wall-7', updates: { coordinates: { ...(stub.coordinates as LineCoordinates), y2: 1500 * K } } });
  const done = applyPlanRevision({ drawingId: 'vector-import-1', incoming: REV_B, importName: 'plan-rev-b.pdf', undoLabel: 'Ny version av ritningen' });
  assert.equal(done.kept, 2);
  const after = new Map(shapes().map((s) => [s.id, s]));
  assert.equal(r((after.get('wall-5')!.coordinates as LineCoordinates).x1), 7800, 'the east wall stays where the user put it');
  assert.equal(r((after.get('wall-7')!.coordinates as LineCoordinates).y2), 1500, 'the stub rev B leaves out stays');
});

test('rooms keep their name and floor; the room only rev B has gets rev B\'s name', () => {
  reset();
  importFirst(REV_A);
  const kok = shapes().find((s) => s.type === 'room' && s.name === 'KÖK')!;
  execute('shape.update', { id: kok.id, updates: { name: 'Kök och matplats', surfaceLabel: 'Ek', wallSurfaceColor: '#E8E2D6' } });
  applyPlanRevision({ drawingId: 'vector-import-1', incoming: REV_B, importName: 'plan-rev-b.pdf', undoLabel: 'Ny version av ritningen' });
  const rooms = shapes().filter((s) => s.type === 'room');
  const same = rooms.find((s) => s.id === kok.id)!;
  assert.equal(same.name, 'Kök och matplats');
  assert.equal(same.surfaceLabel, 'Ek');
  assert.equal(same.wallSurfaceColor, '#E8E2D6');
  assert.ok(Math.abs((same.area ?? 0) - 17.5) < 1, `KÖK grew with its wall: ${same.area}`);
  assert.deepEqual(rooms.map((s) => s.name).sort(), ['FÖRRÅD', 'Kök och matplats', 'SOVRUM']);
});

test('rev B 12 % larger in everything is one scale question; read in the plan\'s scale it changes nothing', () => {
  reset();
  importFirst(REV_A);
  const bigger = shift(REV_A, 0, 0, 1.12);
  const plan = planRevision('vector-import-1', bigger, shapes(), 'plan');
  assert.ok(plan.scaleFactor && Math.abs(plan.scaleFactor - 1.12) < 0.005, `factor ${plan.scaleFactor}`);
  assert.equal(scaleFault({ k: 1, dx: 0, dy: 0, matched: 8, long: 8, agree: 8 }, 8, 8), null);
  const before = model();
  const done = applyPlanRevision({ drawingId: 'vector-import-1', incoming: bigger, scale: 'new', importName: 'plan-rev-b.pdf', undoLabel: 'Ny version av ritningen' });
  assert.deepEqual([done.moved, done.added, done.removed], [0, 0, 0]);
  assert.deepEqual(model().walls, before.walls);
});

test('a new wall rev B draws up to a wall the user moved meets it where it stands now (blind review 21 okt)', () => {
  reset();
  importFirst(REV_A);
  // The user moves the wall between SOVRUM and KÖK 500 mm east; rev B still draws it at 4000.
  const mid = shapes().find((s) => s.id === 'wall-6')!;
  const c = mid.coordinates as LineCoordinates;
  execute('shape.update', { id: 'wall-6', updates: { coordinates: { ...c, x1: c.x1 + 50, x2: c.x2 + 50 } } });
  const done = applyPlanRevision({ drawingId: 'vector-import-1', incoming: REV_B, importName: 'plan-rev-b.pdf', undoLabel: 'Ny version av ritningen' });
  const added = shapes().find((s) => s.type === 'wall' && s.metadata?.origin?.rev === 2 && Math.abs((s.coordinates as LineCoordinates).y1 - 250) < 0.5)!;
  const a = added.coordinates as LineCoordinates;
  assert.deepEqual([r(Math.min(a.x1, a.x2)), r(Math.max(a.x1, a.x2))], [0, 4500]);
  // Rev B draws that wall where rev A did: nothing of the user's is overruled, so nothing is told as standing.
  assert.equal(done.kept, 0);
});

test('rev B cuts the moved wall where the new wall meets it: no stub of it comes back at its old place', () => {
  reset();
  importFirst(REV_A);
  const c = shapes().find((s) => s.id === 'wall-6')!.coordinates as LineCoordinates;
  execute('shape.update', { id: 'wall-6', updates: { coordinates: { ...c, x1: c.x1 + 50, x2: c.x2 + 50 } } });
  const cut: IncomingPlan = { ...REV_B, walls: [...REV_B.walls.slice(0, 6), seg(4000, 0, 4000, 2500), seg(0, 2500, 4000, 2500), seg(4000, 2500, 4000, 4000)] };
  const done = applyPlanRevision({ drawingId: 'vector-import-1', incoming: cut, importName: 'plan-rev-b.pdf', undoLabel: 'Ny version av ritningen' });
  const atOld = shapes().filter((s) => s.type === 'wall' && r((s.coordinates as LineCoordinates).x1) === 4000 && r((s.coordinates as LineCoordinates).x2) === 4000);
  assert.deepEqual(atOld, []);
  assert.equal(done.added, 1);
});

test('"Skala om planen": rev A grows to rev B\'s size, and nothing reads as changed by hand', () => {
  reset();
  importFirst(REV_A);
  const done = applyPlanRevision({ drawingId: 'vector-import-1', incoming: shift(REV_A, 0, 0, 1.12), scale: 'old', importName: 'plan-rev-b.pdf', undoLabel: 'Ny version av ritningen' });
  assert.deepEqual([done.moved, done.added, done.removed, done.kept], [0, 0, 0, 0]);
  const east = shapes().find((s) => s.id === 'wall-5')!.coordinates as LineCoordinates;
  assert.ok(Math.abs(r(east.x1) - 8960) <= 2, `east wall at ${r(east.x1)}`);
});

test('the same drawing again after the import made its cut walls whole: nothing changes', () => {
  reset();
  importFirst(REV_A);
  const a = model();
  assert.ok(a.walls.includes('0,0-8000,0'), 'the top wall, cut at the T in rev A, is one wall');
  const plan = planRevision('vector-import-1', REV_A, shapes(), 'plan');
  assert.equal(plan.fits, true);
  const done = applyPlanRevision({ drawingId: 'vector-import-1', incoming: REV_A, importName: 'plan-rev-a.pdf', undoLabel: 'Ny version av ritningen' });
  assert.deepEqual([done.moved, done.added, done.removed, done.kept], [0, 0, 0, 0]);
  assert.deepEqual(model(), a);
});
