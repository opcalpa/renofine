/**
 * A built-in bookcase, a shelf, a bench, a sofa round a corner (Carl 17 dec: "ska platsbyggda kunna hantera hörn, så man kan dra vidare det runt
 * hörnet"; chosen: drag the end past the corner, and one bookcase goes into the corner). The end grip pulled into the
 * corner takes this bookcase to the corner face; pulled on along the next wall, a second piece stands there, starting
 * at the first one's front, as a carpenter builds it: one piece per wall, the corner box behind the second piece dead.
 * Let go, the two are one thing (grouped): a click marks both, one Ångra takes the second away.
 *
 * Pure reading (`aroundCorner`) and the commands that carry it out (`applyAroundCorner`, `joinAroundCorner`), for the
 * plan's and 3D's grips alike. The wall view shows one wall and keeps its grip as before.
 */
import type { FloorMapShape } from '../../types';
import { useFloorMapStore } from '../../store';
import { worldPerMm } from '../core/units';
import { execute } from '../core/commands';
import { cornerJoinOf, deskCornerOf, getObjectDef, objectPlacement, wallHalfThicknessMM, worldFromWallRelative } from './objectModel';
import { CORNER_CUT_MM } from '../../objectLibrary/grammar/builtinRules';
import { objectSize, objectSizeUpdates } from './objectSize';
import { wallGapAround } from './objectSnap';
import { sofaEndsOf, withEnd } from './sofaEnds';
import type { CornerJoin, DeskCorner } from '../../objectLibrary/grammar/types';

type Point = { x: number; y: number };
type WallRel = NonNullable<FloorMapShape['wallRelative']>;
type Line = { x1: number; y1: number; x2: number; y2: number };

const useShapes = () => useFloorMapStore.getState().shapes;

/** How far past the corner face the hand goes before the corner takes, mm. */
const ENGAGE_MM = 60;
/** The shortest second piece, mm: shorter, there is none (yet). */
export const MIN_PIECE_MM = 300;
/** Once round, how far back along the first wall the hand may come and still be round it, mm past its depth. */
const HOLD_MM = 400;

export interface CornerPiece {
  wallRelative: WallRel;
  center: Point;
  rotation: number;
  width: number;
  /** Its end at the corner, along the next wall. */
  cornerEnd: 'start' | 'end';
}

export interface AroundCorner {
  /** The first bookcase's width, to the corner face. */
  width: number;
  /** The piece on the next wall; null while the hand is in the corner but not yet along the next wall. */
  piece: CornerPiece | null;
}

const lineOf = (s: FloorMapShape | undefined): Line | null => {
  const c = s?.coordinates as Partial<Line> | undefined;
  return typeof c?.x1 === 'number' && typeof c.y1 === 'number' && typeof c.x2 === 'number' && typeof c.y2 === 'number' ? (c as Line) : null;
};

/**
 * Where the moving end of a built-in bookcase goes when the hand is at `hand` (world): round the corner, or null when
 * it is not round it (the grip's own rule applies). `held`: it was round the corner a step before.
 */
export function aroundCorner(
  shape: FloorMapShape,
  end: 'start' | 'end',
  hand: Point,
  shapes: FloorMapShape[],
  { held = false, free = false }: { held?: boolean; free?: boolean } = {}
): AroundCorner | null {
  const rel = shape.wallRelative;
  if (!rel || !roundsCornerOf(shape)) return null;
  const wall = shapes.find((s) => s.id === rel.wallId && s.type === 'wall');
  const line = lineOf(wall);
  if (!wall || !line) return null;
  const k = worldPerMm();
  const L = Math.hypot(line.x2 - line.x1, line.y2 - line.y1);
  if (!L) return null;
  const u = { x: (line.x2 - line.x1) / L, y: (line.y2 - line.y1) / L };
  const n = { x: -u.y, y: u.x };
  const sz = objectSize(shape);
  if (!sz) return null;
  // A corner desk already: its body's depth, the return is what the drag makes again.
  const depth = deskCornerOf(shape.metadata?.deskCorner)?.bodyMM ?? sz.depth ?? 0;
  const side = rel.perpendicularOffset >= 0 ? 1 : -1;
  const backPerp = side > 0 ? rel.perpendicularOffset : rel.perpendicularOffset + depth;
  // The corner: the end of the wall's face, and nothing standing between the bookcase and it.
  const walls = shapes.filter((s) => s.type === 'wall');
  const face = wallGapAround(shape.id, rel, walls);
  const room = wallGapAround(shape.id, rel, shapes);
  if (!face || !room) return null;
  const c = end === 'end' ? face.hi : face.lo;
  if (Math.abs((end === 'end' ? room.hi : room.lo) - c) > 1) return null;
  const dir = end === 'end' ? 1 : -1;
  const along = ((hand.x - line.x1) * u.x + (hand.y - line.y1) * u.y) / k;
  const out = (((hand.x - line.x1) * n.x + (hand.y - line.y1) * n.y) / k - backPerp) * side;
  const past = (along - c) * dir;
  if (!(past > ENGAGE_MM || (held && past > -(depth + HOLD_MM)))) return null;
  const fixed = end === 'end' ? rel.distanceFromWallStart : rel.distanceFromWallStart + sz.width;
  const width = Math.round(Math.abs(c - fixed));
  // The next wall: its face runs from the corner into the room, square to this one.
  const P = { x: line.x1 + (c * u.x + backPerp * n.x) * k, y: line.y1 + (c * u.y + backPerp * n.y) * k };
  const m = { x: n.x * side, y: n.y * side };
  const next = walls.find((w) => {
    if (w.id === wall.id) return false;
    const l = lineOf(w);
    if (!l) return false;
    const len = Math.hypot(l.x2 - l.x1, l.y2 - l.y1);
    if (!len) return false;
    const u2 = { x: (l.x2 - l.x1) / len, y: (l.y2 - l.y1) / len };
    if (Math.abs(u2.x * m.x + u2.y * m.y) < 0.99) return false;
    const off = Math.abs((P.x - l.x1) * -u2.y + (P.y - l.y1) * u2.x) / k;
    const at = ((P.x - l.x1) * u2.x + (P.y - l.y1) * u2.y) / k;
    return Math.abs(off - wallHalfThicknessMM(w)) < 15 && at > -wallHalfThicknessMM(w) - 15 && at < len / k + wallHalfThicknessMM(w) + 15;
  });
  const l2 = lineOf(next);
  if (!next || !l2) return { width, piece: null };
  const len2 = Math.hypot(l2.x2 - l2.x1, l2.y2 - l2.y1);
  const u2 = { x: (l2.x2 - l2.x1) / len2, y: (l2.y2 - l2.y1) / len2 };
  const n2 = { x: -u2.y, y: u2.x };
  const s2 = u2.x * m.x + u2.y * m.y > 0 ? 1 : -1;
  // The second piece's back on the next wall's face, its depth toward this wall's middle.
  const side2 = -dir * (u.x * n2.x + u.y * n2.y) > 0 ? 1 : -1;
  const half2 = wallHalfThicknessMM(next);
  const atP = ((P.x - l2.x1) * u2.x + (P.y - l2.y1) * u2.y) / k;
  // Snett: the second piece stands a cut further along, the corner part between (CornerRow).
  const join = cornerJoinOf(shape.metadata?.corner);
  const cut = join?.role === 'into' && join.look === 'diag' && getObjectDef(shape)?.grammar?.kind === 'builtin' ? CORNER_CUT_MM : 0;
  const first = atP + s2 * (depth + cut);
  let length = Math.max(out - depth, past);
  if (!free) length = Math.round(length / 10) * 10;
  const probe: WallRel = {
    ...rel,
    wallId: next.id,
    perpendicularOffset: side2 > 0 ? half2 : -half2 - depth,
    distanceFromWallStart: s2 > 0 ? first : first - MIN_PIECE_MM,
    width: MIN_PIECE_MM,
  };
  const gap = wallGapAround('', probe, shapes);
  if (gap) length = Math.min(length, s2 > 0 ? gap.hi - first : first - gap.lo);
  if (length < MIN_PIECE_MM) return { width, piece: null };
  const relB: WallRel = { ...probe, distanceFromWallStart: s2 > 0 ? first : first - length, width: length };
  const placed = worldFromWallRelative(relB, next);
  if (!placed) return { width, piece: null };
  return { width, piece: { wallRelative: relB, center: placed.center, rotation: placed.rotation, width: length, cornerEnd: s2 > 0 ? 'start' : 'end' } };
}

/** The second piece's own look: the first one's, without what belongs to its wall (its openings, its own columns). */
function pieceMetadata(shape: FloorMapShape): Record<string, unknown> {
  const meta = { ...(shape.metadata ?? {}) } as Record<string, unknown>;
  delete meta.bookSeed;
  const builtin = meta.builtin as Record<string, unknown> | undefined;
  if (builtin) {
    const own = { ...builtin };
    delete own.holes;
    delete own.cols;
    delete own.corner;
    delete own.lines;
    meta.builtin = own;
  }
  return meta;
}

/** How it goes round a corner, from its card: a second piece, its own corner form, or not at all. */
export const roundsCornerOf = (shape: FloorMapShape): 'piece' | 'form' | null => getObjectDef(shape)?.wallBehavior.roundsCorner ?? null;

/** One grip drag round a corner: the thing as it stood when the hand came into the corner, and the second piece. */
export interface CornerDrag {
  start: FloorMapShape;
  pieceId: string | null;
  /** Which ends meet at the corner: the first one's, the second piece's. */
  ends?: { first: 'start' | 'end'; piece: 'start' | 'end' };
}

export const startCorner = (shape: FloorMapShape): CornerDrag => ({ start: shape, pieceId: null });

/**
 * Carries out one step of the grip round the corner, inside the grip's gesture: the thing to the corner face, and the
 * second piece made, moved or taken away, or the sofa's corner form reaching along the next wall.
 */
export function applyAroundCorner(id: string, end: 'start' | 'end', result: AroundCorner, drag: CornerDrag): CornerDrag {
  if (roundsCornerOf(drag.start) === 'form') {
    formStep(id, end, result, drag);
    return drag;
  }
  const shapes = useShapes();
  const shape = shapes.find((s) => s.id === id);
  if (!shape) return drag;
  const updates = objectSizeUpdates(shape, { width: result.width }, shapes, { along: end === 'end' ? 'start' : 'end' });
  if (updates) execute('shape.update', { id, updates });
  const piece = result.piece;
  if (!piece) {
    if (drag.pieceId) execute('shape.delete', { ids: [drag.pieceId] });
    return { ...drag, pieceId: null };
  }
  let pid = drag.pieceId;
  if (!pid) {
    const defId = getObjectDef(shape)?.id;
    if (!defId) return drag;
    pid = (execute('object.place', { definitionId: defId, center: piece.center, rotation: piece.rotation, wallRelative: piece.wallRelative, metadata: pieceMetadata(shape) }) as { id: string } | null)?.id ?? null;
    if (!pid) return drag;
  } else {
    execute('object.moveTo', { id: pid, center: piece.center, rotation: piece.rotation, wallRelative: piece.wallRelative });
  }
  const now = useShapes();
  const made = now.find((s) => s.id === pid);
  const first = now.find((s) => s.id === id);
  const size = first ? objectSize(first) : null;
  const sized = made ? objectSizeUpdates(made, { width: piece.width, ...(size ? { depth: size.depth, height: size.height, bottom: size.bottom } : {}) } as Parameters<typeof objectSizeUpdates>[1], now, { along: 'start' }) : null;
  if (sized && pid) execute('shape.update', { id: pid, updates: sized });
  return { ...drag, pieceId: pid, ends: { first: end, piece: piece.cornerEnd } };
}

/** A thing's end at the wall's `end`, seen from its front: its local +x is its right (sofaRules, builtinRules). */
export function sofaSideAt(shape: FloorMapShape, end: 'start' | 'end', shapes: FloorMapShape[]): 'left' | 'right' {
  const wall = shapes.find((s) => s.id === shape.wallRelative?.wallId);
  const l = lineOf(wall);
  const r = (objectPlacement(shape).rotation * Math.PI) / 180;
  const along = l ? (l.x2 - l.x1) * Math.cos(r) + (l.y2 - l.y1) * Math.sin(r) : 1;
  return (along >= 0) === (end === 'end') ? 'right' : 'left';
}

/** The form's own field: a sofa's ends (`sofa`), a desk's L (`deskCorner`). */
const formKey = (shape: FloorMapShape): 'sofa' | 'deskCorner' => (getObjectDef(shape)?.grammar?.kind === 'table' ? 'deskCorner' : 'sofa');

/** A desk round the corner: one corner desk, its L's return on the corner's side, its body as deep as it was. */
function deskStep(id: string, end: 'start' | 'end', result: AroundCorner, drag: CornerDrag): void {
  const shapes = useShapes();
  const shape = shapes.find((s) => s.id === id);
  const had = deskCornerOf(drag.start.metadata?.deskCorner);
  const body = had?.bodyMM ?? objectSize(drag.start)?.depth;
  if (!shape || !body) return;
  const l: DeskCorner | undefined = result.piece ? { side: sofaSideAt(drag.start, end, shapes), bodyMM: body, ...(had?.look ? { look: had.look } : {}) } : had;
  const depth = result.piece ? body + result.piece.width : (objectSize(drag.start)?.depth ?? body);
  const withForm: FloorMapShape = { ...shape, metadata: { ...shape.metadata, deskCorner: l } };
  const updates = objectSizeUpdates(withForm, { width: result.width, depth }, shapes, { along: end === 'end' ? 'start' : 'end' });
  execute('shape.update', { id, updates: updates ? { ...updates, metadata: { ...withForm.metadata, ...(updates.metadata ?? {}), deskCorner: l } } : { metadata: withForm.metadata } });
}

/** A sofa round the corner: to the corner face, and along the next wall it takes a corner end reaching there. */
function formStep(id: string, end: 'start' | 'end', result: AroundCorner, drag: CornerDrag): void {
  if (formKey(drag.start) === 'deskCorner') return deskStep(id, end, result, drag);
  const shapes = useShapes();
  const shape = shapes.find((s) => s.id === id);
  const was = objectSize(drag.start);
  if (!shape || !was?.depth) return;
  const ends = result.piece
    ? { ...withEnd(sofaEndsOf(drag.start), sofaSideAt(drag.start, end, shapes), 'corner'), bodyMM: was.depth }
    : drag.start.metadata?.sofa;
  const depth = result.piece ? was.depth + result.piece.width : was.depth;
  const withForm: FloorMapShape = { ...shape, metadata: { ...shape.metadata, sofa: ends } };
  const updates = objectSizeUpdates(withForm, { width: result.width, depth }, shapes, { along: end === 'end' ? 'start' : 'end' });
  execute('shape.update', { id, updates: updates ? { ...updates, metadata: { ...withForm.metadata, ...(updates.metadata ?? {}), sofa: ends } } : { metadata: withForm.metadata } });
}

/** The hand came back out of the corner: the second piece goes, a sofa is straight again. The grip's rule goes on. */
export function leaveCorner(id: string, drag: CornerDrag): void {
  if (drag.pieceId) execute('shape.delete', { ids: [drag.pieceId] });
  if (roundsCornerOf(drag.start) !== 'form') return;
  const shapes = useShapes();
  const shape = shapes.find((s) => s.id === id);
  const was = objectSize(drag.start);
  if (!shape || !was?.depth) return;
  const key = formKey(drag.start);
  const back: FloorMapShape = { ...shape, metadata: { ...shape.metadata, [key]: drag.start.metadata?.[key] } };
  const updates = objectSizeUpdates(back, { depth: was.depth }, shapes);
  execute('shape.update', { id, updates: { ...(updates ?? {}), metadata: { ...back.metadata, ...(updates?.metadata ?? {}), [key]: drag.start.metadata?.[key] } } });
}

/**
 * Two built-in pieces meet in the corner open (Carl 17 dec: "utan ytterkantsbitar så det blir dubbelstort hyllfack"):
 * the first a box at the corner as deep as the second, the second without its side there: one L-shaped box.
 */
function meetInCorner(id: string, pieceId: string, ends: { first: 'start' | 'end'; piece: 'start' | 'end' }): void {
  const shapes = useShapes();
  const a = shapes.find((s) => s.id === id);
  const b = shapes.find((s) => s.id === pieceId);
  if (!a || !b || !joinsInCorner(a)) return;
  const mark = (s: FloorMapShape, other: FloorMapShape, role: 'into' | 'onto', wallEnd: 'start' | 'end') => {
    const mm = Math.round(objectSize(other)?.depth ?? 0);
    if (!mm) return;
    const corner: CornerJoin = { side: sofaSideAt(s, wallEnd, shapes), role, mm, wallEnd };
    execute('shape.update', { id: s.id, updates: { metadata: { ...s.metadata, corner } } });
  };
  mark(a, b, 'into', ends.first);
  mark(b, a, 'onto', ends.piece);
}

/** The sorts whose pieces meet in the corner with a look of their own (Öppet · Dolt · Snett): a bookcase, a desk. */
export const joinsInCorner = (shape: FloorMapShape): boolean => {
  const kind = getObjectDef(shape)?.grammar?.kind;
  return kind === 'builtin' || kind === 'table';
};

/** Let go round the corner: two pieces are one thing, named as the first. A sofa is already one. */
export function joinAroundCorner(id: string, drag: CornerDrag): void {
  const pieceId = drag.pieceId;
  if (!pieceId) return;
  if (drag.ends) meetInCorner(id, pieceId, drag.ends);
  const shape = useShapes().find((s) => s.id === id);
  if (shape?.groupId) {
    execute('shape.update', { id: pieceId, updates: { groupId: shape.groupId, isGroupLeader: false } });
    return;
  }
  execute('selection.group', { ids: [id, pieceId], name: shape?.name ?? getObjectDef(shape!)?.name });
}

/** The readout at the hand: "Runt hörnet · 2 940 + 1 090 mm". */
export function aroundCornerLabel(result: AroundCorner, t: (key: string, fallback: string, o?: Record<string, unknown>) => string): string {
  const mm = (v: number) => Math.round(v).toLocaleString('sv-SE');
  return result.piece
    ? t('floormap.builtinCorner.both', 'Runt hörnet · {{a}} + {{b}} mm', { a: mm(result.width), b: mm(result.piece.width) })
    : t('floormap.builtinCorner.into', 'In i hörnet · {{a}} mm, dra vidare längs nästa vägg', { a: mm(result.width) });
}

/** The same as a note after the grip's own width (3D): "+ 1 090 mm runt hörnet". */
export function aroundCornerNote(result: AroundCorner, t: (key: string, fallback: string, o?: Record<string, unknown>) => string): string {
  return result.piece
    ? t('floormap.builtinCorner.note', '+ {{b}} mm runt hörnet', { b: Math.round(result.piece.width).toLocaleString('sv-SE') })
    : t('floormap.builtinCorner.pull', 'dra vidare längs nästa vägg');
}
