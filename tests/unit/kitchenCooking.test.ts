/**
 * Köket lagar mat på tre sätt (kort kitchen-cooking-three-ways-2026-12-14): a free-standing stove in the row, a hob in
 * the worktop with the oven in a base unit under it, and an extractor on the wall or built into the wall cabinets.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { FloorMapShape } from '@/components/floormap/types';
import { useFloorMapStore } from '@/components/floormap/store';
import { worldFromWallRelative } from '@/components/floormap/editor/objects/objectModel';
import { getUnifiedObjectById } from '@/components/floormap/objectLibrary';
import { KITCHEN_OBJECTS } from '@/components/floormap/objectLibrary/definitions/kitchen';
import { searchCategories } from '@/components/floormap/objectLibrary/librarySearch';
import { elevationPrims, planPrims } from '@/components/floormap/objectLibrary/grammar/rules';
import { worktopRuns, WORKTOP_MM, type WallUnit } from '@/components/floormap/elevation/worktops';
import { placeInHousingAt } from '@/components/floormap/editor/objects/housing';
import { buildOvenRowPatches, ovenRowUnit } from '@/components/floormap/editor/objects/ovenInRow';
import { hoodSizeFor, wallCabinetsOf } from '@/components/floormap/editor/objects/hoodMount';
import { fillAboveSlots } from '@/components/floormap/editor/objects/fillRowAbove';
import { placeByRelation, spotsByRelation } from '@/components/floormap/photos/placeByRelation';
import { libraryIdOf, proposeRoom, stillToDraw } from '@/components/floormap/photos/photoProposal';
import { fixturesToDraw } from '@/components/floormap/photos/applyPhotoProposal';
import type { RoomPhotoAnswer } from '../../supabase/functions/_shared/roomPhotos';

const U = 0.1;
const wall = { id: 'w', type: 'wall', planId: 'p', coordinates: { x1: 0, y1: 0, x2: 4000 * U, y2: 0 }, thicknessMM: 100, heightMM: 2500 } as unknown as FloorMapShape;

function onWall(id: string, defId: string, from: number, width: number, height: number, bottom: number, depth = 600, metadata: Record<string, unknown> = {}): FloorMapShape {
  const wallRelative = { wallId: 'w', distanceFromWallStart: from, perpendicularOffset: 50, width, depth, height, elevationBottom: bottom };
  const { center, rotation } = worldFromWallRelative(wallRelative, wall)!;
  return {
    id,
    type: 'freehand',
    planId: 'p',
    coordinates: { points: [center, { x: center.x + 1, y: center.y + 1 }] },
    rotation,
    wallRelative,
    metadata: { isUnifiedObject: true, unifiedObjectId: defId, placementX: center.x, placementY: center.y, elevationHeight: height, elevationBottom: bottom, customWidthMM: width, customDepthMM: depth, ...metadata },
  } as unknown as FloorMapShape;
}

const count = (prims: { t: string }[], t: string) => prims.filter((p) => p.t === t).length;

// ─── 1. The stove ──────────────────────────────────────────────────────────

test('the stove is a library card, 600 × 600, its top level with the worktop beside it', () => {
  const stove = getUnifiedObjectById('stove')!;
  const base = getUnifiedObjectById('base_cabinet')!;
  assert.equal(stove.grammar?.kind, 'stove');
  assert.deepEqual([stove.dimensions.width, stove.dimensions.depth], [600, 600]);
  assert.equal(stove.dimensions.height, base.dimensions.height + WORKTOP_MM);
  assert.equal(stove.wallBehavior.defaultElevationMM, 0);
  // The old library's "Spis (4 plattor)" and the photos' stove_4burner lead to it.
  assert.equal(getUnifiedObjectById('stove_4burner')?.id, 'stove');
  assert.equal(libraryIdOf('stove_4burner'), 'stove');
});

test('the stove is found on spis, stove and range, first on spis', () => {
  const ids = (q: string) => searchCategories([{ objects: KITCHEN_OBJECTS }], q, (o) => ({ name: o.name }))[0]?.objects.map((o) => o.id) ?? [];
  assert.equal(ids('spis')[0], 'stove');
  for (const q of ['stove', 'range', 'ugn']) assert.ok(ids(q).includes('stove'), q);
});

test('the stove draws its four plates in plan, and knobs, oven door and window in the wall view', () => {
  const plan = planPrims({ kind: 'stove' }, { w: 600, d: 600 });
  assert.equal(count(plan, 'circle'), 4, 'four plates, as the hob');
  assert.equal(count(planPrims({ kind: 'hob' }, { w: 600, d: 520 }), 'circle'), 4);
  const front = elevationPrims({ kind: 'stove' }, { w: 600, d: 900 });
  assert.equal(count(front, 'circle'), 4, 'four knobs');
  const rects = front.filter((p): p is Extract<typeof p, { t: 'rect' }> => p.t === 'rect');
  assert.ok(rects.some((r) => r.fill === 'paper' && r.h > 300), 'the oven window');
  assert.ok(rects.some((r) => r.fill === 'paper' && r.h === 14), 'the handle bar');
  assert.ok(front.every((p) => p.t !== 'code'), 'no code letter on a stove');
  // Wider stoves redraw, never stretch: the knobs stay round.
  const wide = elevationPrims({ kind: 'stove' }, { w: 900, d: 900 }).filter((p) => p.t === 'circle');
  assert.equal(wide.length, 4);
});

test('the worktop stops at each side of a stove; it runs over a hob set into it', () => {
  const base = { kind: 'cabinet' } as const;
  const units = (middle: WallUnit): WallUnit[] => [
    { id: 'a', leftMM: 0, widthMM: 600, bottomMM: 0, heightMM: 870, depthMM: 600, spec: base },
    middle,
    { id: 'b', leftMM: 1200, widthMM: 600, bottomMM: 0, heightMM: 870, depthMM: 600, spec: base },
  ];
  const withStove = worktopRuns(units({ id: 's', leftMM: 600, widthMM: 600, bottomMM: 0, heightMM: 900, depthMM: 600, spec: { kind: 'stove' } }));
  assert.deepEqual(withStove.map((r) => [r.leftMM, r.widthMM, r.ids]), [[0, 600, ['a']], [1200, 600, ['b']]]);
  const withHob = worktopRuns([...units({ id: 'c', leftMM: 600, widthMM: 600, bottomMM: 0, heightMM: 870, depthMM: 600, spec: base }), { id: 'h', leftMM: 650, widthMM: 500, bottomMM: 870, heightMM: 50, spec: { kind: 'hob' } }]);
  assert.deepEqual(withHob.map((r) => [r.leftMM, r.widthMM]), [[0, 1800]]);
});

test('over a row with a stove, "Överskåp över raden" puts the hood over the stove, wall cabinets beside it', () => {
  const row = [onWall('a', 'base_cabinet', 0, 600, 870, 0), onWall('s', 'stove', 600, 600, 900, 0), onWall('b', 'base_cabinet', 1200, 600, 870, 0)];
  const slots = fillAboveSlots(row, [wall, ...row]);
  assert.deepEqual(slots.map((s) => [s.defId, s.rel.distanceFromWallStart]), [['wall_cabinet', 0], ['range_hood', 600], ['wall_cabinet', 1200]]);
});

// ─── 2. Hob in the worktop, the oven in a base unit under it ───────────────

test('an oven put on a base unit from above goes in at its top, under the worktop', () => {
  const base = onWall('base', 'base_cabinet', 600, 600, 870, 0);
  const shapes = [wall, base];
  const at = { x: (base.metadata!.placementX as number), y: (base.metadata!.placementY as number) };
  const placed = placeInHousingAt('oven', at, shapes, 'p');
  assert.equal(placed?.wallRelative.elevationBottom, 870 - 600);
  // Its front flush with the unit's: 600 deep unit, 550 deep oven, back 50 out from the wall line.
  assert.equal(placed?.wallRelative.perpendicularOffset, 50 + 600 - 550);
});

test('an oven put down under a hob with nothing there gets a base unit like its neighbour, and sits at its top', () => {
  const left = onWall('a', 'base_cabinet', 0, 600, 870, 0, 600, { plinthMM: 100 });
  const hob = onWall('h', 'cooktop', 600, 600, 50, 870, 520);
  const oven = onWall('o', 'oven', 600, 600, 600, 300, 550);
  const shapes = [wall, left, hob, oven];
  const fit = ovenRowUnit(oven, shapes)!;
  assert.ok(fit, 'a unit for it');
  assert.equal(fit.cabinet.metadata?.unifiedObjectId, 'base_cabinet');
  assert.equal(fit.cabinet.wallRelative?.distanceFromWallStart, 600);
  assert.equal(fit.cabinet.metadata?.plinthMM, 100, 'the plinth of the row');
  assert.equal(fit.ovenBottom, 270, 'top of the oven at the unit\'s top, never 300 in the air');
  assert.equal(fit.ovenRel.perpendicularOffset, 100, 'front flush with the row');
  const patches = buildOvenRowPatches([{ op: 'add', shape: oven }], shapes);
  assert.deepEqual(patches.map((p) => p.op), ['add', 'update']);
});

test('an oven stays as put where a stove or a unit already stands, or alone on a bare wall', () => {
  const oven = onWall('o', 'oven', 600, 600, 600, 300, 550);
  assert.equal(ovenRowUnit(oven, [wall, onWall('s', 'stove', 600, 600, 900, 0), oven]), null);
  assert.equal(ovenRowUnit(oven, [wall, oven]), null);
  // Beside a base unit in the row (no hob): still a unit of the row.
  assert.ok(ovenRowUnit(oven, [wall, onWall('a', 'base_cabinet', 0, 600, 870, 0), oven]));
});

// ─── 3. The hood, on the wall or in the wall cabinet ───────────────────────

test('a hood in the wall cabinet is drawn as a cabinet front with a fan strip; on the wall as its canopy', () => {
  const inCab = elevationPrims({ kind: 'hood' }, { w: 600, d: 700 }, { bottomMM: 1400, hoodInCabinet: true });
  const rects = inCab.filter((p): p is Extract<typeof p, { t: 'rect' }> => p.t === 'rect');
  assert.ok(rects.some((r) => r.fill === 'tone' && r.h > 500), 'a door like the cabinets beside it');
  assert.ok(rects.some((r) => r.fill === 'paper' && r.h === 40 && r.y === 660), 'the strip at its underside');
  assert.ok(inCab.every((p) => p.t !== 'poly' || !('closed' in p && p.closed)), 'no canopy');
  const onWallPrims = elevationPrims({ kind: 'hood' }, { w: 600, d: 400 }, { bottomMM: 1500 });
  assert.ok(onWallPrims.some((p) => p.t === 'poly' && p.closed), 'the canopy');
  // In plan, both are the same cross, dashed above the cut.
  assert.equal(planPrims({ kind: 'hood' }, { w: 600, d: 370 }, { bottomMM: 1400, hoodInCabinet: true }).length, 3);
});

test('in the wall cabinet the hood takes the height, depth and underside of the row beside it', () => {
  const cab = onWall('c', 'wall_cabinet', 1200, 600, 720, 1450, 350);
  const uppers = wallCabinetsOf([wall, cab]);
  assert.deepEqual(hoodSizeFor('cabinet', 'w', true, [600, 1200], uppers), { height: 720, depth: 350, bottom: 1450 });
  // No wall cabinets: a wall cabinet's own size. On the wall: the hood's own.
  assert.deepEqual(hoodSizeFor('cabinet', 'w', true, [600, 1200], []), { height: 700, depth: 370, bottom: 1400 });
  assert.deepEqual(hoodSizeFor('wall', 'w', true, [600, 1200], uppers), { height: 400, depth: 500, bottom: 1500 });
});

// ─── 4. Lägg in där de hör hemma: spis or hob, with and without wall cabinets ─

const room = (fixtures: { libraryId: string; count: number }[]) =>
  ({ id: 'r', type: 'room', planId: 'p', name: 'Kök', coordinates: { points: [{ x: -100, y: -200 }, { x: 500, y: -200 }, { x: 500, y: 200 }, { x: -100, y: 200 }] }, metadata: { photoFixtures: fixtures } }) as unknown as FloorMapShape;

function spots(fixtures: { libraryId: string; count: number }[], things: FloorMapShape[]) {
  const r = room(fixtures);
  useFloorMapStore.setState({ currentPlanId: 'p', shapes: [wall, r, ...things] });
  return spotsByRelation(r);
}

test('a stove: the hood over it, built into the wall cabinets going up beside it; no oven; no cabinet over the stove', () => {
  const row = [onWall('a', 'base_cabinet', 0, 600, 870, 0), onWall('s', 'stove', 600, 600, 900, 0), onWall('b', 'base_cabinet', 1200, 600, 870, 0)];
  const out = spots([{ libraryId: 'range_hood', count: 1 }, { libraryId: 'oven', count: 1 }, { libraryId: 'wall_cabinet', count: 2 }], row);
  assert.deepEqual(out.map((s) => s.libraryId).sort(), ['range_hood', 'wall_cabinet', 'wall_cabinet']);
  const hood = out.find((s) => s.libraryId === 'range_hood')!;
  assert.equal(hood.rel.distanceFromWallStart, 600);
  assert.equal(hood.metadata?.hoodMount, 'cabinet');
  assert.deepEqual([hood.height, hood.depth, hood.bottom], [700, 370, 1400]);
  assert.ok(out.filter((s) => s.libraryId === 'wall_cabinet').every((s) => s.rel.distanceFromWallStart !== 600));
});

test('a photo\'s stove where nothing is drawn stays a stove to draw; with the hob drawn it is the oven under it', () => {
  assert.deepEqual(stillToDraw('stove', 1, {}), [{ libraryId: 'stove', count: 1 }]);
  assert.deepEqual(stillToDraw('stove', 1, { cooktop: 1 }), [{ libraryId: 'oven', count: 1 }]);
  assert.deepEqual(stillToDraw('stove', 1, { cooktop: 1, oven: 1 }), []);
  assert.deepEqual(stillToDraw('stove', 1, { stove: 1 }), []);
  // A stove drawn is a hob and an oven too.
  assert.deepEqual(stillToDraw('cooktop', 1, { stove: 1 }), []);
  assert.deepEqual(stillToDraw('oven', 1, { stove: 1 }), []);
});

test('a hob over a base unit (hem A): the oven in that unit at its top, the hood on the wall when no wall cabinets', () => {
  const row = [onWall('a', 'base_cabinet', 0, 600, 870, 0), onWall('c', 'base_cabinet', 600, 600, 870, 0), onWall('h', 'cooktop', 650, 500, 50, 870, 520)];
  const out = spots([{ libraryId: 'stove', count: 1 }, { libraryId: 'range_hood', count: 1 }], row);
  const oven = out.find((s) => s.libraryId === 'oven')!;
  assert.ok(oven, 'the photo\'s stove over a drawn hob is the oven under it');
  assert.equal(oven.bottom, 270);
  assert.equal(oven.rel.distanceFromWallStart, 600);
  assert.equal(oven.rel.perpendicularOffset, 100, 'front flush with the unit');
  const hood = out.find((s) => s.libraryId === 'range_hood')!;
  assert.equal(hood.metadata?.hoodMount, 'wall');
  assert.deepEqual([hood.height, hood.bottom], [400, 1500]);
});

test('a hob over nothing between two units: the oven at the row\'s top, the hood in the wall cabinets hung beside it', () => {
  const row = [
    onWall('a', 'base_cabinet', 0, 600, 870, 0),
    onWall('h', 'cooktop', 600, 600, 50, 870, 520),
    onWall('b', 'base_cabinet', 1200, 600, 870, 0),
    onWall('ua', 'wall_cabinet', 0, 600, 720, 1450, 350),
  ];
  const out = spots([{ libraryId: 'oven', count: 1 }, { libraryId: 'range_hood', count: 1 }], row);
  assert.equal(out.find((s) => s.libraryId === 'oven')?.bottom, 270);
  const hood = out.find((s) => s.libraryId === 'range_hood')!;
  assert.equal(hood.metadata?.hoodMount, 'cabinet');
  assert.deepEqual([hood.height, hood.depth, hood.bottom], [720, 350, 1450]);
});

test('Lägg in där de hör hemma under a hob over nothing: the new unit\'s back at the wall, the oven\'s front flush with it', () => {
  const row = [
    onWall('a', 'base_cabinet', 0, 600, 870, 0),
    onWall('h', 'cooktop', 600, 600, 50, 870, 520),
    onWall('b', 'base_cabinet', 1200, 600, 870, 0),
  ];
  const r = room([{ libraryId: 'oven', count: 1 }]);
  useFloorMapStore.setState({ currentPlanId: 'p', shapes: [wall, r, ...row] });
  assert.equal(placeByRelation(r), 1);
  const shapes = useFloorMapStore.getState().shapes;
  const before = new Set(['w', 'r', 'a', 'h', 'b']);
  const added = shapes.filter((s) => !before.has(s.id));
  const oven = added.find((s) => s.metadata?.unifiedObjectId === 'oven')!;
  const cabinet = added.find((s) => s.metadata?.unifiedObjectId === 'base_cabinet')!;
  assert.ok(oven && cabinet, 'an oven and the unit it sits in');
  // The wall line is at 50 (the row's units stand there): the unit 600 deep from it, the 550 deep oven 50 further in.
  assert.equal(cabinet.wallRelative?.perpendicularOffset, 50, 'the unit stands against the wall like its neighbours');
  assert.equal(oven.wallRelative?.perpendicularOffset, 100, 'the oven\'s front flush with the unit\'s, not 50 mm proud');
  assert.equal(oven.wallRelative?.elevationBottom, 270);
});

test('photos that saw both a stove and an oven over a drawn hob give one oven, not two rows with one id', () => {
  const answer = {
    room: { planRoom: 'Kök', alternatives: [], use: '', why: '' }, floor: null, walls: null, ceiling: null, worktop: null, cabinetFronts: null,
    items: [{ libraryId: 'stove', count: 1, label: 'spis' }, { libraryId: 'oven', count: 1, label: 'ugn' }],
    connections: [], questions: [],
  } as unknown as RoomPhotoAnswer;
  const p = proposeRoom([answer], { cooktop: 1 }, ['Kök']);
  const ovens = [...p.forDesktop, ...p.rows.filter((r) => r.kind === 'item')].filter((t) => t.libraryId === 'oven');
  assert.equal(ovens.length, 1, 'one oven');
  assert.equal(ovens[0].count, 1);
  const ids = p.rows.map((r) => r.id);
  assert.equal(new Set(ids).size, ids.length, 'every row id once');

  // The room's list from before (a stove and an oven both kept) gives one oven to draw once the hob is drawn.
  const r = room([{ libraryId: 'stove', count: 1 }, { libraryId: 'oven', count: 1 }]);
  useFloorMapStore.setState({ currentPlanId: 'p', shapes: [wall, r, onWall('h', 'cooktop', 600, 600, 50, 870, 520)] });
  assert.deepEqual(fixturesToDraw(r), [{ libraryId: 'oven', count: 1 }]);
});
