/**
 * "Samma i resten av rummet?" — after a change to one surface, the others
 * like it that differ: the other walls facing the same room, the other units
 * of the same kind in the room. One mechanism for every surface: a builder
 * returns an offer (what, where, which targets), the panel shows it under the
 * control, and accepting applies to the chosen targets in ONE undo step.
 *
 * Offers are never blocking and never asked twice for the same change: the
 * panel drops the offer on the next change, on Escape, or when it closes.
 */

import type { FloorMapShape, WallSideFinish } from '../types';
import { execute } from '../editor/core/commands';
import { transaction } from '../editor/core/executor';
import { faceRooms, roomsBesideWall, sideFinish, sidesPaintLine, withSideFinish, WALL_SIDE_KEYS, type WallSideKey } from '../editor/geometry/wallSides';
import { getObjectDef, objectGrammarContext, objectPlacement } from '../editor/objects/objectModel';
import { objectSize, objectSizeUpdates } from '../editor/objects/objectSize';
import { hasDoors, plinthHeight } from '../objectLibrary/grammar/rules';
import { hasPlinthChoice, plinthRowPatches } from '../elevation/plinthRow';
import { useFloorMapStore } from '../store';
import { shownObjectName } from '../editor/objects/objectName';
import { isColdSpec } from '../objectLibrary/grammar/applianceRules';
import { paintLabel, samePaint, type PaintSpec } from '@/lib/paintColour';
import { pointInPolygon, updateRoomItemFinishForShape } from './roomItemLink';
import { wallKindOf } from './wallKind';
import { isGlassWall } from './wallGlass';

export interface SiblingTarget {
  id: string;
  /** What it is: "Vägg mot norr · 4 000 mm", "Underskåp 600". */
  label: string;
  /** What it has now, in words ("Benvit", "rummets färg", "Kakel 2 050"). */
  current: string;
  /** Left out of "Ja" and shown unticked under Välj… (a bathroom in the home's skirting question). */
  unpicked?: boolean;
  apply: () => void;
}

export interface SiblingOffer {
  /** Which control the offer belongs under (a panel may hold several). */
  anchor: string;
  /** i18n key + values for the question. */
  questionKey: string;
  questionFallback: string;
  values: Record<string, string | number>;
  targets: SiblingTarget[];
}

/** Apply an offer to some (or all) of its targets as one undo step. */
export function acceptOffer(offer: SiblingOffer, ids?: string[], label = 'Samma i resten av rummet'): void {
  const chosen = ids ? offer.targets.filter((t) => ids.includes(t.id)) : offer.targets;
  if (chosen.length === 0) return;
  transaction(label, () => chosen.forEach((t) => t.apply()));
}

// ── Wall faces facing one room ─────────────────────────────────────────

/** A wall face towards a room; `roomId` is set when the face is shared and this is the room's part of it. */
type Face = { wall: FloorMapShape; side: WallSideKey; roomId?: string | null };

/** Every wall face on the plan that faces `roomId`, a shared face's part included. */
export function facesOfRoom(roomId: string, shapes: FloorMapShape[], planId: string | null): Face[] {
  const faces: Face[] = [];
  for (const wall of shapes) {
    if (wall.type !== 'wall' || (planId && wall.planId && wall.planId !== planId)) continue;
    const rooms = roomsBesideWall(wall, shapes, planId);
    for (const side of WALL_SIDE_KEYS) {
      const parts = faceRooms(wall, side, shapes, planId);
      if (parts.length > 1) {
        if (parts.some((p) => p.room.id === roomId)) faces.push({ wall, side, roomId });
      } else if (rooms[side]?.id === roomId) faces.push({ wall, side });
    }
  }
  return faces;
}

const finishOf = (f: Face) => sideFinish(f.wall, f.side, f.roomId);

const faceKey = (f: Face) => `${f.wall.id}:${f.side}`;

export type Compass = 'north' | 'south' | 'east' | 'west';

/** Where in the room a face sits: the wall on the room's north side faces south into it. */
export function faceCompass(f: Face): Compass {
  const c = f.wall.coordinates as { x1: number; y1: number; x2: number; y2: number };
  const L = Math.hypot(c.x2 - c.x1, c.y2 - c.y1) || 1;
  const ux = (c.x2 - c.x1) / L, uy = (c.y2 - c.y1) / L;
  // The face's normal points into the room; the wall lies the other way (screen y runs south).
  const nx = f.side === 'front' ? -uy : uy, ny = f.side === 'front' ? ux : -ux;
  const wx = -nx, wy = -ny;
  return Math.abs(wx) > Math.abs(wy) ? (wx > 0 ? 'east' : 'west') : wy > 0 ? 'south' : 'north';
}
const lengthMM = (wall: FloorMapShape, worldToMm: (w: number) => number) => {
  const c = wall.coordinates as { x1: number; y1: number; x2: number; y2: number };
  return Math.round(worldToMm(Math.hypot(c.x2 - c.x1, c.y2 - c.y1)));
};

function setFace(face: Face, patch: Partial<WallSideFinish>): void {
  const sides = withSideFinish(face.wall, face.side, patch, face.roomId);
  const was = sidesPaintLine(face.wall.sides);
  const now = sidesPaintLine(sides);
  const treatmentColor = now ?? (face.wall.treatmentColor === was ? undefined : face.wall.treatmentColor);
  execute('shape.update', { id: face.wall.id, updates: { sides, treatmentColor } });
}

interface WallOfferInput {
  wall: FloorMapShape;
  side: WallSideKey;
  /** The room's part of a shared face; null on a face one room has. */
  roomId?: string | null;
  /** The panel's group the offer shows under (a shared face has one per room). */
  anchorKey?: string;
  shapes: FloorMapShape[];
  planId: string | null;
  worldToMm: (w: number) => number;
  /** "Norra väggen · 4 000 mm". */
  faceName: (compass: Compass, mm: number) => string;
  /** Names a colour for the "now has" column. */
  colourName: (hex: string | null | undefined, paint: PaintSpec | null | undefined) => string;
  bandName: (lower: WallSideFinish['lower']) => string;
}

/**
 * A wall that bounds the room, as against a shower glass or a half wall standing in it. Only those are offered as
 * "the room's other walls": a shower glass set to 2 000 never offers to lower the room's walls (nattvandraren 18 dec).
 */
const boundsRoom = (wall: FloorMapShape): boolean => wallKindOf(wall) === 'wall' && !isGlassWall(wall);

/** After a face's paint changed: the room's other faces with a different paint. */
export function wallPaintOffer(input: WallOfferInput): SiblingOffer | null {
  const { wall, side, shapes, planId } = input;
  const room = input.roomId ? shapes.find((s) => s.id === input.roomId) : roomsBesideWall(wall, shapes, planId)[side];
  if (!room) return null;
  const mine = sideFinish(wall, side, input.roomId);
  const hex = mine?.color ?? null;
  const paint = mine?.paint ?? null;
  if (!hex && !paintLabel(paint)) return null;
  const targets = facesOfRoom(room.id, shapes, planId)
    .filter((f) => faceKey(f) !== `${wall.id}:${side}` && boundsRoom(f.wall))
    .filter((f) => (finishOf(f)?.color ?? null) !== hex || !samePaint(finishOf(f)?.paint, paint))
    .map((f) => ({
      id: faceKey(f),
      label: input.faceName(faceCompass(f), lengthMM(f.wall, input.worldToMm)),
      current: input.colourName(finishOf(f)?.color, finishOf(f)?.paint),
      apply: () => setFace(f, { color: hex, paint }),
    }));
  if (targets.length === 0) return null;
  return {
    anchor: `paint:${input.anchorKey ?? side}`,
    questionKey: 'siblings.wallPaint',
    questionFallback: 'Samma färg på {{count}} till väggar i {{room}}?',
    values: { count: targets.length, room: room.name?.trim() || '' },
    targets,
  };
}

/** After a face's lower band changed: the room's other faces with a different band. */
export function wallBandOffer(input: WallOfferInput): SiblingOffer | null {
  const { wall, side, shapes, planId } = input;
  const room = input.roomId ? shapes.find((s) => s.id === input.roomId) : roomsBesideWall(wall, shapes, planId)[side];
  if (!room) return null;
  const lower = sideFinish(wall, side, input.roomId)?.lower ?? null;
  const same = (l: WallSideFinish['lower']) =>
    (l ?? null) === lower || (!!l && !!lower && l.material === lower.material && l.heightMM === lower.heightMM && (l.color ?? null) === (lower.color ?? null));
  const targets = facesOfRoom(room.id, shapes, planId)
    .filter((f) => faceKey(f) !== `${wall.id}:${side}` && boundsRoom(f.wall))
    .filter((f) => !same(finishOf(f)?.lower))
    .map((f) => ({
      id: faceKey(f),
      label: input.faceName(faceCompass(f), lengthMM(f.wall, input.worldToMm)),
      current: input.bandName(finishOf(f)?.lower),
      apply: () => setFace(f, { lower: lower ? { ...lower } : null }),
    }));
  if (targets.length === 0) return null;
  return {
    anchor: `band:${input.anchorKey ?? side}`,
    questionKey: lower ? 'siblings.wallBand' : 'siblings.wallBandOff',
    questionFallback: lower ? 'Samma nedre del på {{count}} till väggar i {{room}}?' : 'Ta bort nedre delen på {{count}} till väggar i {{room}}?',
    values: { count: targets.length, room: room.name?.trim() || '' },
    targets,
  };
}

/**
 * After a wall's height changed: the room's other walls with another height
 * (a built-down ceiling is set once, not wall by wall — Jossi's bathroom 2 250).
 * Height belongs to the wall, not the face, so each wall is offered once.
 */
export function wallHeightOffer(input: Omit<WallOfferInput, 'colourName' | 'bandName'>): SiblingOffer | null {
  const { wall, side, shapes, planId } = input;
  if (!boundsRoom(wall)) return null;
  const room = roomsBesideWall(wall, shapes, planId)[side];
  if (!room) return null;
  const heightMM = wall.heightMM ?? 2400;
  const seen = new Set([wall.id]);
  const targets = facesOfRoom(room.id, shapes, planId)
    .filter((f) => !seen.has(f.wall.id) && seen.add(f.wall.id) && boundsRoom(f.wall))
    .filter((f) => (f.wall.heightMM ?? 2400) !== heightMM)
    .map((f) => ({
      id: f.wall.id,
      label: input.faceName(faceCompass(f), lengthMM(f.wall, input.worldToMm)),
      current: `${(f.wall.heightMM ?? 2400).toLocaleString('sv-SE')} mm`,
      apply: () => execute('wall.setHeight', { ids: [f.wall.id], heightMM }),
    }));
  if (targets.length === 0) return null;
  return {
    anchor: 'height',
    questionKey: 'siblings.wallHeight',
    questionFallback: 'Samma höjd på {{count}} till väggar i {{room}}?',
    values: { count: targets.length, room: room.name?.trim() || '' },
    targets,
  };
}

// ── Objects of the same kind in the same room ──────────────────────────

/** The room an object stands in (by its placement centre). */
export function roomOf(shape: FloorMapShape, shapes: FloorMapShape[]): FloorMapShape | null {
  const { center } = objectPlacement(shape);
  return (
    shapes.find((s) => {
      if (s.type !== 'room' || (shape.planId && s.planId && s.planId !== shape.planId)) return false;
      const pts = (s.coordinates as { points?: { x: number; y: number }[] }).points;
      return !!pts && pts.length >= 3 && pointInPolygon(center, pts);
    }) ?? null
  );
}

interface ObjectOfferInput {
  shape: FloorMapShape;
  shapes: FloorMapShape[];
  colourName: (hex: string | null | undefined, paint: PaintSpec | null | undefined) => string;
  kindName: string;
  /** "köksfronter": what the question calls them when the change is to a kitchen front. */
  frontsName: string;
  /** Names each target by its own kind (a dishwasher among cabinets). */
  t: (key: string, fallback: string) => string;
}

const objectHex = (s: FloorMapShape) => (/^#[0-9a-f]{6}$/i.test(s.color ?? '') ? (s.color as string) : null);

/**
 * The room's objects of the same kind that wore the colour this object just
 * refined: the same code, now with a make (or a corrected make). They follow
 * without a second "Samma kulör på 3 till?" — the first answer already made
 * them one colour (blind review 5 nov, panels, fynd 4). A new code still asks.
 */
export function paintFollowers(
  shape: FloorMapShape,
  shapes: FloorMapShape[],
  before: { hex: string | null; paint: PaintSpec | null },
  after: PaintSpec | null,
): FloorMapShape[] {
  const code = before.paint?.code?.trim();
  if (!code || after?.code?.trim() !== code) return [];
  const def = getObjectDef(shape);
  const room = roomOf(shape, shapes);
  if (!def || !room) return [];
  return shapes.filter(
    (s) =>
      s.id !== shape.id &&
      getObjectDef(s)?.id === def.id &&
      objectHex(s) === before.hex &&
      samePaint(s.metadata?.paint as PaintSpec | undefined, before.paint) &&
      roomOf(s, shapes)?.id === room.id,
  );
}

/**
 * What wears the kitchen's fronts (Carl 1 dec: "ändra på alla skåp och fronter i hela köket ... front lucka på
 * diskmaskin, kyl och frys"): base, wall and tall cabinets, a dishwasher behind a panel, an integrated fridge or freezer.
 * A free-standing fridge or an oven has its own face; a wardrobe in an open plan is not the kitchen.
 */
export function wearsKitchenFront(shape: FloorMapShape): boolean {
  const spec = getObjectDef(shape)?.grammar;
  if (spec?.kind === 'cabinet') return true;
  if (spec?.kind === 'appliance' && spec.front === 'panel') return true;
  return isColdSpec(spec) && shape.metadata?.integrated === true;
}

/**
 * After an object's colour changed: the room's other objects like it with another colour. Like it is the same kind,
 * and for a kitchen front every kitchen front in the room, the upper cabinets and the panelled appliances too.
 */
export function objectPaintOffer({ shape, shapes, colourName, kindName, frontsName, t }: ObjectOfferInput): SiblingOffer | null {
  const def = getObjectDef(shape);
  const room = roomOf(shape, shapes);
  if (!def || !room) return null;
  const hex = objectHex(shape);
  const paint = (shape.metadata?.paint as PaintSpec | undefined) ?? null;
  const fronts = wearsKitchenFront(shape);
  const alike = (s: FloorMapShape) => (fronts ? wearsKitchenFront(s) : getObjectDef(s)?.id === def.id);
  const targets = shapes
    .filter((s) => s.id !== shape.id && alike(s) && roomOf(s, shapes)?.id === room.id)
    .filter((s) => objectHex(s) !== hex || !samePaint(s.metadata?.paint as PaintSpec | undefined, paint))
    .map((s) => ({
      id: s.id,
      label: shownObjectName(s.name, getObjectDef(s) ?? def, t, s),
      current: colourName(objectHex(s), s.metadata?.paint as PaintSpec | undefined),
      apply: () => {
        const finishColor = paintLabel(paint) ?? undefined;
        execute('shape.update', {
          id: s.id,
          updates: { color: hex ?? 'transparent', metadata: { ...s.metadata, paint: paint ?? undefined, finishColor } },
        });
        if ((s.metadata?.finishColor ?? undefined) !== finishColor) {
          void updateRoomItemFinishForShape(s.id, finishColor ?? '').catch(() => undefined);
        }
      },
    }));
  if (targets.length === 0) return null;
  return {
    anchor: 'paint',
    questionKey: 'siblings.objectPaint',
    questionFallback: 'Samma kulör på {{count}} till {{kind}} i {{room}}?',
    values: { count: targets.length, kind: (fronts ? frontsName : kindName).toLocaleLowerCase('sv-SE'), room: room.name?.trim() || '' },
    targets,
  };
}

// ── Handle and plinth on every front (dom 3 dec § 4.2, the kitchen's A6) ─────────────────────────────────

interface LookOfferInput {
  shape: FloorMapShape;
  shapes: FloorMapShape[];
  /** "köksfronter" / "skåp": what the question calls them. */
  kindName: string;
  /** Names the value for the "now has" column ("Knopp", "10 cm", "Ben"). */
  valueName: (value: string) => string;
  t: (key: string, fallback: string) => string;
}

const handleOf = (s: FloorMapShape) => (objectGrammarContext(s).handle as string | undefined) ?? 'bar';

/** After a front's handle changed: the room's other kitchen fronts with doors and another handle. */
export function objectHandleOffer({ shape, shapes, kindName, valueName, t }: LookOfferInput): SiblingOffer | null {
  const def = getObjectDef(shape);
  const room = roomOf(shape, shapes);
  if (!def || !room || !hasDoors(def.grammar)) return null;
  const handle = handleOf(shape);
  const alike = (s: FloorMapShape) => (wearsKitchenFront(shape) ? wearsKitchenFront(s) : getObjectDef(s)?.id === def.id);
  const targets = shapes
    .filter((s) => s.id !== shape.id && alike(s) && hasDoors(getObjectDef(s)?.grammar) && roomOf(s, shapes)?.id === room.id)
    .filter((s) => handleOf(s) !== handle)
    .map((s) => ({
      id: s.id,
      label: shownObjectName(s.name, getObjectDef(s) ?? def, t, s),
      current: valueName(handleOf(s)),
      apply: () => execute('shape.update', { id: s.id, updates: { metadata: { ...s.metadata, handle } } }),
    }));
  if (targets.length === 0) return null;
  return {
    anchor: 'handle',
    questionKey: 'siblings.objectHandle',
    questionFallback: 'Samma handtag på {{count}} till {{kind}} i {{room}}?',
    values: { count: targets.length, kind: kindName.toLocaleLowerCase('sv-SE'), room: room.name?.trim() || '' },
    targets,
  };
}

/**
 * After a plinth changed: the room's other units on a plinth with another height. The pick already went to the row
 * along the wall (PlinthRow); this is the kitchen's other walls and the island.
 */
export function objectPlinthOffer({ shape, shapes, kindName, valueName, t }: LookOfferInput): SiblingOffer | null {
  const def = getObjectDef(shape);
  const room = roomOf(shape, shapes);
  if (!def || !room || !hasPlinthChoice(shape)) return null;
  const mm = plinthHeight(objectGrammarContext(shape));
  const targets = shapes
    .filter((s) => s.id !== shape.id && hasPlinthChoice(s) && roomOf(s, shapes)?.id === room.id)
    .filter((s) => plinthHeight(objectGrammarContext(s)) !== mm)
    .map((s) => ({
      id: s.id,
      label: shownObjectName(s.name, getObjectDef(s) ?? def, t, s),
      current: valueName(String(plinthHeight(objectGrammarContext(s)))),
      apply: () => {
        for (const { id, updates } of plinthRowPatches([s.id], mm, useFloorMapStore.getState().shapes)) execute('shape.update', { id, updates });
      },
    }));
  if (targets.length === 0) return null;
  return {
    anchor: 'plinth',
    questionKey: 'siblings.objectPlinth',
    questionFallback: 'Samma sockel under {{count}} till {{kind}} i {{room}}?',
    values: { count: targets.length, kind: kindName.toLocaleLowerCase('sv-SE'), room: room.name?.trim() || '' },
    targets,
  };
}

// ── A measure on the room's others (dom 15 dec § 1.2) ─────────────────────────────────────────────────

export type OfferedMeasure = 'height' | 'depth' | 'bottom';

/**
 * After a cabinet's height, depth or height above the floor changed: the room's others of the same sort with another
 * value. The same sort is the same library card, or for the kitchen's fronts every one hung on the wall when this one
 * hangs, every one standing when it stands: a wall cabinet asks about wall cabinets, never about base cabinets. Width
 * is never offered: wider ones would run into each other.
 */
export function objectMeasureOffer({ shape, shapes, measure, kindName, t, hungBefore }: Omit<LookOfferInput, 'valueName'> & {
  measure: OfferedMeasure;
  /** Whether it hung above the floor before this change: a base cabinet raised 100 mm is still a base cabinet. */
  hungBefore?: boolean;
}): SiblingOffer | null {
  const def = getObjectDef(shape);
  const room = roomOf(shape, shapes);
  const size = objectSize(shape);
  const value = size?.[measure];
  if (!def || !room || value == null) return null;
  // A wardrobe's height field is its own body under the överskåp, not the whole: not offered (review 15 dec).
  const whole = (s: FloorMapShape) => s.metadata?.topCabinet === 'ceiling';
  if (measure === 'height' && whole(shape)) return null;
  const hangs = (s: FloorMapShape) => (objectSize(s)?.bottom ?? 0) > 0;
  const hung = hungBefore ?? hangs(shape);
  const fronts = wearsKitchenFront(shape);
  const alike = (s: FloorMapShape) =>
    !(measure === 'height' && whole(s)) && (fronts ? wearsKitchenFront(s) && hangs(s) === hung : getObjectDef(s)?.id === def.id);
  const mm = (n: number) => `${Math.round(n).toLocaleString('sv-SE')} mm`;
  const targets = shapes
    .filter((s) => s.id !== shape.id && !s.locked && alike(s) && roomOf(s, shapes)?.id === room.id)
    .filter((s) => {
      const v = objectSize(s)?.[measure];
      return v != null && Math.round(v) !== Math.round(value);
    })
    .map((s) => ({
      id: s.id,
      label: shownObjectName(s.name, getObjectDef(s) ?? def, t, s),
      current: mm(objectSize(s)![measure]!),
      apply: () => {
        const store = useFloorMapStore.getState();
        const fresh = store.shapes.find((x) => x.id === s.id);
        const updates = fresh ? objectSizeUpdates(fresh, { [measure]: value }, store.shapes) : null;
        if (updates) execute('shape.update', { id: s.id, updates });
      },
    }));
  if (targets.length === 0) return null;
  const question = {
    height: ['siblings.objectHeight', 'Samma höjd på {{count}} till {{kind}} i {{room}}?'],
    depth: ['siblings.objectDepth', 'Samma djup på {{count}} till {{kind}} i {{room}}?'],
    bottom: ['siblings.objectBottom', 'Samma höjd över golvet på {{count}} till {{kind}} i {{room}}?'],
  }[measure];
  return {
    anchor: 'size',
    questionKey: question[0],
    questionFallback: question[1],
    values: { count: targets.length, kind: kindName.toLocaleLowerCase('sv-SE'), room: room.name?.trim() || '' },
    targets,
  };
}
