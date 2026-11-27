/**
 * Självkontroll A (BACKLOG import-questions-on-canvas v2): what an imported
 * plan can tell is wrong about itself, without looking at the drawing.
 *
 * Where the answer is given it is fixed without asking: a wall read twice
 * becomes one (its doors move to the wall that stays), an opening whose wall
 * is gone goes. Where it is not, the thing becomes one row in the questions
 * panel, with the one button that fixes it: a room far bigger than its kind
 * ("Bastu 29 m²"), a room that leaked over another (a pocket the reader could not
 * close because it missed the wall between them: HALL 2 over kök and badrum, 22 okt),
 * furnishing that lies outside every room. These come before
 * the reader's own questions, since they are about mistakes, not gaps.
 */

import i18n from '@/i18n/config';
import { toast } from 'sonner';
import type { FloorMapShape, PolygonCoordinates } from '../types';
import { useFloorMapStore } from '../store';
import { typicalParts } from '@/lib/rasterPlan/picturePlan';
import { roomTypeFromName } from '../utils/roomType';
import { execute } from './core/commands';
import { inlinePairs } from './review/planReview';
import { mmToWorld } from './core/units';
import { shapeBounds } from './geometry/bounds';
import { projectOntoWall, wallFrame, type WallFrame } from './geometry/openingGeometry';
import type { ImportQuestion } from './importQuestions';
import { cutAway, roomOverlaps } from '../utils/roomOverlaps';

const t = (key: string, fallback: string, opts?: Record<string, unknown>) => i18n.t(key, fallback, opts) as string;

/** Two walls this close to parallel can be the same wall (sin 3°). */
const PARALLEL = Math.sin((3 * Math.PI) / 180);
/** How far the shorter wall's ends may reach past the longer one's and still lie on it, mm. */
const OVERHANG_MM = 50;
/** A room this many times bigger than its kind usually is has taken in something that is not it. */
const OVERSIZE = 3;
/** Furnishing this far from every room is a stray from the drawing's margin, mm. */
const NEAR_ROOM_MM = 600;

/** Answers the check rows offer; the panel keys its buttons by these. */
export const CHECK = { reshape: 'reshape', remove: 'remove', fine: 'fine', cut: 'cut' } as const;

const isWall = (s: FloorMapShape) => s.type === 'wall';

/** Does every point of `inner` lie on `outer`, within the walls' thickness? */
function liesOn(inner: WallFrame, outer: WallFrame): boolean {
  if (Math.abs(inner.u.x * outer.u.y - inner.u.y * outer.u.x) > PARALLEL) return false;
  const reach = Math.max(inner.halfThickness, outer.halfThickness);
  const over = mmToWorld(OVERHANG_MM) / outer.length;
  const at = [inner.a, inner.b].map((p) => {
    const rel = { x: p.x - outer.a.x, y: p.y - outer.a.y };
    return {
      along: (rel.x * outer.u.x + rel.y * outer.u.y) / outer.length,
      across: Math.abs(rel.x * outer.n.x + rel.y * outer.n.y),
    };
  });
  if (!at.every((p) => p.along >= -over && p.along <= 1 + over && p.across <= reach)) return false;
  // Not a short piece that only continues it: most of the inner wall lies along the outer one.
  const shared = Math.min(1, Math.max(at[0].along, at[1].along)) - Math.max(0, Math.min(at[0].along, at[1].along));
  return shared * outer.length >= 0.8 * inner.length;
}

/**
 * Walls drawn on top of another: each pair as the one that goes and the one
 * that stays. At least one of the two came with this import (a plan imported
 * onto a plan drawn by hand doubles its walls). A room boundary lying on a
 * real wall goes; otherwise the shorter goes, since the longer covers it.
 */
export function doubledWalls(shapes: FloorMapShape[], mine: Set<string>): { drop: FloorMapShape; keep: FloorMapShape }[] {
  const walls = shapes.filter(isWall);
  const frames = new Map(walls.map((w) => [w.id, wallFrame(w)]));
  const gone = new Set<string>();
  const out: { drop: FloorMapShape; keep: FloorMapShape }[] = [];
  for (let i = 0; i < walls.length; i++) {
    for (let j = i + 1; j < walls.length; j++) {
      const a = walls[i], b = walls[j];
      if (gone.has(a.id) || gone.has(b.id)) continue;
      if (!mine.has(a.id) && !mine.has(b.id)) continue;
      if ((a.planId ?? null) !== (b.planId ?? null)) continue;
      const fa = frames.get(a.id), fb = frames.get(b.id);
      if (!fa || !fb) continue;
      const boundary = (w: FloorMapShape) => w.metadata?.wallKind === 'boundary';
      // The one that goes must lie wholly on the one that stays.
      const [drop, keep] =
        boundary(a) !== boundary(b) ? (boundary(a) ? [a, b] : [b, a]) : fa.length <= fb.length ? [a, b] : [b, a];
      if (!liesOn(frames.get(drop.id)!, frames.get(keep.id)!)) continue;
      const pair = { drop, keep };
      gone.add(pair.drop.id);
      out.push(pair);
    }
  }
  return out;
}

/**
 * Fix what has one answer, as part of the import's own Ångra step. Says what
 * it did in one line; nothing when nothing was wrong.
 */
export function tidyImport(importId: string): void {
  const shapes = useFloorMapStore.getState().shapes;
  const mine = new Set(shapes.filter((s) => s.metadata?.importId === importId).map((s) => s.id));
  const pairs = doubledWalls(shapes, mine);
  const changes: { id: string; updates: Partial<FloorMapShape> }[] = [];
  const drop: string[] = pairs.map((p) => p.drop.id);
  for (const { drop: from, keep } of pairs) {
    const ff = wallFrame(from)!, fk = wallFrame(keep)!;
    const widthOf = (o: FloorMapShape) => mmToWorld(Number(o.metadata?.widthMM ?? 900));
    const onKeep = shapes.filter((s) => s.type === 'opening' && s.parentWallId === keep.id);
    for (const o of shapes.filter((s) => s.type === 'opening' && s.parentWallId === from.id)) {
      const along = (o.positionOnWall ?? 0.5) * ff.length;
      const at = { x: ff.a.x + ff.u.x * along, y: ff.a.y + ff.u.y * along };
      const pos = projectOntoWall(at, fk).t;
      // The same door read on both walls: the one on the wall that stays is enough.
      const twin = onKeep.some((k) => Math.abs((k.positionOnWall ?? 0.5) - pos) * fk.length < (widthOf(k) + widthOf(o)) / 2);
      if (twin) drop.push(o.id);
      else changes.push({ id: o.id, updates: { parentWallId: keep.id, positionOnWall: pos } });
    }
  }
  const walls = new Set(shapes.filter(isWall).map((s) => s.id));
  const orphans = shapes.filter(
    (s) => mine.has(s.id) && s.type === 'opening' && s.parentWallId && !walls.has(s.parentWallId),
  );
  drop.push(...orphans.map((s) => s.id));
  if (changes.length) execute('shapes.update', { label: t('floormap.importChecks.step', 'Rätta importen'), changes });
  if (drop.length) execute('shape.delete', { ids: drop, confirmed: true });
  joinWallPieces(mine);
  if (!pairs.length && !orphans.length) return;
  const said = [
    pairs.length ? t('floormap.importChecks.doubled', '{{count}} dubbelritade väggar blev en var', { count: pairs.length }) : null,
    orphans.length ? t('floormap.importChecks.orphans', '{{count}} öppningar utan vägg togs bort', { count: orphans.length }) : null,
  ].filter(Boolean);
  toast.info(t('floormap.importChecks.tidied', 'Rättat i importen: {{what}}.', { what: said.join(', ') }));
}

/** Below this an imported wall is asked about ("Vägg här?", importQuestions WALL_INK): it keeps its own question. */
const ASKED_INK = 0.6;

/**
 * The import's walls cut where others meet them, made one again: alike walls end to end on one line are one wall,
 * and the wall meeting them stays a T (väggmodellen 27 okt; Carl 27 nov: "uppenbarligen en vägg hela sidan").
 * Silent, like a doubled wall made one: nothing is lost, and Ångra takes the import back whole. A piece the
 * drawing hardly draws is left alone, so its question stays about that piece. Walls that differ are asked about
 * in Se över ritningen instead.
 */
function joinWallPieces(mine: Set<string>): number {
  const asked = (s: FloorMapShape | undefined) => typeof s?.metadata?.inkShare === 'number' && (s.metadata.inkShare as number) < ASKED_INK;
  let joined = 0;
  const skip = new Set<string>();
  for (let i = 0; i < 500; i++) {
    const state = useFloorMapStore.getState();
    const byId = new Map(state.shapes.map((s) => [s.id, s]));
    const next = inlinePairs(state.shapes, state.currentPlanId).find(
      ([a, b]) => mine.has(a) && mine.has(b) && !asked(byId.get(a)) && !asked(byId.get(b)) && !skip.has(`${a}+${b}`),
    );
    if (!next) break;
    const kept = execute('wall.merge', { ids: next, label: t('floormap.importChecks.step', 'Rätta importen') });
    if (!kept) skip.add(next.join('+'));
    else joined++;
  }
  return joined;
}

const fmt = (n: number) => n.toLocaleString('sv-SE', { maximumFractionDigits: 1 });

/** The rows for what the plan cannot settle alone: oversized rooms first, then furnishing outside the rooms. */
export function checksFor(importId: string, shapes: FloorMapShape[], planId: string | null): ImportQuestion[] {
  const mine = shapes.filter((s) => s.metadata?.importId === importId && !s.metadata?.checked);
  const out: ImportQuestion[] = [];
  const leaked = leakedRooms(mine, shapes, planId);
  for (const { room, over, m2 } of leaked) {
    out.push({
      shapeId: room.id,
      also: over.map((r) => r.id),
      kind: 'room_leak',
      text: t('floormap.importChecks.roomLeak', '{{name}} rann ut över {{others}}, {{m2}} m². Läsningen missade troligen väggen mellan dem. Klipp bort delen som ligger över, eller rätta formen själv.', {
        name: room.name?.trim() || t('floormap.importChecks.thisRoom', 'Rummet'),
        others: over.map((r) => r.name?.trim() || t('floormap.importChecks.aRoom', 'ett rum')).join(', '),
        m2: fmt(m2),
      }),
      choices: [
        { id: CHECK.cut, label: t('floormap.importChecks.cut', 'Klipp bort det som ligger över') },
        { id: CHECK.reshape, label: t('floormap.importChecks.reshape', 'Rätta formen') },
        { id: CHECK.fine, label: t('floormap.importChecks.leakFine', 'Det stämmer') },
      ],
    });
  }
  const leakIds = new Set(leaked.map((l) => l.room.id));
  for (const room of mine.filter((s) => s.type === 'room' && !s.metadata?.importUnnamed && s.name && !leakIds.has(s.id))) {
    const typical = typicalParts(room.name!);
    const area = room.area ?? 0;
    if (typeof typical !== 'number' || area <= OVERSIZE * typical) continue;
    out.push({
      shapeId: room.id,
      kind: 'room_size',
      text: t('floormap.importChecks.roomSize', '{{name}} blev {{area}} m², men ett sådant rum brukar vara runt {{typical}} m². Har det fått med en yta som inte hör dit, rätta formen. Ser det rätt ut, är det kanske namnet som är fel.', {
        name: room.name,
        area: fmt(area),
        typical: fmt(typical),
      }),
      choices: [
        { id: CHECK.reshape, label: t('floormap.importChecks.reshape', 'Rätta formen') },
        { id: CHECK.fine, label: t('floormap.importChecks.sizeFine', 'Storleken stämmer') },
      ],
    });
  }
  // Furnishing outside every room is one row, however many: the same answer goes for all of it.
  const hasRooms = shapes.some((s) => s.type === 'room' && (s.coordinates as PolygonCoordinates)?.points?.length);
  // Near a room is the room's edge being off (a wardrobe against a wall the picture missed), not a stray from the margin.
  const near = mmToWorld(NEAR_ROOM_MM);
  const roomBoxes = shapes
    .filter((s) => s.type === 'room' && (!planId || !s.planId || s.planId === planId))
    .map((s) => shapeBounds(s))
    .filter((b): b is NonNullable<typeof b> => !!b);
  const outside = hasRooms
    ? mine.filter((s) => {
        const b = s.metadata?.fixtureKind ? shapeBounds(s) : null;
        return !!b && !roomBoxes.some((r) => b.minX - near < r.maxX && b.maxX + near > r.minX && b.minY - near < r.maxY && b.maxY + near > r.minY);
      })
    : [];
  if (outside.length) {
    const one = outside.length === 1;
    const name = outside[0].name || t('floormap.importChecks.thing', 'Det här');
    out.push({
      shapeId: outside[0].id,
      also: outside.slice(1).map((s) => s.id),
      kind: 'object_outside',
      text: one
        ? t('floormap.importChecks.outside', '{{name}} ligger utanför alla rum. Ofta är det något från ritningens kant, inte från bostaden.', { name })
        : t('floormap.importChecks.outsideMany', '{{count}} saker ligger utanför alla rum, bland annat {{name}}. Ofta är det något från ritningens kant, inte från bostaden.', { count: outside.length, name: name.toLowerCase() }),
      choices: [
        { id: CHECK.remove, label: one ? t('floormap.importChecks.remove', 'Ta bort det') : t('floormap.importChecks.removeMany', 'Ta bort alla {{count}}', { count: outside.length }) },
        { id: CHECK.fine, label: one ? t('floormap.importChecks.keepOutside', 'Låt det ligga') : t('floormap.importChecks.keepOutsideMany', 'Låt dem ligga') },
      ],
    });
  }
  return out;
}

/**
 * Imported rooms lying over another room on the plan, one row per room that leaked:
 * of two imported rooms the larger is the one that ran over, and a room already on
 * the plan is never the one asked about. Settled rooms (`checked`) are not asked again.
 */
export function leakedRooms(
  mine: FloorMapShape[],
  shapes: FloorMapShape[],
  planId: string | null
): { room: FloorMapShape; over: FloorMapShape[]; m2: number }[] {
  const mineIds = new Set(mine.filter((s) => s.type === 'room').map((s) => s.id));
  if (!mineIds.size) return [];
  const rooms = shapes.filter((s) => s.type === 'room' && !s.metadata?.detached && (!planId || !s.planId || s.planId === planId));
  const byRoom = new Map<string, { room: FloorMapShape; over: FloorMapShape[]; m2: number }>();
  for (const { a, b, m2 } of roomOverlaps(rooms)) {
    const aMine = mineIds.has(a.id), bMine = mineIds.has(b.id);
    if (!aMine && !bMine) continue;
    const [leaker, other] = aMine && bMine ? ((a.area ?? 0) >= (b.area ?? 0) ? [a, b] : [b, a]) : aMine ? [a, b] : [b, a];
    if (leaker.metadata?.checked) continue;
    const row = byRoom.get(leaker.id) ?? { room: leaker, over: [], m2: 0 };
    row.over.push(other);
    row.m2 += m2;
    byRoom.set(leaker.id, row);
  }
  return [...byRoom.values()].sort((x, y) => y.m2 - x.m2);
}

/** Answer a check row as one Ångra step. "Rätta formen" is handled by the panel, which owns the shaping. */
export function answerCheck(q: ImportQuestion, choiceId: string): void {
  const ids = new Set([q.shapeId, ...(q.also ?? [])]);
  const shapes = useFloorMapStore.getState().shapes.filter((s) => ids.has(s.id));
  if (!shapes.length) return;
  if (choiceId === CHECK.remove) {
    execute('shape.delete', { ids: shapes.map((s) => s.id), confirmed: true });
    return;
  }
  if (q.kind === 'room_leak' && choiceId === CHECK.cut) {
    // The leaked room loses what lies over the rooms it ran into, never a new room on top (blind review 22 okt).
    const room = shapes.find((s) => s.id === q.shapeId);
    const over = shapes.filter((s) => s.id !== q.shapeId);
    const cut = room && cutAway(room, over);
    if (room && cut) {
      execute('shapes.update', {
        label: t('floormap.importChecks.cutStep', 'Klipp bort det som ligger över'),
        changes: [{ id: room.id, updates: { coordinates: { ...(room.coordinates as object), points: cut.points }, area: Math.round(cut.m2 * 100) / 100, metadata: { ...room.metadata, checked: true } } }],
      });
      return;
    }
  }
  // Settled or skipped: asked no more. A leaked room's row is about that room alone; the rooms it ran over stay unmarked.
  const settled = q.kind === 'room_leak' ? shapes.filter((s) => s.id === q.shapeId) : shapes;
  execute('shapes.update', {
    label: t('floormap.importChecks.step', 'Rätta importen'),
    changes: settled.map((s) => ({ id: s.id, updates: { metadata: { ...s.metadata, checked: true } } })),
  });
}

/** "Rätt namn": an oversized room drawn right was misnamed. The name and its sort change, and the row is settled. */
export function renameChecked(q: ImportQuestion, name: string): void {
  const shape = useFloorMapStore.getState().shapes.find((s) => s.id === q.shapeId);
  if (!shape) return;
  const sort = roomTypeFromName(name);
  execute('shape.update', {
    id: shape.id,
    updates: { name, metadata: { ...shape.metadata, checked: true, ...(sort ? { roomType: sort } : {}) } },
  });
}
