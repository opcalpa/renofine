/**
 * Building parts: a column and an open fireplace — the round end of a living
 * room and Jossi's chimney breast (Carl 2026-10-14). Not special walls: each
 * is an object, placed, moved and removed like any other. Same contract as
 * `rules.ts` — first prim is the silhouette.
 *
 * Their outline is intrinsic and follows the instance's size, so a column
 * given a new diameter stays round without anyone rounding its corners.
 */

import { seg } from './prims';
import { FIREPLACE_FRONTS, FIREPLACE_SHELVES, FIREPLACE_SURFACES, HEARTH_MATERIALS, type FireplaceCorner, type FireplaceFront, type FireplaceLook, type FireplaceShelf, type FireplaceSurface, type GrammarDims, type GrammarSpec, type Hearth, type HearthMaterial, type PillarForm, type Prim } from './types';

export type BuildingSpec = Extract<GrammarSpec, { kind: 'pillar' | 'fireplace' | 'chimney' | 'loweredCeiling' }>;
export const isBuildingSpec = (spec: GrammarSpec): spec is BuildingSpec =>
  spec.kind === 'pillar' || spec.kind === 'fireplace' || spec.kind === 'chimney' || spec.kind === 'loweredCeiling';

type Pt = { x: number; y: number };

/** A pillar's form: the one set on it, else its card's (the old half-round card is Halvrund). */
export function pillarFormOf(spec: Extract<GrammarSpec, { kind: 'pillar' }>): PillarForm {
  return spec.form ?? (spec.half ? 'half' : 'round');
}

/** The spec with the instance's form (`metadata.form`) put in, for every view that draws it. */
export function withPillarForm<S extends GrammarSpec>(spec: S, form: PillarForm | undefined): S {
  return spec.kind === 'pillar' && form ? { ...spec, form } : spec;
}

/** The spec with the instance's own form put in: a pillar's form, a corner fireplace's front (Rak hörna). */
export function withShapeForm<S extends GrammarSpec>(spec: S, ctx: { pillarForm?: PillarForm; fireplace?: FireplaceLook }): S {
  if (spec.kind === 'fireplace' && spec.corner && ctx.fireplace?.front === 'square') return { ...spec, square: true };
  return withPillarForm(spec, ctx.pillarForm);
}

/** Where a fireplace stands, from its spec: straight, in a corner cut at 45°, or in a corner as a square block. */
export function fireplaceCornerOf(spec: GrammarSpec | undefined, look?: FireplaceLook): FireplaceCorner {
  if (spec?.kind !== 'fireplace' || !spec.corner) return false;
  return spec.square || look?.front === 'square' ? 'square' : true;
}

/**
 * A square corner fireplace's opening round its outer corner (w, d): how far along the front (y = d) and along the side
 * (x = w), mm. Like the corner inserts in Carl's pictures 12 dec (550 + 450), smaller on a smaller block.
 */
export function squareOpeningMM(w: number, d: number): { front: number; side: number } {
  return { front: Math.min(550, w * 0.62), side: Math.min(450, d * 0.62) };
}
const ARC_STEPS = 24;

/** The plan outline in mm, origin top-left, y = 0 on the wall. Null = the plain box. */
export function buildingOutline(spec: GrammarSpec, { w, d }: GrammarDims): Pt[] | null {
  // A hot-water heater's tank is round in 3D too, like a column.
  if (spec.kind === 'pillar' || spec.kind === 'waterHeater') {
    if (spec.kind === 'waterHeater') return buildingOutline({ kind: 'pillar' }, { w, d });
    const form = pillarFormOf(spec);
    if (form === 'square') return [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: d }, { x: 0, y: d }];
    if (form === 'quarter') {
      // Two flat sides in the corner (on the wall y = 0 and the wall x = 0), the quarter round toward the room.
      const pts: Pt[] = [{ x: 0, y: 0 }];
      for (let i = 0; i <= ARC_STEPS / 2; i++) {
        const a = (Math.PI / 2) * (i / (ARC_STEPS / 2));
        pts.push({ x: w * Math.cos(a), y: d * Math.sin(a) });
      }
      return pts;
    }
    if (form === 'half') {
      // Flat side on the wall, the round toward the room: rx = w/2, ry = d.
      const pts: Pt[] = [];
      for (let i = 0; i <= ARC_STEPS; i++) {
        const a = (Math.PI * i) / ARC_STEPS;
        pts.push({ x: w / 2 + (w / 2) * Math.cos(a), y: d * Math.sin(a) });
      }
      return pts;
    }
    const pts: Pt[] = [];
    for (let i = 0; i < ARC_STEPS * 2; i++) {
      const a = (Math.PI * i) / ARC_STEPS;
      pts.push({ x: w / 2 + (w / 2) * Math.cos(a), y: d / 2 + (d / 2) * Math.sin(a) });
    }
    return pts;
  }
  if (spec.kind === 'fireplace' && spec.corner) {
    // Back and left side against the two walls; the front corner cut at 45°, or square (Rak hörna).
    if (spec.square) return [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: d }, { x: 0, y: d }];
    const cut = Math.min(w, d) * 0.55;
    return [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: d - cut }, { x: w - cut, y: d }, { x: 0, y: d }];
  }
  return null;
}

const flat = (pts: Pt[]) => pts.flatMap((p) => [p.x, p.y]);

/** The shelf on a fireplace: this thick, and this far past every face that is not on a wall (dom 12 dec § 2). */
export const FIREPLACE_SHELF_MM = 40;
export const FIREPLACE_SHELF_OVER_MM = 30;

/** A stored look (`metadata.fireplace`) with its defaults: puts in the object's colour and a stone shelf. */
export function parseFireplaceLook(raw: unknown): FireplaceLook {
  const f = raw as Partial<FireplaceLook> | undefined;
  return {
    surface: FIREPLACE_SURFACES.includes(f?.surface as FireplaceSurface) ? (f!.surface as FireplaceSurface) : 'plaster',
    shelf: FIREPLACE_SHELVES.includes(f?.shelf as FireplaceShelf) ? (f!.shelf as FireplaceShelf) : 'stone',
    front: FIREPLACE_FRONTS.includes(f?.front as FireplaceFront) ? (f!.front as FireplaceFront) : 'cut',
  };
}

/**
 * The firebox in plan, in the fireplace's own frame (y = 0 on the wall): [front a, front b, back b, back a], the two
 * front points on the face it opens on. One outline for the plan and 3D, so the hole is where the drawing says.
 */
/** How deep a firebox goes from its opening (dom 12 dec § 1.3), and how much of the wall behind always stays. */
export const FIREBOX_DEEP_MM = 400;
export const WALL_LEFT_BEHIND_MM = 50;

/**
 * How deep a straight firebox is, mm from its opening: the breast's own depth first, then into the wall behind it
 * (`wallBehindMM` thick, none when it stands free), always leaving 50 mm of the wall. A thin wall gives a shallower
 * firebox, never a warning (§ 1.4).
 */
export function fireboxDepthMM(d: number, wallBehindMM?: number): number {
  const own = d * 0.55;
  if (!wallBehindMM || wallBehindMM <= 0) return own;
  return Math.max(own, Math.min(FIREBOX_DEEP_MM, d + Math.max(0, wallBehindMM - WALL_LEFT_BEHIND_MM)));
}

/** How far a straight firebox reaches past the breast's back into the wall behind, mm (0 when it stays in the breast). */
export const fireboxIntoWallMM = (d: number, wallBehindMM?: number): number => Math.max(0, fireboxDepthMM(d, wallBehindMM) - d);

/** How wide a straight firebox is where it passes the wall's face (y = 0), mm. */
export function fireboxWidthAtWall(w: number, d: number, wallBehindMM?: number): number {
  const depth = fireboxDepthMM(d, wallBehindMM);
  const front = w * 0.6, rear = w * 0.36;
  return front - (front - rear) * Math.min(1, d / (depth || 1));
}

export function fireboxOutline(corner: FireplaceCorner, { w, d }: GrammarDims, wallBehindMM?: number): [Pt, Pt, Pt, Pt] {
  if (corner === 'square') {
    // A box in the outer corner, open on both faces: [front end, the corner, side end, the inner corner].
    const o = squareOpeningMM(w, d);
    return [{ x: w - o.front, y: d }, { x: w, y: d }, { x: w, y: d - o.side }, { x: w - o.front, y: d - o.side }];
  }
  if (corner) {
    const cut = Math.min(w, d) * 0.55;
    const p1 = { x: w, y: d - cut }, p2 = { x: w - cut, y: d };
    const along = (t: number, deep = 0) => ({ x: p1.x + (p2.x - p1.x) * t - deep / Math.SQRT2, y: p1.y + (p2.y - p1.y) * t - deep / Math.SQRT2 });
    const deep = cut * 0.5;
    return [along(0.15), along(0.85), along(0.68, deep), along(0.32, deep)];
  }
  const front = w * 0.6, rear = w * 0.36, depth = fireboxDepthMM(d, wallBehindMM);
  return [{ x: (w - front) / 2, y: d }, { x: (w + front) / 2, y: d }, { x: (w + rear) / 2, y: d - depth }, { x: (w - rear) / 2, y: d - depth }];
}

/** The opening's bottom (the sill) and top over the floor, mm, for a breast this high: the wall view's and 3D's. */
export function fireplaceOpening(h: number): { bottom: number; top: number } {
  const bottom = Math.min(120, h * 0.09);
  return { bottom, top: bottom + Math.min(h * 0.5, 650) };
}

/** The shelf's outline: the breast's, each face off the walls moved out by the overhang, mitred where two meet. */
export function fireplaceShelfOutline(corner: FireplaceCorner, { w, d }: GrammarDims): Pt[] {
  const o = FIREPLACE_SHELF_OVER_MM;
  if (corner === 'square') return [{ x: 0, y: 0 }, { x: w + o, y: 0 }, { x: w + o, y: d + o }, { x: 0, y: d + o }];
  if (!corner) return [{ x: -o, y: 0 }, { x: w + o, y: 0 }, { x: w + o, y: d + o }, { x: -o, y: d + o }];
  const cut = Math.min(w, d) * 0.55;
  const k = o * Math.tan(Math.PI / 8);
  return [{ x: 0, y: 0 }, { x: w + o, y: 0 }, { x: w + o, y: d - cut + k }, { x: w - cut + k, y: d + o }, { x: 0, y: d + o }];
}

/** Carl's: his golvskydd reaches about 25 cm out in front of the fireplace. */
export const HEARTH_FRONT_MM = 250;
/** Brick lies a course up (a brick's thickness). */
export const BRICK_RAISED_MM = 65;

/** A stored golvskydd (`metadata.hearth`) with its defaults, or undefined for none. */
export function parseHearth(raw: unknown): Hearth | undefined {
  const h = raw as Partial<Hearth> | undefined;
  if (!h || !HEARTH_MATERIALS.includes(h.material as HearthMaterial)) return undefined;
  const material = h.material as HearthMaterial;
  return {
    material,
    frontMM: typeof h.frontMM === 'number' && h.frontMM >= 0 ? h.frontMM : HEARTH_FRONT_MM,
    raisedMM: typeof h.raisedMM === 'number' && h.raisedMM >= 0 ? h.raisedMM : material === 'brick' ? BRICK_RAISED_MM : 0,
    round: h.round === true,
  };
}

/** How far a straight fireplace's golvskydd reaches past each side, mm. */
export const HEARTH_SIDE_MM = 100;

/**
 * The golvskydd's outline in the fireplace's own frame (y = 0 on the wall, the room toward +y): the strip in
 * front of the breast, `frontMM` out. A corner fireplace's follows its three faces into the room, from wall to
 * wall; round, a quarter ellipse from wall to wall. A straight one is a band past both sides; round, its front
 * corners rounded off.
 */
export function hearthOutline(corner: FireplaceCorner, { w, d }: GrammarDims, hearth: Hearth): Pt[] {
  const f = Math.max(0, hearth.frontMM);
  if (f === 0) return [];
  if (corner === 'square') {
    // Round the block's two faces; round, its outer corner rounded with the reach as radius.
    const inner = [{ x: w, y: 0 }, { x: w, y: d }, { x: 0, y: d }];
    if (!hearth.round) return [...inner, { x: 0, y: d + f }, { x: w + f, y: d + f }, { x: w + f, y: 0 }];
    const arc: Pt[] = [];
    for (let i = 0; i <= ARC_STEPS / 2; i++) {
      const a = (Math.PI / 2) * (i / (ARC_STEPS / 2));
      arc.push({ x: w + f * Math.sin(a), y: d + f * Math.cos(a) });
    }
    return [...inner, { x: 0, y: d + f }, ...arc, { x: w + f, y: 0 }];
  }
  if (corner) {
    const cut = Math.min(w, d) * 0.55;
    const inner = [{ x: w, y: 0 }, { x: w, y: d - cut }, { x: w - cut, y: d }, { x: 0, y: d }];
    if (hearth.round) {
      const outer: Pt[] = [];
      for (let i = ARC_STEPS; i >= 0; i--) {
        const a = (Math.PI / 2) * (i / ARC_STEPS);
        outer.push({ x: (w + f) * Math.cos(a), y: (d + f) * Math.sin(a) });
      }
      // From the side wall round to the back wall, then back along the breast: the arc ends at (w+f, 0), next to inner[0].
      return [...outer, ...inner];
    }
    // Each face moved out by f; where two meet, the mitre.
    const k = f * Math.tan(Math.PI / 8);
    const outer = [{ x: w + f, y: 0 }, { x: w + f, y: d - cut + k }, { x: w - cut + k, y: d + f }, { x: 0, y: d + f }];
    return [...inner, ...outer.reverse()];
  }
  const s = HEARTH_SIDE_MM;
  if (hearth.round) {
    const rx = w / 2 + s;
    const out: Pt[] = [];
    for (let i = 0; i <= ARC_STEPS; i++) {
      const a = (Math.PI * i) / ARC_STEPS;
      out.push({ x: w / 2 + rx * Math.cos(a), y: d + f * Math.sin(a) });
    }
    return out;
  }
  return [{ x: -s, y: d }, { x: w + s, y: d }, { x: w + s, y: d + f }, { x: -s, y: d + f }];
}

/**
 * Where the golvskydd's grip stands, in the fireplace's own frame (mm, origin at its back left): the middle of the
 * golvskydd's front edge. Dragging it changes how far out the golvskydd goes ("ett mått som syns går att dra").
 */
export function hearthGripAt(corner: FireplaceCorner, { w, d }: GrammarDims, hearth: Hearth): Pt {
  const f = Math.max(0, hearth.frontMM);
  if (!corner) return { x: w / 2, y: d + f };
  if (corner === 'square') return hearth.round ? { x: w + f * Math.SQRT1_2, y: d + f * Math.SQRT1_2 } : { x: w + f, y: d + f };
  if (hearth.round) return { x: (w + f) * Math.SQRT1_2, y: (d + f) * Math.SQRT1_2 };
  const cut = Math.min(w, d) * 0.55;
  const k = f * Math.tan(Math.PI / 8);
  return { x: (w + f + w - cut + k) / 2, y: (d - cut + k + d + f) / 2 };
}

/** How far out the golvskydd goes when its grip is at `p` (the fireplace's own frame, mm); never below 0. */
export function hearthFrontAt(corner: FireplaceCorner, { w, d }: GrammarDims, hearth: Hearth, p: Pt): number {
  if (!corner) return Math.max(0, p.y - d);
  if (corner === 'square') {
    const dx = Math.max(0, p.x - w), dy = Math.max(0, p.y - d);
    return hearth.round ? Math.hypot(dx, dy) : (dx + dy) / 2;
  }
  if (hearth.round) return Math.max(0, (p.x + p.y) * Math.SQRT1_2 - (w + d) / 2);
  const cut = Math.min(w, d) * 0.55;
  return Math.max(0, (p.x + p.y - (w + d - cut)) * Math.SQRT1_2);
}

/** The golvskydd's area, m² (Mängder). */
export function hearthAreaM2(corner: FireplaceCorner, dims: GrammarDims, hearth: Hearth): number {
  const pts = hearthOutline(corner, dims, hearth);
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2 / 1e6;
}

/** Brick joints across the golvskydd, a course apart: the plan says it is brick. */
function brickJoints(pts: Pt[], course = 120): Prim[] {
  if (pts.length < 3) return [];
  const ys = pts.map((p) => p.y);
  const out: Prim[] = [];
  for (let y = Math.min(...ys) + course; y < Math.max(...ys) - course / 3; y += course) {
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      if ((p.y - y) * (q.y - y) < 0) xs.push(p.x + ((y - p.y) / (q.y - p.y)) * (q.x - p.x));
    }
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) out.push(seg(xs[i], y, xs[i + 1], y));
  }
  return out;
}

function hearthPlan(corner: FireplaceCorner, dims: GrammarDims, hearth?: Hearth): Prim[] {
  if (!hearth) return [];
  const pts = hearthOutline(corner, dims, hearth);
  if (pts.length < 3) return [];
  return [{ t: 'poly', pts: flat(pts), closed: true, line: 'hair' }, ...(hearth.material === 'brick' ? brickJoints(pts) : [])];
}

export function buildingPlan(spec: BuildingSpec, dims: GrammarDims, hearth?: Hearth, wallBehindMM?: number): Prim[] {
  const { w, d } = dims;
  if (spec.kind === 'pillar') {
    return [{ t: 'poly', pts: flat(buildingOutline(spec, dims)!), closed: true, line: 'outline', fill: 'tone' }];
  }
  // Above the cut plane, as on every plan: its edge dashed, nothing in it.
  if (spec.kind === 'loweredCeiling') return [{ t: 'rect', x: 0, y: 0, w, h: d, line: 'hidden' }];
  if (spec.kind === 'chimney') {
    // Cut masonry, filled like the walls it belongs to (Killinge's black square); the flue a clear box in it.
    const f = Math.min(w, d) * 0.4;
    return [
      { t: 'rect', x: 0, y: 0, w, h: d, line: 'outline', fill: 'cut' },
      { t: 'rect', x: (w - f) / 2, y: (d - f) / 2, w: f, h: f, line: 'hair', fill: 'paper' },
    ];
  }
  if (spec.corner) {
    // The firebox opens on the cut face and narrows toward the corner behind it; on a square block, round its corner.
    const corner = fireplaceCornerOf(spec);
    const outline = buildingOutline(spec, dims)!;
    return [
      { t: 'poly', pts: flat(outline), closed: true, line: 'outline', fill: 'tone' },
      { t: 'poly', pts: flat(fireboxOutline(corner, dims)), closed: true, line: 'hair', fill: 'paper' },
      ...hearthPlan(corner, dims, hearth),
    ];
  }
  // The firebox: wide at the front, narrowing to the back, the flue behind it.
  return [
    { t: 'rect', x: 0, y: 0, w, h: d, line: 'outline', fill: 'tone' },
    // Past the back it is drawn into the wall's fill, white: the hole in the wall behind (dom 12 dec § 3).
    { t: 'poly', pts: flat(fireboxOutline(false, dims, wallBehindMM)), closed: true, line: 'hair', fill: 'paper' },
    ...(fireboxIntoWallMM(d, wallBehindMM) > 0 ? [] : [{ t: 'circle', x: w / 2, y: d * 0.22, r: Math.min(w, d) * 0.1, line: 'hidden' } as Prim]),
    ...hearthPlan(false, dims, hearth),
  ];
}

export function buildingElevation(spec: BuildingSpec, { w, d: h }: GrammarDims, golv?: Hearth, look?: FireplaceLook): Prim[] {
  const out: Prim[] = [{ t: 'rect', x: 0, y: 0, w, h, line: 'outline', fill: 'tone' }];
  if (spec.kind === 'chimney' || spec.kind === 'loweredCeiling') return out;
  if (spec.kind === 'pillar') {
    const form = pillarFormOf(spec);
    if (form === 'square') return out;
    if (form === 'quarter') {
      // Seen from the room: the round turns away toward the right, so the hairlines close in on that side.
      for (const f of [0.5, 0.75, 0.9]) out.push(seg(w * Math.sin((f * Math.PI) / 2), 0, w * Math.sin((f * Math.PI) / 2), h));
      return out;
    }
    // The round read the architect's way: hairlines closing in toward the edges.
    for (const a of [0.25, 0.5, 0.75].map((f) => f * Math.PI)) {
      const x = (w / 2) * (1 - Math.cos(a));
      if (Math.abs(x - w / 2) > 1) out.push(seg(x, 0, x, h), seg(w - x, 0, w - x, h));
    }
    return out;
  }
  // The shelf on top, past the sides as in 3D; the opening below it, as wide as the firebox's front, over its sill.
  const shelf = (look?.shelf ?? 'stone') !== 'none';
  const o = FIREPLACE_SHELF_OVER_MM;
  const corner = fireplaceCornerOf(spec, look);
  const [fa, fb] = fireboxOutline(corner === 'square' ? false : corner, { w, d: w });
  // A square block opens round its corner: seen from the front, the opening runs to its free edge, no frame there.
  const openW = corner === 'square' ? squareOpeningMM(w, w).front : corner ? w * 0.56 : Math.abs(fb.x - fa.x);
  const openX = corner === 'square' ? w - openW : (w - openW) / 2;
  const { bottom: hearth, top } = fireplaceOpening(h);
  return [
    ...out,
    ...(shelf ? [{ t: 'rect', x: spec.corner ? 0 : -o, y: 0, w: w + (spec.corner ? o : 2 * o), h: Math.min(FIREPLACE_SHELF_MM, h * 0.07), line: 'outline', fill: 'tone' } as Prim] : []),
    { t: 'rect', x: openX, y: h - top, w: openW, h: top - hearth, r: corner === 'square' ? 0 : Math.min(60, openW * 0.12), line: 'outline', fill: 'paper' },
    seg(0, h - hearth, w, h - hearth),
    ...hearthElevation(spec.corner === true, w, h, golv),
  ];
}

/** A raised golvskydd seen from the front: a band at the floor, past the sides as far as it reaches. */
function hearthElevation(corner: boolean, w: number, h: number, golv?: Hearth): Prim[] {
  if (!golv || golv.raisedMM <= 0 || golv.frontMM <= 0) return [];
  const r = golv.raisedMM;
  const x0 = corner ? 0 : -HEARTH_SIDE_MM;
  const x1 = corner ? w + golv.frontMM : w + HEARTH_SIDE_MM;
  return [{ t: 'rect', x: x0, y: h - r, w: x1 - x0, h: r, line: 'outline', fill: 'tone' }];
}
