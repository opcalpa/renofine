/**
 * The placement laws (dom 8 dec, docs/beslut-fable-2026-12-08-placeringens-tre-fragor.md): every sort in the library,
 * in four turns, dragged by the hand toward a wall and on past it, alone and as a piece of furniture held by each of
 * its parts. A law holds for all of them, so a fix is never an `if` for one sort. A failing law lists what broke it.
 *
 *   L1 Stel        the parts of a unit keep their places among themselves
 *   L2 Vrider inte  a move keeps the turn (only what sits with its back to a wall turns to the next wall)
 *   L3 Samma sida   no part ends in the wall or on its far side
 *   L4 Inte in i    no step puts a part into the wall
 *   L5 Samma svar   the rule on its own answer changes nothing
 *   L6 Inga hopp    a small step of the hand is a small step of the thing
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { ALL_OBJECTS } from '@/components/floormap/objectLibrary';
import { clearBoxOf, type ClearBox } from '@/components/floormap/editor/objects/objectClearance';
import { FLAT_ON_WALL_MM } from '@/components/floormap/editor/objects/objectSnap';
import { objectPlacement, trySnapObjectToWall } from '@/components/floormap/editor/objects/objectModel';
import { movedShape, settleUnit, unitTurnShift } from '@/components/floormap/editor/objects/settleUnit';
import { slideAlongWall, type MoveReach } from '@/components/floormap/editor/objects/settleMove';
import type { FloorMapShape } from '@/components/floormap/types';

const K = 0.1;
useFloorMapStore.setState({ scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K } });
// The 3D drag's reaches (useObjectDrag): catch a wall at 150 mm, let go at 250, edges at 60.
const reach: MoveReach = { capture: 150 * K, release: 250 * K, edge: 60 * K, alongMm: 60 };

// A wall at x = 3 000 mm, 120 thick, north–south: this room's face at 2 940, the next room's at 3 060.
const FACE = 2940;
const FAR = 3060;
const wall = { id: 'w', type: 'wall', thicknessMM: 120, heightMM: 2400, coordinates: { x1: 3000 * K, y1: 0, x2: 3000 * K, y2: 8000 * K } } as unknown as FloorMapShape;

const object = (id: string, def: string, xMM: number, yMM: number, meta: Record<string, unknown> = {}, extra: Partial<FloorMapShape> = {}) =>
  ({
    id,
    type: 'freehand',
    coordinates: { points: [] },
    rotation: (meta.rotation as number) ?? 0,
    ...extra,
    metadata: { isUnifiedObject: true, unifiedObjectId: def, placementX: xMM * K, placementY: yMM * K, rotation: 0, ...meta },
  }) as unknown as FloorMapShape;

const mm = (box: ClearBox) => ({ minX: box.minX / K, maxX: box.maxX / K, minY: box.minY / K, maxY: box.maxY / K, bottom: box.bottom, top: box.top });
const inWall = (b: ReturnType<typeof mm>) => b.maxX > FACE + 0.5 && b.minX < FAR - 0.5 && b.bottom < 2400;
const centerMM = (s: FloorMapShape) => {
  const c = objectPlacement(s).center;
  return { x: c.x / K, y: c.y / K };
};

type Broken = Record<string, string[]>;
const broke = (b: Broken, law: string, what: string) => (b[law] ??= []).push(what);
const report = (b: Broken, law: string) => {
  const list = b[law] ?? [];
  return `${law}: ${list.length} brott, t.ex. ${list.slice(0, 6).join(' · ')}`;
};

/** The hand drags `lead` (and the unit around it) from where it stands, x step by step to `toX`; returns every step. */
function drag(parts: FloorMapShape[], leadId: string, toX: number, stepMM = 25): FloorMapShape[][] {
  let now = parts;
  let attached = !!parts.find((p) => p.id === leadId)!.wallRelative?.wallId;
  const steps: FloorMapShape[][] = [];
  const start = centerMM(parts.find((p) => p.id === leadId)!);
  let handX = start.x;
  while (handX < toX) {
    handX = Math.min(toX, handX + stepMM);
    const lead = now.find((p) => p.id === leadId)!;
    const members = now.filter((p) => p.id !== leadId);
    const all = [...now, wall];
    const s = settleUnit({ lead, members, target: { x: handX * K, y: start.y * K }, shapes: all, planId: null, attached, free: false, reach, hand: { x: stepMM * K, y: 0 } });
    attached = s.attached;
    now = now.map((p) => {
      const part = s.parts.find((m) => m.id === p.id);
      return part ? movedShape(p, part, all) : p;
    });
    steps.push(now);
  }
  return steps;
}

/** The rule asked again where the unit already stands. */
function again(parts: FloorMapShape[], leadId: string): FloorMapShape[] {
  const lead = parts.find((p) => p.id === leadId)!;
  const all = [...parts, wall];
  const s = settleUnit({ lead, members: parts.filter((p) => p.id !== leadId), target: objectPlacement(lead).center, shapes: all, planId: null, attached: !!lead.wallRelative?.wallId, free: false, reach });
  return parts.map((p) => {
    const part = s.parts.find((m) => m.id === p.id);
    return part ? movedShape(p, part, all) : p;
  });
}

const moved = (a: FloorMapShape, b: FloorMapShape) => {
  const ca = centerMM(a);
  const cb = centerMM(b);
  return Math.hypot(ca.x - cb.x, ca.y - cb.y);
};

// Standing things that can be dragged on the floor: not doors and windows, not what hangs from the ceiling or on the
// wall above the floor (they slide along their wall, another law), not rugs (they go under the skirting).
const STANDING = ALL_OBJECTS.filter(
  (d) => !d.wallBehavior.penetratesWall && d.wallBehavior.mount !== 'ceiling' && !(d.wallBehavior.defaultElevationMM > 0) && d.grammar?.kind !== 'rug'
);
const TURNS = [0, 90, 180, 270];

test('every sort alone: dragged toward the wall and past it, it keeps its turn, stays in its room and never enters the wall', () => {
  const b: Broken = {};
  for (const def of STANDING) {
    for (const rot of TURNS) {
      const name = `${def.id}@${rot}`;
      const half = Math.max(def.dimensions.width, def.dimensions.depth) / 2;
      const thing = object('o', def.id, FACE - half - 600, 3000, { rotation: rot });
      const steps = drag([thing], 'o', 3600);
      const end = steps[steps.length - 1][0];
      const endRot = objectPlacement(end).rotation;
      if (((endRot - rot) % 360 + 360) % 360 > 0.5) broke(b, 'L2', `${name}→${Math.round(endRot)}°`);
      const box = clearBoxOf(end);
      if (box && (mm(box).maxX > FACE + 0.5)) broke(b, 'L3', `${name} slutar x ${Math.round(mm(box).minX)}–${Math.round(mm(box).maxX)}`);
      if (steps.some((st) => { const bx = clearBoxOf(st[0]); return bx ? inWall(mm(bx)) : false; })) broke(b, 'L4', name);
      const second = again([end], 'o')[0];
      if (moved(second, end) > 0.5 || Math.abs(objectPlacement(second).rotation - endRot) > 0.5) broke(b, 'L5', `${name} ${moved(second, end).toFixed(0)} mm`);
      let prev = thing;
      for (const st of steps) {
        if (moved(st[0], prev) > 25 + 150 + 1) {
          broke(b, 'L6', `${name} ${moved(st[0], prev).toFixed(0)} mm`);
          break;
        }
        prev = st[0];
      }
    }
  }
  const laws = ['L2', 'L3', 'L4', 'L5', 'L6'].filter((l) => b[l]?.length);
  assert.equal(laws.length, 0, `\n${STANDING.length} sorter × ${TURNS.length} vridningar\n` + laws.map((l) => report(b, l)).join('\n'));
});

test('a thing that sits with its back to the wall stays on it when dragged along it', () => {
  const b: Broken = {};
  for (const def of STANDING.filter((d) => d.wallBehavior.attachesToWall)) {
    const snapped = trySnapObjectToWall(def, { x: (FACE - def.dimensions.depth / 2) * K, y: 3000 * K }, [wall], null, reach.capture);
    if (!snapped) continue;
    const thing = object('o', def.id, snapped.center.x / K, snapped.center.y / K, { rotation: snapped.rotation }, { wallRelative: snapped.wallRelative });
    // Along the wall: the hand goes south 800 mm, a little out into the room as hands do.
    let now = [thing];
    let attached = true;
    for (let k = 1; k <= 32; k++) {
      const s = settleUnit({ lead: now[0], members: [], target: { x: snapped.center.x - 40 * K, y: snapped.center.y + k * 25 * K }, shapes: [...now, wall], planId: null, attached, free: false, reach });
      attached = s.attached;
      now = [movedShape(now[0], s.parts[0], [...now, wall])];
    }
    const end = now[0];
    if (!end.wallRelative?.wallId || Math.abs(objectPlacement(end).rotation - snapped.rotation) > 0.5) broke(b, 'L2', `${def.id} ${end.wallRelative ? '' : 'släppte väggen '}${Math.round(objectPlacement(end).rotation)}°`);
  }
  assert.equal(b.L2?.length ?? 0, 0, report(b, 'L2'));
});

/** A bed cabinet of four boards: two sides, a shelf between them and a lid on top (Carl's, 8 dec), turned `rot`. */
function furniture(cx: number, cy: number, rot: number): FloorMapShape[] {
  const local = [
    { id: 'left', x: -390.5, y: 0, w: 19, d: 600, h: 800, b: 0 },
    { id: 'right', x: 390.5, y: 0, w: 19, d: 600, h: 800, b: 0 },
    { id: 'shelf', x: 0, y: 0, w: 762, d: 600, h: 19, b: 300 },
    { id: 'lid', x: 0, y: 0, w: 800, d: 600, h: 19, b: 800 },
  ];
  const r = (rot * Math.PI) / 180;
  return local.map((p, i) =>
    object(p.id, 'custom_box', cx + p.x * Math.cos(r) - p.y * Math.sin(r), cy + p.x * Math.sin(r) + p.y * Math.cos(r), {
      rotation: rot,
      customWidthMM: p.w,
      customDepthMM: p.d,
      elevationHeight: p.h,
      elevationBottom: p.b,
    }, { groupId: 'g', isGroupLeader: i === 3 })
  );
}

const layout = (parts: FloorMapShape[]) => {
  const ref = centerMM(parts[0]);
  return parts.map((p) => {
    const c = centerMM(p);
    return { dx: c.x - ref.x, dy: c.y - ref.y, rot: objectPlacement(p).rotation, bottom: clearBoxOf(p)!.bottom };
  });
};

test('a piece of furniture held by any part: it keeps together, keeps its turn, and stops at the wall in its room', () => {
  const b: Broken = {};
  for (const rot of TURNS) {
    for (const lead of ['left', 'right', 'shelf', 'lid']) {
      const name = `möbel@${rot} i ${lead}`;
      const start = furniture(1500, 3000, rot);
      const before = layout(start);
      const steps = drag(start, lead, 3600);
      const end = steps[steps.length - 1];
      const after = layout(end);
      const off = before.findIndex((p, i) => Math.abs(p.dx - after[i].dx) > 1 || Math.abs(p.dy - after[i].dy) > 1 || Math.abs(p.rot - after[i].rot) > 0.5 || Math.abs(p.bottom - after[i].bottom) > 1);
      if (off >= 0) broke(b, 'L1', `${name}: ${end[off].id} flyttad`);
      if (end.some((p) => Math.abs(objectPlacement(p).rotation - rot) > 0.5)) broke(b, 'L2', name);
      if (end.some((p) => mm(clearBoxOf(p)!).maxX > FACE + 0.5)) broke(b, 'L3', name);
      if (steps.some((st) => st.some((p) => inWall(mm(clearBoxOf(p)!))))) broke(b, 'L4', name);
      const second = again(end, lead);
      if (second.some((p, i) => moved(p, end[i]) > 0.5)) broke(b, 'L5', name);
    }
  }
  const laws = ['L1', 'L2', 'L3', 'L4', 'L5'].filter((l) => b[l]?.length);
  assert.equal(laws.length, 0, '\n' + laws.map((l) => report(b, l)).join('\n'));
});

test('a row of base units on the wall, moved together along it, stays on the wall in one piece', () => {
  const def = ALL_OBJECTS.find((d) => d.id === 'base_cabinet')!;
  const row = [2000, 2600].map((y, k) => {
    const s = trySnapObjectToWall(def, { x: (FACE - 300) * K, y: y * K }, [wall], null, reach.capture)!;
    return object(`u${k}`, def.id, s.center.x / K, s.center.y / K, { rotation: s.rotation }, { wallRelative: s.wallRelative });
  });
  const before = layout(row);
  let now = row;
  for (let k = 1; k <= 20; k++) {
    const lead = now[0];
    const at = objectPlacement(row[0]).center;
    const s = settleUnit({ lead, members: now.slice(1), target: { x: at.x, y: at.y + k * 25 * K }, shapes: [...now, wall], planId: null, attached: true, free: false, reach });
    now = now.map((p) => movedShape(p, s.parts.find((m) => m.id === p.id)!, [...now, wall]));
  }
  assert.ok(now.every((p) => p.wallRelative?.wallId === 'w'), 'every unit still on the wall');
  assert.deepEqual(layout(now).map((p) => Math.round(p.dy)), before.map((p) => Math.round(p.dy)));
  assert.ok(Math.abs(centerMM(now[0]).y - centerMM(row[0]).y - 500) < 1, `moved 500 mm along, got ${centerMM(now[0]).y - centerMM(row[0]).y}`);
});

test('a furniture along the wall turned a quarter where it stands slides out of the wall, as one (blind review 8 dec)', () => {
  // Turned 90: 600 across x, its right face on the wall face.
  const before = furniture(FACE - 300, 3000, 90);
  // The same furniture turned back to 0 about its middle: 800 across x, 100 mm into the wall.
  const after = furniture(FACE - 300, 3000, 0);
  const shift = unitTurnShift(before, after, [...before, wall], null);
  const moved = after.map((p) => {
    const c = objectPlacement(p).center;
    return movedShape(p, { id: p.id, center: { x: c.x + shift.x, y: c.y + shift.y }, rotation: objectPlacement(p).rotation, wallRelative: null }, [wall]);
  });
  assert.ok(moved.every((p) => mm(clearBoxOf(p)!).maxX <= FACE + 0.5), `out of the wall, its right face at ${Math.max(...moved.map((p) => mm(clearBoxOf(p)!).maxX))}`);
  assert.ok(Math.abs(shift.x / K + 100) < 1, `slid 100 mm, got ${shift.x / K}`);
});

test('a base unit dragged along its row stops at the next unit, never in it nor past it (renofine-5e 8 dec, the dishwasher)', () => {
  const def = (id: string) => ALL_OBJECTS.find((d) => d.id === id)!;
  const at = (id: string, k: string, y: number) => {
    const s = trySnapObjectToWall(def(id), { x: (FACE - 300) * K, y: y * K }, [wall], null, reach.capture)!;
    return object(k, id, s.center.x / K, s.center.y / K, { rotation: s.rotation }, { wallRelative: s.wallRelative });
  };
  // Along the wall (south is +y): a unit, the dishwasher, the unit the hand holds.
  const row = [at('base_cabinet', 'a', 1600), at('base_cabinet', 'dw', 2200), at('base_cabinet', 'held', 3100)];
  let now = row;
  let attached = true;
  const start = objectPlacement(row[2]).center;
  for (let k = 1; k <= 4; k++) {
    const held = now.find((p) => p.id === 'held')!;
    const s = settleUnit({ lead: held, members: [], target: { x: start.x, y: start.y - k * 300 * K }, shapes: [...now, wall], planId: null, attached, free: false, reach });
    attached = s.attached;
    now = now.map((p) => (p.id === 'held' ? movedShape(p, s.parts[0], [...now, wall]) : p));
    if (k === 4) assert.equal(s.stoppedBy, 'dw', 'says what it stopped against');
  }
  const held = now.find((p) => p.id === 'held')!;
  const dw = now.find((p) => p.id === 'dw')!;
  assert.ok(Math.abs(held.wallRelative!.distanceFromWallStart - (dw.wallRelative!.distanceFromWallStart + dw.wallRelative!.width)) < 1, `against the dishwasher's end: held ${held.wallRelative!.distanceFromWallStart}, dishwasher ends ${dw.wallRelative!.distanceFromWallStart + dw.wallRelative!.width}`);
});

test('slid along its wall looked at nearly level (3D), a thing stops at the next unit, never past it (hung-along-wall-stops)', () => {
  const def = (id: string) => ALL_OBJECTS.find((d) => d.id === id)!;
  const at = (id: string, k: string, y: number) => {
    const s = trySnapObjectToWall(def(id), { x: (FACE - 300) * K, y: y * K }, [wall], null, reach.capture)!;
    return object(k, id, s.center.x / K, s.center.y / K, { rotation: s.rotation }, { wallRelative: s.wallRelative });
  };
  const row = [at('wall_cabinet', 'a', 1600), at('wall_cabinet', 'b', 3100)];
  const [a, b] = row;
  // The hand jumps b clean over a, to well before a's start: it stops against a's end.
  const jump = { ...b.wallRelative!, distanceFromWallStart: a.wallRelative!.distanceFromWallStart - 800 };
  const slid = slideAlongWall(b, jump, [...row, wall], false);
  assert.equal(slid.stopId, 'a', 'says what it stopped against');
  assert.ok(Math.abs(slid.start - (a.wallRelative!.distanceFromWallStart + a.wallRelative!.width)) < 1, `against a's end, got ${slid.start}`);
  // Cmd (free) slides through.
  assert.equal(slideAlongWall(b, jump, [...row, wall], true).start, jump.distanceFromWallStart);
  // Dragged as one row (a selected with b): a moves with it, so a never stops it (code review 14 dec).
  assert.equal(slideAlongWall(b, jump, [...row, wall], false, new Set(['a'])).stopId, null, 'its own row-mate is no obstacle');
});

// Carl 10 dec: a switch dragged along its wall went on past the meeting wall into the next room, and could stop in a
// door. Laws for every sort that belongs against a wall, standing or hung.
const ON_WALL = ALL_OBJECTS.filter((d) => d.wallBehavior.attachesToWall && !d.wallBehavior.penetratesWall && d.wallBehavior.mount !== 'ceiling');
const DOOR = { id: 'door', type: 'opening', openingKind: 'door', parentWallId: 'w', positionOnWall: 0.5, coordinates: { x1: 0, y1: 0, x2: 0, y2: 0 }, metadata: { widthMM: 900 } } as unknown as FloorMapShape;

function along(def: (typeof ON_WALL)[number], fromY: number, hand: (i: number) => { x: number; y: number }, steps: number, extra: FloorMapShape[]) {
  const snapped = trySnapObjectToWall(def, { x: (FACE - def.dimensions.depth / 2) * K, y: fromY * K }, [wall], null, reach.capture);
  if (!snapped) return null;
  let now = object('o', def.id, snapped.center.x / K, snapped.center.y / K, { rotation: snapped.rotation }, { wallRelative: snapped.wallRelative });
  let attached = true;
  const seen: FloorMapShape[] = [];
  for (let i = 1; i <= steps; i++) {
    const all = [now, wall, ...extra];
    const at = hand(i);
    const s = settleUnit({ lead: now, members: [], target: { x: at.x * K, y: at.y * K }, shapes: all, planId: null, attached, free: false, reach, hand: { x: 0, y: 25 * K } });
    attached = s.attached;
    const part = s.parts.find((m) => m.id === 'o');
    if (part) now = movedShape(now, part, all);
    seen.push(now);
  }
  return seen;
}

test('L7 Inte i en öppning: dragged along its wall across a door, a thing never stands in the door at its height, and ends past it', () => {
  const b: Broken = {};
  for (const def of ON_WALL) {
    const x = FACE - def.dimensions.depth / 2;
    const steps = along(def, 2500, (i) => ({ x, y: 2500 + i * 25 }), 120, [DOOR]);
    if (!steps) continue;
    for (const st of steps) {
      const rel = st.wallRelative;
      if (!rel?.wallId) continue;
      const bottom = rel.elevationBottom ?? 0;
      if (bottom >= 2100) continue;
      if (Math.min(rel.distanceFromWallStart + rel.width, 4450) - Math.max(rel.distanceFromWallStart, 3550) > 1) {
        broke(b, 'L7', `${def.id} i dörren vid ${Math.round(rel.distanceFromWallStart)}`);
        break;
      }
    }
  }
  assert.equal(b.L7?.length ?? 0, 0, report(b, 'L7'));
});

// Kodgranskningen 13 dec: past the door's middle the jump put it at the door's far jamb, where a unit already stood.
// Only things that clash: a socket or switch flat on the wall is no neighbour to stop at (clearanceOthersWithIds).
const CLASHES = ON_WALL.filter((d) => d.category !== 'electrical_outlet' && d.category !== 'electrical_switch' && d.dimensions.depth > FLAT_ON_WALL_MM);

test('L7b Inte i grannen bortom dörren: across a door with a unit against its far jamb, a thing never ends inside that unit', () => {
  const b: Broken = {};
  for (const def of CLASHES) {
    const x = FACE - def.dimensions.depth / 2;
    const placed = trySnapObjectToWall(def, { x: x * K, y: (4450 + def.dimensions.width / 2 + 1) * K }, [wall], null, reach.capture);
    if (!placed) continue;
    const next = object('n', def.id, placed.center.x / K, placed.center.y / K, { rotation: placed.rotation }, { wallRelative: placed.wallRelative });
    const steps = along(def, 2500, (i) => ({ x, y: 2500 + i * 25 }), 80, [DOOR, next]);
    if (!steps) continue;
    const n = next.wallRelative!;
    for (const st of steps) {
      const rel = st.wallRelative;
      if (!rel?.wallId || rel.wallId !== n.wallId) continue;
      if ((rel.perpendicularOffset >= 0) !== (n.perpendicularOffset >= 0)) continue;
      const vertical = Math.min((rel.elevationBottom ?? 0) + (rel.height ?? 0), (n.elevationBottom ?? 0) + (n.height ?? 0)) - Math.max(rel.elevationBottom ?? 0, n.elevationBottom ?? 0);
      if (vertical <= 1) continue;
      if (Math.min(rel.distanceFromWallStart + rel.width, n.distanceFromWallStart + n.width) - Math.max(rel.distanceFromWallStart, n.distanceFromWallStart) > 1) {
        broke(b, 'L7b', `${def.id} i grannen vid ${Math.round(rel.distanceFromWallStart)}`);
        break;
      }
    }
  }
  assert.equal(b.L7b?.length ?? 0, 0, report(b, 'L7b'));
});

test('L8 Runt hörnet: a thing on a wall, taken toward the wall that meets it in the same room, goes onto that wall', () => {
  const b: Broken = {};
  // The meeting wall runs east–west at y 6 000 and ends in the long wall, which goes on into the next room.
  const meeting = { id: 'm', type: 'wall', thicknessMM: 120, heightMM: 2400, coordinates: { x1: 0, y1: 6000 * K, x2: 3000 * K, y2: 6000 * K } } as unknown as FloorMapShape;
  for (const def of ON_WALL) {
    const x = FACE - def.dimensions.depth / 2;
    const toFace = 5940 - def.dimensions.depth / 2;
    // The hand goes along the long wall to the corner, then along the meeting wall into the room's corner and on.
    const steps = along(def, 4500, (i) => (i <= 56 ? { x, y: Math.min(toFace, 4500 + i * 25) } : { x: x - (i - 56) * 25, y: toFace }), 110, [meeting]);
    if (!steps) continue;
    const end = steps[steps.length - 1];
    if (end.wallRelative?.wallId !== 'm') broke(b, 'L8', `${def.id} på ${end.wallRelative?.wallId ?? 'ingen vägg'}`);
  }
  assert.equal(b.L8?.length ?? 0, 0, report(b, 'L8'));
});

test('L9 Tillsammans runt hörnet: things on one wall, moved together toward the wall that meets it, go onto it together, turned with it, at their heights and spacing (Carl 17 dec)', () => {
  const b: Broken = {};
  const meeting = { id: 'm', type: 'wall', thicknessMM: 120, heightMM: 2400, coordinates: { x1: 0, y1: 6000 * K, x2: 3000 * K, y2: 6000 * K } } as unknown as FloorMapShape;
  let tried = 0;
  for (const def of ON_WALL) {
    const w = def.dimensions.width;
    if (w > 1400) continue;
    const at = (y: number, bottom: number) => {
      const s = trySnapObjectToWall(def, { x: (FACE - def.dimensions.depth / 2) * K, y: y * K }, [wall], null, reach.capture);
      if (!s) return null;
      return object(`p${y}`, def.id, s.center.x / K, s.center.y / K, { rotation: s.rotation }, { wallRelative: { ...s.wallRelative, elevationBottom: bottom } });
    };
    const lead = at(4000, 1200);
    const member = at(4000 - w - 200, 1600);
    if (!lead || !member) continue;
    const toFace = 5940 - def.dimensions.depth / 2;
    const x = FACE - def.dimensions.depth / 2;
    let now = [lead, member];
    let attached = true;
    for (let i = 1; i <= 110; i++) {
      const hand = i <= 56 ? { x, y: Math.min(toFace, 4000 + i * 25) } : { x: x - (i - 56) * 25, y: toFace };
      const shapes = [...now, wall, meeting];
      const s = settleUnit({ lead: now[0], members: now.slice(1), target: { x: hand.x * K, y: hand.y * K }, shapes, planId: null, attached, free: false, reach });
      attached = s.attached;
      now = now.map((p) => movedShape(p, s.parts.find((m) => m.id === p.id)!, shapes));
    }
    const [l, m] = now;
    if (l.wallRelative?.wallId !== 'm') continue; // L8 answers for the lead
    tried++;
    if (m.wallRelative?.wallId !== 'm') broke(b, 'L9', `${def.id}: den andra på ${m.wallRelative?.wallId ?? 'ingen vägg'}`);
    else {
      if (Math.abs(objectPlacement(l).rotation - objectPlacement(m).rotation) % 360 > 0.5) broke(b, 'L9', `${def.id}: olika vridning`);
      if (m.wallRelative.elevationBottom !== 1600 || l.wallRelative.elevationBottom !== 1200) broke(b, 'L9', `${def.id}: höjden`);
      const gap = Math.abs(l.wallRelative.distanceFromWallStart - m.wallRelative.distanceFromWallStart);
      if (Math.abs(gap - (w + 200)) > 1) broke(b, 'L9', `${def.id}: avståndet ${Math.round(gap)}`);
      if (Math.abs(l.wallRelative.perpendicularOffset - m.wallRelative.perpendicularOffset) > 1) broke(b, 'L9', `${def.id}: ut från väggen`);
    }
  }
  assert.ok(tried > 20, `L9 tried only ${tried} sorts`);
  assert.equal(b.L9?.length ?? 0, 0, report(b, 'L9'));
});

// A wall at 45° across the room's far side (Carl 17 dec: "dra den till en diagonal vägg ... så kan hyllan och böckerna
// snappas alltså vridas enligt den nya önskade väggens riktning"): the line x + y = 5 000 mm, this room on its + side.
const diagonal = { id: 'd', type: 'wall', thicknessMM: 120, heightMM: 2400, coordinates: { x1: 0, y1: 5000 * K, x2: 3200 * K, y2: 1800 * K } } as unknown as FloorMapShape;
/** Where a thing `depth` deep stands with its back on the diagonal wall, before the point (1 000, 4 000) on its line. */
const onDiagonal = (depth: number) => {
  const out = (60 + depth / 2) / Math.SQRT2;
  return { x: 1000 + out, y: 4000 + out };
};

test('L10 Till nästa vägg tvärs över rummet: a thing that sat with its back to a wall, taken across the room to a wall at 45°, goes onto it turned with it (Carl 17 dec)', () => {
  const b: Broken = {};
  let tried = 0;
  for (const def of ON_WALL) {
    // A bed or a corner sofa is deeper than the way across this room is long: it never leaves the first wall here.
    if (def.dimensions.depth > 1000) continue;
    const start = trySnapObjectToWall(def, { x: (FACE - def.dimensions.depth / 2) * K, y: 4000 * K }, [wall], null, reach.capture);
    if (!start) continue;
    let now = object('o', def.id, start.center.x / K, start.center.y / K, { rotation: start.rotation }, { wallRelative: start.wallRelative });
    const from = centerMM(now);
    const to = onDiagonal(def.dimensions.depth);
    const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 25);
    let attached = true;
    for (let i = 1; i <= steps; i++) {
      const at = { x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps };
      const all = [now, wall, diagonal];
      const s = settleUnit({ lead: now, members: [], target: { x: at.x * K, y: at.y * K }, shapes: all, planId: null, attached, backToWall: true, free: false, reach });
      attached = s.attached;
      now = movedShape(now, s.parts[0], all);
    }
    const want = trySnapObjectToWall(def, { x: to.x * K, y: to.y * K }, [diagonal], null, reach.capture);
    if (!want) continue;
    tried++;
    if (now.wallRelative?.wallId !== 'd') broke(b, 'L10', `${def.id} på ${now.wallRelative?.wallId ?? 'ingen vägg'} ${Math.round(objectPlacement(now).rotation)}°`);
    else if (((objectPlacement(now).rotation - want.rotation) % 360 + 360) % 360 > 0.5) broke(b, 'L10', `${def.id} ${Math.round(objectPlacement(now).rotation)}° ≠ ${Math.round(want.rotation)}°`);
  }
  assert.ok(tried > 20, `L10 tried only ${tried} sorts`);
  assert.equal(b.L10?.length ?? 0, 0, report(b, 'L10'));
});

test('L11 Tillsammans tvärs över rummet: things on one wall, settled from where they hung (the plan drag), go onto the 45° wall together, turned, at their heights and spacing (Carl 17 dec)', () => {
  const b: Broken = {};
  let tried = 0;
  for (const def of ON_WALL) {
    const w = def.dimensions.width;
    if (w > 1400) continue;
    const at = (id: string, y: number, bottom: number) => {
      const s = trySnapObjectToWall(def, { x: (FACE - def.dimensions.depth / 2) * K, y: y * K }, [wall], null, reach.capture);
      return s ? object(id, def.id, s.center.x / K, s.center.y / K, { rotation: s.rotation }, { wallRelative: { ...s.wallRelative, elevationBottom: bottom } }) : null;
    };
    const lead = at('l', 4000, 1200);
    const member = at('m', 4000, 1700);
    if (!lead || !member) continue;
    const from = centerMM(lead);
    const to = onDiagonal(def.dimensions.depth);
    const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 25);
    let now = [lead, member];
    for (let i = 1; i <= steps; i++) {
      const hand = { x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps };
      const shapes = [...now, wall, diagonal];
      // As SelectTool.dragUnit: the parts as they hung when the drag began, every step.
      const s = settleUnit({ lead, members: [member], target: { x: hand.x * K, y: hand.y * K }, shapes, planId: null, attached: false, backToWall: true, free: false, reach });
      now = [lead, member].map((p) => movedShape(p, s.parts.find((m) => m.id === p.id)!, shapes));
    }
    const [l, m] = now;
    if (l.wallRelative?.wallId !== 'd') continue; // L10 answers for the lead
    tried++;
    if (m.wallRelative?.wallId !== 'd') broke(b, 'L11', `${def.id}: den andra på ${m.wallRelative?.wallId ?? 'ingen vägg'}`);
    else {
      if (Math.abs(objectPlacement(l).rotation - objectPlacement(m).rotation) % 360 > 0.5) broke(b, 'L11', `${def.id}: olika vridning`);
      if (Math.abs((m.wallRelative.elevationBottom ?? 0) - (l.wallRelative.elevationBottom ?? 0) - 500) > 1) broke(b, 'L11', `${def.id}: höjden ${l.wallRelative.elevationBottom}/${m.wallRelative.elevationBottom}`);
      if (Math.abs(l.wallRelative.distanceFromWallStart - m.wallRelative.distanceFromWallStart) > 1) broke(b, 'L11', `${def.id}: isär längs väggen`);
    }
  }
  assert.ok(tried > 20, `L11 tried only ${tried} sorts`);
  assert.equal(b.L11?.length ?? 0, 0, report(b, 'L11'));
});
