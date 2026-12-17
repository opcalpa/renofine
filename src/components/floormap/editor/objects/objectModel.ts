/**
 * v2 model helpers for library objects (toilets, sofas, radiators, …).
 *
 * Storage stays in the legacy form so both editors and the elevation view
 * keep working against the same rows: type:'freehand' + metadata
 * {isUnifiedObject, unifiedObjectId, placementX/Y (world center), scale} +
 * shape.rotation (degrees) + wallRelative (mm) when wall-attached.
 * placementX/Y is kept authoritative for rendering/bounds in v2; an executor
 * sync pass re-derives it from wallRelative whenever the host wall moves.
 */

import { sofaFromMeta } from '../../objectLibrary/grammar/sofaRules';
import { DESK_BASES, TABLE_BASES, type TableBase } from '../../objectLibrary/grammar/furnitureRules';
import { SHELF_FIXINGS, type RailSpan, type ShelfFixing } from '../../objectLibrary/grammar/fixingRules';
import { ART_MOTIFS, BENCH_UNDERS, HAT_SHELF_UNDERS, PLANT_KINDS, type ArtMotif, type BenchUnder, type HatShelfUnder, type BuiltinChoice, type BuiltinHole, type CornerJoin, type DeskCorner, type PlantKind } from '../../objectLibrary/grammar/types';
import { PILLAR_FORMS, type PillarForm } from '../../objectLibrary/grammar/types';
import { LAMP_SHADES, type LampShade } from '../../objectLibrary/grammar/types';
import { parseFireplaceLook, parseHearth } from '../../objectLibrary/grammar/buildingRules';
import { roundPolygon } from '../geometry/roundedCorners';
import { plinthIsChoice, PLINTH_MM, type GrammarContext } from '../../objectLibrary/grammar/rules';
import { isSlabMaterial, slabMaterialColor } from '../../canvas/utils/slabMaterials';
import { CABINET_FRONTS, HANDLE_STYLES, type CabinetFront, type HandleStyle } from '../../objectLibrary/grammar/types';
import { v4 as uuidv4 } from 'uuid';
import { FloorMapShape } from '../../types';
import {
  UnifiedObjectDefinition,
  getUnifiedObjectById,
} from '../../objectLibrary';
import { CUSTOM_BOX, CUSTOM_DRAW_ID, OWN_FURNITURE_ID } from '../../objectLibrary/definitions/custom';
import { mmToWorld, worldPerMm } from '../core/units';
import { isFrontRows } from '../../objectLibrary/grammar/frontRows';
import { boardHolesOf, boardMountOf } from '../../objectLibrary/boards';

export interface Point {
  x: number;
  y: number;
}

export function isUnifiedObjectShape(shape: FloorMapShape): boolean {
  return !!shape.metadata?.isUnifiedObject && typeof shape.metadata?.unifiedObjectId === 'string';
}

/** The catalog entry a stored object points at, without instance overrides. */
function catalogDef(shape: FloorMapShape): UnifiedObjectDefinition | null {
  if (!isUnifiedObjectShape(shape)) return null;
  const id = shape.metadata!.unifiedObjectId as string;
  // The "draw your own" menu entry is not an object of its own.
  if (id === CUSTOM_DRAW_ID || id === OWN_FURNITURE_ID) return CUSTOM_BOX;
  return getUnifiedObjectById(id) ?? null;
}

const positive = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null;

/**
 * The definition AS INSTANCED: the catalog entry with this shape's own size
 * (customWidthMM/customDepthMM, elevationHeight) and floor elevation folded
 * in. Everything that sizes an object from its definition — the wall snap
 * while dragging above all — then uses the instance's real measurements
 * instead of resetting a 2400 mm bench to the catalog's 600 mm.
 */
/** A rug lies on the floor under everything else: drawn first, never in the way of what stands on it. */
export const liesOnFloor = (shape: FloorMapShape): boolean => catalogDef(shape)?.grammar?.kind === 'rug';

export function getObjectDef(shape: FloorMapShape): UnifiedObjectDefinition | null {
  const def = catalogDef(shape);
  if (!def) return null;
  const meta = shape.metadata ?? {};
  const width = positive(meta.customWidthMM) ?? def.dimensions.width;
  const depth = positive(meta.customDepthMM) ?? def.dimensions.depth;
  const height = positive(meta.elevationHeight) ?? def.dimensions.height;
  const bottom =
    typeof meta.elevationBottom === 'number' && meta.elevationBottom >= 0
      ? meta.elevationBottom
      : def.wallBehavior.defaultElevationMM;
  if (
    width === def.dimensions.width &&
    depth === def.dimensions.depth &&
    height === def.dimensions.height &&
    bottom === def.wallBehavior.defaultElevationMM
  ) {
    return def;
  }
  return {
    ...def,
    dimensions: { width, depth, height },
    wallBehavior: { ...def.wallBehavior, defaultElevationMM: bottom },
  };
}

/** Object center + rotation in world units, from the authoritative metadata. */
export function objectPlacement(shape: FloorMapShape): { center: Point; rotation: number } {
  return {
    center: {
      x: (shape.metadata?.placementX as number) || 0,
      y: (shape.metadata?.placementY as number) || 0,
    },
    // Fallback to the metadata copy for rows persisted while the top-level
    // rotation field was dropped by the save path (pre-2026-07 bug).
    rotation: shape.rotation ?? (shape.metadata?.rotation as number) ?? 0,
  };
}

/** Instance dimensions in mm — custom objects override the catalog defaults. */
export function objectDimensionsMM(shape: FloorMapShape): { width: number; depth: number } | null {
  const def = getObjectDef(shape);
  if (!def) return null;
  return { width: def.dimensions.width, depth: def.dimensions.depth };
}

/**
 * Height (mm). A wall-hosted object's wallRelative is the elevation view's
 * contract and wins; a free-standing one carries metadata.elevationHeight.
 * objectVerticalUpdates writes both, so they only diverge when another
 * surface (the wall view) edits the wall-hosted copy — which then wins.
 */
export function objectHeightMM(shape: FloorMapShape): number | null {
  const def = getObjectDef(shape);
  if (!def) return null;
  return positive(shape.wallRelative?.height) ?? positive(shape.metadata?.elevationHeight as number | undefined) ?? def.dimensions.height;
}

/**
 * A wardrobe's överskåp (`metadata.topCabinet` 'ceiling'): the cupboard on top of it up to the ceiling, mm, or 0.
 * The object's height is the whole (wardrobe + överskåp), so collisions and measures see what stands there; the
 * wardrobe's own height is kept in `metadata.bodyMM`, and the ceiling sync keeps the whole at the ceiling (topCabinet.ts).
 */
export function topCabinetMM(shape: FloorMapShape): number {
  if (shape.metadata?.topCabinet !== 'ceiling') return 0;
  const def = getObjectDef(shape);
  if (def?.grammar?.kind !== 'wardrobe') return 0;
  const total = objectHeightMM(shape) ?? 0;
  const body = positive(shape.metadata?.bodyMM as number | undefined) ?? catalogDef(shape)?.dimensions.height ?? total;
  return Math.max(0, total - body);
}

/** Bottom of the object above the floor (mm), same precedence as the height. */
export function objectElevationMM(shape: FloorMapShape): number | null {
  const def = getObjectDef(shape);
  if (!def) return null;
  const rel = shape.wallRelative?.elevationBottom ?? (shape.metadata?.elevationBottom as number | undefined);
  return typeof rel === 'number' && rel >= 0 ? rel : def.wallBehavior.defaultElevationMM;
}

/**
 * Shape updates for a new height and/or floor elevation — one shape.update. On a wardrobe with an överskåp to the
 * ceiling a written or dragged height is the wardrobe's own (`metadata.bodyMM`, the supplier's or the joiner's
 * measure): the överskåp stays and fills up to the ceiling, which the ceiling sync works out (topCabinet.ts, Carl
 * 15 dec: "låt garderobshöjder justera sig efter takhöjden snarare än att ta bort dom"). `keepCeiling` is the sync
 * itself writing the whole.
 */
export function objectVerticalUpdates(
  shape: FloorMapShape,
  values: { heightMM?: number; elevationMM?: number },
  keepCeiling = false
): Partial<FloorMapShape> {
  const metadata = { ...shape.metadata };
  const ownHeight = values.heightMM !== undefined && !keepCeiling && shape.metadata?.topCabinet === 'ceiling' && getObjectDef(shape)?.grammar?.kind === 'wardrobe';
  const wholeMM = ownHeight ? undefined : values.heightMM;
  if (ownHeight) metadata.bodyMM = values.heightMM;
  // A height written or dragged lets go of "Till taket" (heightsTogether sets it again when the drag is at the ceiling).
  if (values.heightMM !== undefined && !keepCeiling) delete metadata.toCeiling;
  if (wholeMM !== undefined) metadata.elevationHeight = wholeMM;
  if (values.elevationMM !== undefined) metadata.elevationBottom = values.elevationMM;
  const updates: Partial<FloorMapShape> = { metadata };
  if (shape.wallRelative) {
    updates.wallRelative = {
      ...shape.wallRelative,
      ...(wholeMM !== undefined ? { height: wholeMM } : {}),
      ...(values.elevationMM !== undefined ? { elevationBottom: values.elevationMM } : {}),
    };
  }
  return updates;
}

/**
 * Non-rectangular outline (mm, object-local, centred on the object) for
 * drawn custom objects — an L-shaped sofa, a corner desk. Null = the plain
 * width × depth rectangle.
 */
export function objectFootprintMM(shape: FloorMapShape): Point[] | null {
  const raw = shape.metadata?.footprint;
  if (!Array.isArray(raw) || raw.length < 3) return null;
  const pts: Point[] = [];
  for (const p of raw) {
    const x = (p as Point)?.x;
    const y = (p as Point)?.y;
    if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) {
      return null;
    }
    pts.push({ x, y });
  }
  return pts;
}

/** Radius per corner of the object's outline (mm), in the outline's corner order. */
export function objectCornerRadiiMM(shape: FloorMapShape): number[] | null {
  const raw = shape.metadata?.cornerRadiiMM;
  return Array.isArray(raw) && raw.some((r) => typeof r === 'number' && r > 0) ? raw.map((r) => (typeof r === 'number' && r > 0 ? r : 0)) : null;
}

/**
 * The outline the plan and 3D draw (mm, object-local): the drawn footprint,
 * or the plain width × depth rectangle once a corner is rounded, with its
 * rounded corners flattened into arcs. Null = draw the plain box.
 */
export function objectOutlineMM(shape: FloorMapShape): Point[] | null {
  const radii = objectCornerRadiiMM(shape);
  const footprint = objectFootprintMM(shape);
  if (!radii) return footprint;
  const corners = footprint ?? rectCornersMM(shape);
  return corners ? roundPolygon(corners, radii) : null;
}

/** The plain box's corners (mm, object-local): the corners a rounded box is rounded from. */
export function rectCornersMM(shape: FloorMapShape): Point[] | null {
  const dims = objectDimensionsMM(shape);
  if (!dims) return null;
  const w = dims.width / 2, d = dims.depth / 2;
  return [{ x: -w, y: -d }, { x: w, y: -d }, { x: w, y: d }, { x: -w, y: d }];
}

/** How the grammar draws this instance: where it hangs, its handles, its material. */
/** A number of the thing's own for its books' covers: two shelves, or a row of books and its copy, never look the same. */
function bookSeedOf(shape: FloorMapShape): number {
  // Blanda färgerna gave it a mix of its own.
  const own = shape.metadata?.bookSeed;
  if (typeof own === 'number' && Number.isFinite(own)) return own >>> 0;
  let h = 2166136261;
  for (let i = 0; i < shape.id.length; i++) h = Math.imul(h ^ shape.id.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function objectGrammarContext(shape: FloorMapShape): GrammarContext {
  const handle = shape.metadata?.handle;
  const material = shape.metadata?.material;
  const front = shape.metadata?.front;
  return {
    bottomMM: objectElevationMM(shape) ?? 0,
    handle: HANDLE_STYLES.includes(handle as HandleStyle) ? (handle as HandleStyle) : undefined,
    material: isSlabMaterial(material) ? material : undefined,
    front: CABINET_FRONTS.includes(front as CabinetFront) ? (front as CabinetFront) : undefined,
    // The user's own rows (`{ rows }`); an older string value is its chip's macro.
    frontRows: isFrontRows(front) ? front.rows : undefined,
    plinthMM: typeof shape.metadata?.plinthMM === 'number' && shape.metadata.plinthMM >= 0 ? shape.metadata.plinthMM : undefined,
    legsMM: typeof shape.metadata?.legsMM === 'number' && shape.metadata.legsMM > 0 ? shape.metadata.legsMM : undefined,
    turn: shape.metadata?.stairTurn === 'left' || shape.metadata?.stairTurn === 'right' ? shape.metadata.stairTurn : undefined,
    heightMM: objectHeightMM(shape) ?? undefined,
    hinge: shape.metadata?.hinge === 'left' || shape.metadata?.hinge === 'right' ? shape.metadata.hinge : undefined,
    integrated: typeof shape.metadata?.integrated === 'boolean' ? shape.metadata.integrated : undefined,
    spots: typeof shape.metadata?.spots === 'number' ? shape.metadata.spots : undefined,
    pendantMM: typeof shape.metadata?.pendantMM === 'number' && shape.metadata.pendantMM > 0 ? shape.metadata.pendantMM : undefined,
    board: boardContext(shape),
    round: shape.metadata?.form === 'round' || undefined,
    noBack: shape.metadata?.chairBack === 'none' || undefined,
    tableBase: shape.metadata?.inBuiltin ? 'builtIn' : ([...TABLE_BASES, ...DESK_BASES] as readonly string[]).includes(shape.metadata?.tableBase as string) ? (shape.metadata!.tableBase as TableBase) : undefined,
    fixing: (SHELF_FIXINGS as readonly string[]).includes(shape.metadata?.fixing as string) ? (shape.metadata!.fixing as ShelfFixing) : undefined,
    rail: railSpanOf(shape.metadata?.rail),
    sofa: sofaFromMeta(shape.metadata?.sofa),
    pillarForm: (PILLAR_FORMS as readonly string[]).includes(shape.metadata?.form as string) ? (shape.metadata!.form as PillarForm) : undefined,
    lampShade: (LAMP_SHADES as string[]).includes(shape.metadata?.lampShade as string) ? (shape.metadata!.lampShade as LampShade) : undefined,
    motif: (ART_MOTIFS as string[]).includes(shape.metadata?.motif as string) ? (shape.metadata!.motif as ArtMotif) : undefined,
    under: ([...BENCH_UNDERS, ...HAT_SHELF_UNDERS] as string[]).includes(shape.metadata?.under as string) ? (shape.metadata!.under as BenchUnder | HatShelfUnder) : undefined,
    plant: (PLANT_KINDS as string[]).includes(shape.metadata?.plant as string) ? (shape.metadata!.plant as PlantKind) : undefined,
    builtin: builtinOf(shape.metadata?.builtin),
    corner: cornerJoinOf(shape.metadata?.corner),
    deskCorner: deskCornerOf(shape.metadata?.deskCorner),
    books: shape.metadata?.books === true || undefined,
    bookSeed: bookSeedOf(shape),
    underLight: shape.metadata?.underLight === true || undefined,
    topCabinetMM: topCabinetMM(shape) || undefined,
    hoodInCabinet: shape.metadata?.hoodMount === 'cabinet' || undefined,
    hearth: parseHearth(shape.metadata?.hearth),
    fireplace: parseFireplaceLook(shape.metadata?.fireplace),
  };
}

/** Where the shared rails reach from this shelf (`metadata.rail`, railSpan.ts), only when well formed. */
function railSpanOf(raw: unknown): RailSpan | undefined {
  const r = raw as Record<string, unknown> | undefined;
  return r && typeof r.up === 'number' && typeof r.down === 'number' ? { up: r.up, down: r.down } : undefined;
}

/** A corner desk's L as stored (`metadata.deskCorner`), only when well formed. */
export function deskCornerOf(raw: unknown): DeskCorner | undefined {
  const c = raw as Record<string, unknown> | undefined;
  if (!c || typeof c !== 'object' || (c.side !== 'left' && c.side !== 'right') || typeof c.bodyMM !== 'number' || !(c.bodyMM > 0)) return undefined;
  return { side: c.side, bodyMM: c.bodyMM, ...(c.look === 'diag' || c.look === 'across' ? { look: c.look } : {}) };
}

/** How it meets the piece round a corner, as stored (`metadata.corner`), only when well formed. */
export function cornerJoinOf(raw: unknown): CornerJoin | undefined {
  const c = raw as Record<string, unknown> | undefined;
  if (!c || typeof c !== 'object') return undefined;
  if ((c.side !== 'left' && c.side !== 'right') || (c.role !== 'into' && c.role !== 'onto') || (c.wallEnd !== 'start' && c.wallEnd !== 'end')) return undefined;
  if (typeof c.mm !== 'number' || !Number.isFinite(c.mm)) return undefined;
  return { side: c.side, role: c.role, mm: c.mm, wallEnd: c.wallEnd, ...(c.look === 'blind' || c.look === 'diag' ? { look: c.look } : {}) };
}

/** A built-in bookcase's choices as stored (`metadata.builtin`), only what is well formed. */
function builtinOf(raw: unknown): BuiltinChoice | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const box = r.box as { w?: unknown; h?: unknown } | undefined;
  const out: BuiltinChoice = {};
  if (box && typeof box.w === 'number' && typeof box.h === 'number' && box.w >= 150 && box.h >= 150) out.box = { w: box.w, h: box.h };
  if (typeof r.baseMM === 'number' && r.baseMM >= 0) out.baseMM = r.baseMM;
  if (typeof r.baseDoors === 'boolean') out.baseDoors = r.baseDoors;
  if (typeof r.marginMM === 'number' && r.marginMM >= 0) out.marginMM = r.marginMM;
  if (typeof r.doorMarginMM === 'number' && r.doorMarginMM >= 0) out.doorMarginMM = r.doorMarginMM;
  if (Array.isArray(r.holes)) {
    const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
    const holes = r.holes.filter(
      (n): n is BuiltinHole => !!n && typeof n === 'object' && ['desk', 'tv', 'pass', 'thing'].includes((n as BuiltinHole).kind) && num((n as BuiltinHole).x0) && num((n as BuiltinHole).x1) && num((n as BuiltinHole).z0) && num((n as BuiltinHole).z1),
    );
    if (holes.length) out.holes = holes;
  }
  if (Array.isArray(r.cols)) {
    const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
    const cols = r.cols.flatMap((c) => {
      const o = c as { x0?: unknown; x1?: unknown; shelves?: unknown };
      if (!c || typeof c !== 'object' || !num(o.x0) || !num(o.x1) || o.x1 <= o.x0) return [];
      const shelves = Array.isArray(o.shelves) ? o.shelves.filter(num) : [];
      return [{ x0: o.x0, x1: o.x1, ...(shelves.length ? { shelves } : {}) }];
    });
    if (cols.length) out.cols = cols;
  }
  if (Array.isArray(r.lines)) {
    const lines = r.lines.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    if (lines.length) out.lines = lines;
  }
  return out;
}

/** A board's holes and how it lies, when it has any (diy-object-is-a-board). */
function boardContext(shape: FloorMapShape): GrammarContext['board'] {
  const holes = boardHolesOf(shape);
  const dims = holes.length ? objectDimensionsMM(shape) : null;
  if (!dims) return undefined;
  const mount = boardMountOf(shape, { ...dims, height: objectHeightMM(shape) ?? 0, bottom: objectElevationMM(shape) ?? 0 });
  return { mount, holes };
}

/** A user-picked colour on the object (hex), or null for the symbol's own. */
export function objectColor(shape: FloorMapShape): string | null {
  return /^#[0-9a-f]{6}$/i.test(shape.color ?? '') ? (shape.color as string) : null;
}

/** What the object is drawn in: the picked colour, else its material's (wood, stone …), else null for the tone. */
export function objectTint(shape: FloorMapShape): string | null {
  return objectColor(shape) ?? slabMaterialColor(objectGrammarContext(shape).material);
}

/** Footprint (width × depth) in world units, including the instance scale. */
export function objectFootprintWorld(shape: FloorMapShape): { w: number; d: number } | null {
  const dims = objectDimensionsMM(shape);
  if (!dims) return null;
  const scale = (shape.metadata?.scale as number) || 1;
  return {
    w: mmToWorld(dims.width) * scale,
    d: mmToWorld(dims.depth) * scale,
  };
}

/** Axis-aligned bounds of the (possibly rotated) footprint. */
export function objectBounds(
  shape: FloorMapShape
): { minX: number; minY: number; maxX: number; maxY: number } | null {
  const footprint = objectFootprintWorld(shape);
  if (!footprint) return null;
  const { center, rotation } = objectPlacement(shape);
  const rad = (rotation * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  const halfW = (footprint.w * cos + footprint.d * sin) / 2;
  const halfH = (footprint.w * sin + footprint.d * cos) / 2;
  return {
    minX: center.x - halfW,
    minY: center.y - halfH,
    maxX: center.x + halfW,
    maxY: center.y + halfH,
  };
}

/** Half a wall's drawn thickness, mm — the same default the wall renderer uses. */
export function wallHalfThicknessMM(wall: FloorMapShape): number {
  return (wall.thicknessMM ?? 100) / 2;
}

type WallLine = { x1: number; y1: number; x2: number; y2: number };

function wallLine(wall: FloorMapShape): WallLine | null {
  const c = wall.coordinates as WallLine;
  return typeof c?.x1 === 'number' ? c : null;
}

/**
 * How far in from each end of a wall an object can stand, mm: where another
 * wall meets that end (a corner or a T), its face is half its thickness in
 * from the shared centre point — a cabinet in the corner stops at that face,
 * not inside the other wall.
 */
export function wallEndInsetsMM(wall: FloorMapShape, walls: FloorMapShape[]): { start: number; end: number } {
  const c = wallLine(wall);
  if (!c) return { start: 0, end: 0 };
  const L = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
  const ux = (c.x2 - c.x1) / L;
  const uy = (c.y2 - c.y1) / L;
  const insetAt = (px: number, py: number) => {
    let inset = 0;
    for (const other of walls) {
      if (other.id === wall.id) continue;
      const o = wallLine(other);
      if (!o) continue;
      const ol = Math.hypot(o.x2 - o.x1, o.y2 - o.y1);
      if (ol === 0) continue;
      const ox = (o.x2 - o.x1) / ol;
      const oy = (o.y2 - o.y1) / ol;
      if (Math.abs(ux * oy - uy * ox) < 0.2) continue; // a straight continuation, no corner
      const t = Math.max(0, Math.min(ol, (px - o.x1) * ox + (py - o.y1) * oy));
      if (Math.hypot(o.x1 + ox * t - px, o.y1 + oy * t - py) > mmToWorld(5)) continue;
      inset = Math.max(inset, wallHalfThicknessMM(other));
    }
    return inset;
  };
  return { start: insetAt(c.x1, c.y1), end: insetAt(c.x2, c.y2) };
}

/** An object's size as wall snapping needs it, mm. */
export interface SnapSizeMM {
  width: number;
  depth: number;
  height?: number | null;
  bottom?: number | null;
}

/**
 * Wall snap for a dragged/placed object: capture when the object's BACK is
 * within `captureWorld` of a wall's face. The object goes on the side of the
 * wall it is on (the room it is dragged in), its back against the face — not
 * the centre line — and between the faces of the walls meeting at the ends.
 * `size` is the object's own size (a cabinet resized to 800 stays 800);
 * without it the library default is used, as when placing a new one.
 */
export function trySnapObjectToWall(
  def: UnifiedObjectDefinition,
  center: Point,
  shapes: FloorMapShape[],
  planId: string | null,
  captureWorld: number,
  existing?: FloorMapShape['wallRelative'],
  size?: SnapSizeMM,
  /** Where a moved object stands now: it stays on that side of the wall (dom 8 dec). A new object has none. */
  from?: Point
): { center: Point; rotation: number; wallRelative: NonNullable<FloorMapShape['wallRelative']> } | null {
  if (!def.wallBehavior.attachesToWall) return null;
  const width = size?.width ?? def.dimensions.width;
  const depth = size?.depth ?? def.dimensions.depth;
  const walls = shapes.filter(
    (s) => s.type === 'wall' && (!planId || !s.planId || s.planId === planId)
  );
  const ppm = worldPerMm();
  const captureMm = captureWorld / ppm;

  let best: { wall: FloorMapShape; along: number; perp: number; score: number } | null = null;
  for (const wall of walls) {
    const c = wallLine(wall);
    if (!c) continue;
    const L = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
    if (L === 0) continue;
    const ux = (c.x2 - c.x1) / L;
    const uy = (c.y2 - c.y1) / L;
    const along = ((center.x - c.x1) * ux + (center.y - c.y1) * uy) / ppm;
    const perp = ((center.x - c.x1) * -uy + (center.y - c.y1) * ux) / ppm;
    // Beside the wall's end rather than in front of it: not this wall. The object's middle stands in front of the
    // wall, give or take a wall's thickness at a corner; half its width let a sofa jump a metre to a short wall's end.
    const reach = wallHalfThicknessMM(wall) * 2;
    if (along < -reach || along > L / ppm + reach) continue;
    // The side it came from, not the side the hand is on: a hand past the wall's middle pushes it AT the wall, never
    // through to the next room (dom 8 dec, Carl's cabinet).
    const fromPerp = from ? ((from.x - c.x1) * -uy + (from.y - c.y1) * ux) / ppm : perp;
    const crossed = from !== undefined && fromPerp !== 0 && Math.sign(perp) !== Math.sign(fromPerp);
    const gap = crossed ? -1 : Math.abs(perp) - depth / 2 - wallHalfThicknessMM(wall);
    if (gap > captureMm) continue;
    // A negative gap is the pointer AT the wall (the box would reach into it):
    // that wall is the closest, not the farthest. Among walls the box already
    // reaches, the one the pointer is nearest wins, so a drop against the long
    // wall in a corner stays on the long wall. The current host wins a tie, so
    // an object in a corner does not flip walls.
    const score = existing?.wallId === wall.id ? -Infinity : Math.max(gap, 0) + (Math.abs(perp) - wallHalfThicknessMM(wall)) * 1e-3;
    if (!best || score < best.score) best = { wall, along, perp: crossed ? fromPerp : perp, score };
  }
  if (!best) return null;

  const { wall, along, perp } = best;
  const c = wallLine(wall)!;
  const lengthMm = Math.hypot(c.x2 - c.x1, c.y2 - c.y1) / ppm;
  const insets = wallEndInsetsMM(wall, walls);
  const lo = insets.start;
  const hi = Math.max(lo, lengthMm - insets.end - width);
  const half = wallHalfThicknessMM(wall);
  // Held off the face (a shelf on rails): the back that far out, whichever wall it goes to.
  const so = existing?.standoffMM ?? 0;
  const wallRelative = {
    wallId: wall.id,
    distanceFromWallStart: Math.max(lo, Math.min(hi, along - width / 2)),
    // Signed along the wall's left normal to the object's near edge:
    // the back on the + side, the front on the − side.
    perpendicularOffset: perp >= 0 ? half + so : -half - depth - so,
    ...(so ? { standoffMM: so } : {}),
    width,
    depth,
    height: size?.height ?? existing?.height ?? def.dimensions.height,
    elevationBottom: size?.bottom ?? existing?.elevationBottom ?? def.wallBehavior.defaultElevationMM,
  };
  const placed = worldFromWallRelative(wallRelative, wall);
  return placed ? { center: placed.center, rotation: placed.rotation, wallRelative } : null;
}

/** World position + rotation derived from a wallRelative row (v1 formula). */
export function worldFromWallRelative(
  wallRelative: NonNullable<FloorMapShape['wallRelative']>,
  wall: FloorMapShape
): { center: Point; rotation: number } | null {
  const c = wall.coordinates as { x1: number; y1: number; x2: number; y2: number };
  if (typeof c?.x1 !== 'number') return null;
  const dx = c.x2 - c.x1;
  const dy = c.y2 - c.y1;
  const length = Math.hypot(dx, dy);
  if (length === 0) return null;
  const ux = dx / length;
  const uy = dy / length;
  const pxPerMm = worldPerMm();
  const along = (wallRelative.distanceFromWallStart + wallRelative.width / 2) * pxPerMm;
  const perp = (wallRelative.perpendicularOffset + wallRelative.depth / 2) * pxPerMm;
  return {
    center: {
      x: c.x1 + along * ux + perp * -uy,
      y: c.y1 + along * uy + perp * ux,
    },
    // On the wall's − side the object turns round, so its back (the top of
    // its plan symbol) still faces the wall and its front the room.
    rotation: (Math.atan2(dy, dx) * 180) / Math.PI + (perp < 0 ? 180 : 0),
  };
}

/** Build a new object shape in the legacy storage form. */
export function buildObjectShape(
  picked: UnifiedObjectDefinition,
  center: Point,
  rotation: number,
  planId: string | undefined,
  wallRelative: FloorMapShape['wallRelative'] | null,
  zIndex: number
): FloorMapShape {
  // Dropping "Rita eget objekt" without drawing still yields a plain box.
  const def = picked.id === CUSTOM_DRAW_ID ? CUSTOM_BOX : picked;
  const bottom = wallRelative?.elevationBottom ?? def.wallBehavior.defaultElevationMM;
  // A floor unit is placed on the standard plinth as a choice made, so Se över ritningen never lists it.
  const plinth = plinthIsChoice(def.grammar, def.dimensions.height, bottom ?? 0) ? { plinthMM: PLINTH_MM } : {};
  return {
    id: uuidv4(),
    type: 'freehand',
    planId,
    coordinates: {
      points: [
        { x: center.x, y: center.y },
        { x: center.x + 1, y: center.y + 1 },
      ],
    },
    strokeColor: '#374151',
    color: 'transparent',
    strokeWidth: 2,
    name: def.name,
    // v2 stores the library category here; the field is typed for v1's wall-view
    // categories until v1 goes (granskning beslut 3).
    objectCategory: def.category as unknown as FloorMapShape['objectCategory'],
    rotation,
    zIndex,
    ...(wallRelative ? { wallRelative } : {}),
    metadata: {
      isUnifiedObject: true,
      unifiedObjectId: def.id,
      placementX: center.x,
      placementY: center.y,
      scale: 1,
      rotation,
      elevationHeight: def.dimensions.height,
      elevationBottom: bottom,
      depth: def.dimensions.depth,
      ...plinth,
    },
  };
}
