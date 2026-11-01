/**
 * The plan as sheet items, from the geometry the planner draws with: the wall
 * graph's outlines (one body, no seams), the openings' placement and door
 * leaves, the objects' grammar prims, the electrician's traced symbols, the
 * worktops of `sceneWorktops`. One builder for every plan on a sheet:
 *
 * - `plan`: Planritning; lights as the fittings they are, no sockets.
 * - `floor`: Golv; the floor named in each room, golvvärme, the cabinets
 *   standing on the floor DASHED (Jossi's flooring sheet: the floor runs under them).
 * - `electrical`: El & tak; the symbols, the furnishing as a faint backdrop.
 * - `all`: Allt.
 *
 * A room sheet cuts one room out (`roomId`): its walls and what stands in it,
 * clipped a little outside its walls, with its lengths dimensioned.
 *
 * Model mm out, y down like the plan. Pure apart from the object catalog.
 */

import type { TFunction } from 'i18next';
import type { FloorMapShape, LineCoordinates, PolygonCoordinates } from '../../types';
import { getWallGraph } from '../geometry/wallGraph';
import { doorLeaf, openingHeights, openingPlacement } from '../geometry/openingGeometry';
import { getObjectDef, objectDimensionsMM, objectGrammarContext, objectOutlineMM, objectPlacement, objectTint } from '../objects/objectModel';
import { planPrims, isOverhead } from '../../objectLibrary/grammar';
import { codeKey, CODE_FALLBACK } from '../../objectLibrary/grammar/objectStyle';
import { isHiddenOnPlan, planCategory } from '../planLayers';
import { standsOnFloorSheet } from '../objects/underFloor';
import { SHEETS, type SheetId } from '../sheets';
import { isBoundary, isRailing } from '../../utils/wallKind';
import { isGlassWall } from '../../utils/wallGlass';
import { roomLabelPlacements } from '../render/roomLabels';
import { traceSymbol, SYMBOL_MM } from '../render/ElectricalSymbol';
import { resolveSceneObject } from '../../3d/utils/sceneObjects';
import { sceneWorktops } from '../../3d/utils/sceneWorktops';
import { pointInPolygon } from '../geometry/pointInPolygon';
import { wallPages } from '../../elevation/edgeRuns';
import {
  HIDDEN_DASH,
  INK,
  PEN,
  PathRecorder,
  arcSegs,
  compose,
  hidden,
  itemsBounds,
  lineSegs,
  polySegs,
  rectSegs,
  rotateDeg,
  scaleBy,
  stroke,
  svgPathSegs,
  transformSegs,
  translate,
  type Affine,
  type Box,
  type DItem,
} from './drawing';
import { primItems } from './primItems';
import { DIM, dimension } from './dimension';
import { CAP } from './textPlacement';
import { dimensionRuns } from '../geometry/wallRun';
import { DIM_FONT_PX, dimensionLabels } from '../geometry/dimensionLabels';
import { runFaces, type DimensionReference } from '../geometry/faceLength';
import { roomLabelBox } from '../geometry/roomLabel';

type Pt = { x: number; y: number };

export type PlanMode = Exclude<SheetId, never>;

export interface PlanViewInput {
  shapes: FloorMapShape[];
  planId: string | null;
  /** World units per mm (the store's pixelsPerMm). */
  pxPerMm: number;
  /** Model mm per paper mm: 20 at 1:20. */
  scale: number;
  mode: PlanMode;
  /** Cut out one room (the room sheet). */
  roomId?: string;
  /** Lengths along the room's walls (room sheet). */
  dimensions?: boolean;
  /** The whole plan's wall lengths as the planner writes them (Visning → Mått), to the faces or the centre lines. */
  lengths?: DimensionReference | null;
  t: TFunction;
}

export interface PlanView {
  items: DItem[];
  bounds: Box;
}
/** Around a cut-out room, model mm: enough for the walls and a door's swing into the hall. */
const ROOM_MARGIN_MM = 300;
/** The room sheet's lengths sit this far outside the walls, paper mm. */
const DIM_OUT = 7;

const onPlan = (s: FloorMapShape, planId: string | null) => !s.hidden && (!planId || !s.planId || s.planId === planId) && s.shapeViewMode !== 'elevation';

export function buildPlanView(input: PlanViewInput): PlanView {
  const { shapes, planId, pxPerMm: ppm, scale, mode, roomId, t } = input;
  const mm = (w: number) => w / ppm;
  const P = (p: Pt): Pt => ({ x: mm(p.x), y: mm(p.y) });
  const sheet = SHEETS.find((s) => s.id === (mode === 'all' ? 'all' : mode)) ?? SHEETS[0];
  const hiddenKeys = sheet.hidden;

  const room = roomId ? shapes.find((s) => s.id === roomId && s.type === 'room') : undefined;
  const roomPts = room ? ((room.coordinates as PolygonCoordinates).points ?? []).map(P) : [];
  let clip: Box | null = null;
  if (roomPts.length) {
    const xs = roomPts.map((p) => p.x), ys = roomPts.map((p) => p.y);
    const x0 = Math.min(...xs) - ROOM_MARGIN_MM, y0 = Math.min(...ys) - ROOM_MARGIN_MM;
    clip = { x: x0, y: y0, w: Math.max(...xs) + ROOM_MARGIN_MM - x0, h: Math.max(...ys) + ROOM_MARGIN_MM - y0 };
  }
  const near = (p: Pt) => !clip || (p.x > clip.x - 2000 && p.x < clip.x + clip.w + 2000 && p.y > clip.y - 2000 && p.y < clip.y + clip.h + 2000);

  const items: DItem[] = [];

  // ── Room names, floors ────────────────────────────────────────────────
  const rooms = shapes.filter((s) => s.type === 'room' && onPlan(s, planId) && !s.metadata?.isUnifiedObject);
  const labels = roomLabelPlacements(shapes, planId, true, t);
  for (const r of rooms) {
    const pts = ((r.coordinates as PolygonCoordinates).points ?? []).map(P);
    if (pts.length < 3 || (room && r.id !== room.id && !pts.some(near))) continue;
    if (mode === 'floor') {
      for (const z of r.floorZones ?? []) {
        const zp = z.points.map(P);
        items.push(stroke(polySegs(zp), 'hair'));
        if (z.heating) items.push(hidden(polySegs(insetBox(zp, 60)), { stroke: INK.ink }));
      }
      if (r.floorHeating) items.push(hidden(polySegs(insetBox(pts, 80)), { stroke: INK.ink, width: PEN.hair }));
    }
    const at = labels.get(r.id);
    if (!at) continue;
    const a = P(at.anchor);
    const lines = at.label.split('\n');
    if (mode === 'floor') {
      if (r.surfaceLabel) lines.push(r.surfaceLabel);
      if (r.floorHeating) lines.push(t('drawingSheet.floorHeating', 'GOLVVÄRME'));
    }
    const lh = 3.2 * scale;
    lines.forEach((line, i) =>
      items.push({ k: 'text', x: a.x, y: a.y + (i - (lines.length - 1) / 2) * lh, text: line, size: i === 0 ? 2.2 : 1.7, anchor: 'middle', color: i === 0 ? INK.ink : INK.hidden }),
    );
  }

  // ── Walls: stroked twice as wide, then filled, so only the union's edge shows ──
  const graph = getWallGraph(shapes, planId);
  const wallById = new Map(shapes.filter((s) => s.type === 'wall').map((s) => [s.id, s]));
  const solid = graph.outlines.filter((o) => {
    const w = wallById.get(o.wallId);
    return w && !w.hidden && !isBoundary(w) && !isRailing(w) && o.points.some((p) => near(P(p)));
  });
  for (const o of solid) items.push(stroke(polySegs(o.points.map(P)), 'heavy', { width: PEN.heavy * 2 }));
  for (const o of solid) {
    const glass = isGlassWall(wallById.get(o.wallId));
    items.push({ k: 'path', segs: polySegs(o.points.map(P)), fill: glass ? INK.paper : INK.cut });
  }
  for (const w of wallById.values()) {
    if (!isRailing(w) || w.hidden) continue;
    const c = w.coordinates as LineCoordinates;
    items.push(stroke(lineSegs(mm(c.x1), mm(c.y1), mm(c.x2), mm(c.y2)), 'outline'));
  }

  // ── Openings ────────────────────────────────────────────────────────
  for (const o of shapes) {
    if (o.type !== 'opening' || !o.parentWallId || !onPlan(o, planId)) continue;
    const wall = wallById.get(o.parentWallId);
    if (!wall) continue;
    const pl = openingPlacement(o, wall);
    if (!pl || !near(P(pl.center))) continue;
    items.push(...openingItems(o, pl, P, mm));
  }

  // ── Worktops over their units ─────────────────────────────────────────
  const objects = shapes
    .filter((s) => s.metadata?.isUnifiedObject && typeof s.metadata?.unifiedObjectId === 'string' && onPlan(s, planId))
    .filter((s) => near(P(objectPlacement(s).center)))
    .filter((s) => !roomPts.length || pointInPolygon(P(objectPlacement(s).center), roomPts) || nearEdge(P(objectPlacement(s).center), roomPts, 80))
    .sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));
  const isLight = (s: FloorMapShape) => getObjectDef(s)?.grammar?.kind === 'light';
  const shown = objects.filter((s) => !isHiddenOnPlan(s, hiddenKeys) || (mode === 'plan' && isLight(s)));
  const faint = (s: FloorMapShape) => !!sheet.focus && !sheet.focus.includes(planCategory(s) ?? '');
  const underFloor = (s: FloorMapShape) => mode === 'floor' && standsOnFloorSheet(s);
  const resolved = shown.map((o) => resolveSceneObject(o, ppm, shapes)).filter((o): o is NonNullable<typeof o> => !!o);
  const worktops = sceneWorktops(resolved);
  const underTop = new Set(worktops.flatMap((w) => w.ids));

  const objectItems = (s: FloorMapShape) =>
    planObjectItems(s, { mm, P, asHidden: underFloor(s) || underTop.has(s.id) || faint(s), faint: faint(s), symbolOnly: mode === 'electrical', fittingOnly: mode === 'plan', t });
  for (const s of shown.filter((x) => underTop.has(x.id))) items.push(...objectItems(s));
  for (const w of worktops) {
    const m = compose(translate(-w.length / 2, -w.depth / 2), compose(rotateDeg(w.rotationDeg), translate(w.centerX, w.centerY)));
    const dashed = mode !== 'plan' && mode !== 'all';
    if (!dashed) items.push({ k: 'path', segs: transformSegs(rectSegs(0, 0, w.length, w.depth), m), fill: w.color ?? INK.tone });
    for (const [x1, y1, x2, y2] of w.hidden) {
      const local = compose(rotateDeg(w.rotationDeg), translate(w.centerX, w.centerY));
      items.push(hidden(transformSegs(lineSegs(x1, y1, x2, y2), local)));
    }
    items.push(dashed ? hidden(transformSegs(rectSegs(0, 0, w.length, w.depth), m)) : stroke(transformSegs(rectSegs(0, 0, w.length, w.depth), m), 'outline'));
  }
  for (const s of shown.filter((x) => !underTop.has(x.id))) items.push(...objectItems(s));

  // ── Cut one room out ───────────────────────────────────────────────
  let out: DItem[] = items;
  if (clip) out = [{ k: 'clip', ...clip, items }];

  if (room && input.dimensions && roomPts.length >= 3) out.push(...roomDimensions(room, shapes, wallById, ppm, scale, clip!));
  if (!room && input.lengths) out.push(...planLengths(shapes, planId, ppm, scale, input.lengths, labels));

  const bounds = clip ?? itemsBounds(items) ?? { x: 0, y: 0, w: 1000, h: 1000 };
  return { items: out, bounds: itemsBounds(out, scale) ?? bounds };
}

/**
 * The plan's wall lengths where the planner writes them, at the sheet's dimension size: the same
 * figures (the inside a tumstock measures, blind designer 31 okt: "det snickaren behöver") and the
 * same places, read by the planner's own label placer at the zoom that makes its font the sheet's.
 */
function planLengths(
  shapes: FloorMapShape[],
  planId: string | null,
  ppm: number,
  scale: number,
  reference: DimensionReference,
  roomLabels: ReturnType<typeof roomLabelPlacements>,
): DItem[] {
  const graph = getWallGraph(shapes, planId);
  const wallById = new Map(shapes.filter((s) => s.type === 'wall').map((s) => [s.id, s]));
  const drawn = graph.outlines.map((o) => wallById.get(o.wallId)).filter((w): w is FloorMapShape => !!w);
  const fontMm = DIM.text / CAP;
  const zoom = DIM_FONT_PX / (fontMm * scale * ppm);
  const labels = dimensionLabels(
    dimensionRuns(drawn.filter((w) => !isBoundary(w)), drawn, ppm),
    zoom,
    [...roomLabels.values()].map((l) => roomLabelBox(l.anchor, l.label, zoom)),
    [],
    (run) => runFaces(run, drawn, shapes, planId, reference),
  );
  const fs = DIM_FONT_PX / zoom;
  return labels.map((d): DItem => {
    const r = (d.angle * Math.PI) / 180;
    // The middle of the capitals, in the label's own frame: its top plus half a line.
    const v = -d.offsetY + fs * 0.55;
    return { k: 'text', x: (d.x - v * Math.sin(r)) / ppm, y: (d.y + v * Math.cos(r)) / ppm, text: d.text.replace(/ mm$/, ''), size: DIM.text, anchor: 'middle', rotate: d.angle, color: INK.ink };
  });
}

/** A polygon's bounding box pulled in by `d` (heating and zones are drawn just inside). */
function insetBox(pts: Pt[], d: number): Pt[] {
  const cx = pts.reduce((n, p) => n + p.x, 0) / pts.length, cy = pts.reduce((n, p) => n + p.y, 0) / pts.length;
  return pts.map((p) => {
    const dx = p.x - cx, dy = p.y - cy, L = Math.hypot(dx, dy) || 1;
    return { x: p.x - (dx / L) * d, y: p.y - (dy / L) * d };
  });
}

function nearEdge(p: Pt, poly: Pt[], d: number): boolean {
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const L2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / L2));
    if (Math.hypot(p.x - (a.x + t * (b.x - a.x)), p.y - (a.y + t * (b.y - a.y))) <= d) return true;
  }
  return false;
}

function openingItems(o: FloorMapShape, pl: NonNullable<ReturnType<typeof openingPlacement>>, P: (p: Pt) => Pt, mm: (w: number) => number): DItem[] {
  const out: DItem[] = [];
  const { frame } = pl;
  const n = frame.n, u = frame.u;
  const ht = mm(frame.halfThickness);
  const s = P(pl.edgeStart), e = P(pl.edgeEnd);
  const off = (p: Pt, d: number) => ({ x: p.x + n.x * d, y: p.y + n.y * d });
  const kind = o.openingKind ?? 'door';
  if (kind === 'niche') {
    const overhead = openingHeights(o).sillMM >= 1000;
    const draw = overhead ? hidden : (segs: ReturnType<typeof lineSegs>) => stroke(segs, 'outline');
    out.push(draw(polySegs([off(s, ht), off(s, -ht), off(e, -ht), off(e, ht)], false)));
    return out;
  }
  // The cut through the wall, then the jambs.
  out.push({ k: 'path', segs: polySegs(pl.rect.map(P)), fill: INK.paper });
  for (const p of [s, e]) {
    const a = off(p, ht), b = off(p, -ht);
    out.push(stroke(lineSegs(a.x, a.y, b.x, b.y), 'outline'));
  }
  const width = Math.hypot(e.x - s.x, e.y - s.y);
  if (kind === 'window') {
    for (const d of [ht * 0.35, -ht * 0.35]) {
      const a = off(s, d), b = off(e, d);
      out.push(stroke(lineSegs(a.x, a.y, b.x, b.y), 'hair'));
    }
    const a = off(s, 0), b = off(e, 0);
    out.push(stroke(lineSegs(a.x, a.y, b.x, b.y), 'hair'));
    return out;
  }
  if (kind === 'passage') return out;
  if (kind === 'sliding') {
    const half = width / 2 + 40;
    for (const [from, d] of [[s, ht * 0.3], [e, -ht * 0.3]] as const) {
      const dir = from === s ? 1 : -1;
      const a = off(from, d), b = { x: a.x + u.x * half * dir, y: a.y + u.y * half * dir };
      out.push(stroke(lineSegs(a.x, a.y, b.x, b.y), 'outline'));
    }
    return out;
  }
  // Door and balcony door: the leaf open at 90° and its swing.
  const leaf = doorLeaf(pl, o.openingDirection, o.metadata?.swingSide as 'left' | 'right' | undefined);
  const h = P(leaf.hinge), l = P(leaf.leafEnd);
  out.push(stroke(lineSegs(h.x, h.y, l.x, l.y), 'heavy'));
  const a0 = (leaf.arcRotationDeg * Math.PI) / 180;
  out.push({ k: 'path', segs: arcSegs(h.x, h.y, width, width, a0, a0 + Math.PI / 2), stroke: INK.ink, width: PEN.hair, dash: HIDDEN_DASH });
  if (kind === 'balcony_door') {
    const a = off(s, 0), b = off(e, 0);
    out.push(stroke(lineSegs(a.x, a.y, b.x, b.y), 'hair'));
  }
  return out;
}

interface ObjectDrawOpts {
  mm: (w: number) => number;
  P: (p: Pt) => Pt;
  /** Dashed, unfilled: under the floor sheet's top, under the worktop, or out of the sheet's focus. */
  asHidden: boolean;
  faint: boolean;
  /** El & tak: the electrician's symbol only. */
  symbolOnly: boolean;
  /** Planritning: a light as its fitting, never the symbol. */
  fittingOnly: boolean;
  t: TFunction;
}

/** One library object in plan: grammar prims, the traced symbol, or the catalog's static paths. */
export function planObjectItems(s: FloorMapShape, o: ObjectDrawOpts): DItem[] {
  const def = getObjectDef(s);
  const size = objectDimensionsMM(s);
  if (!def || !size) return [];
  const { center, rotation } = objectPlacement(s);
  const c = o.P(center);
  const scl = (s.metadata?.scale as number) || 1;
  const w = size.width * scl, d = size.depth * scl;
  // Object frame: origin at its top-left corner, x along its width, y into the room.
  const place: Affine = compose(translate(-w / 2, -d / 2), compose(rotateDeg(rotation), translate(c.x, c.y)));
  const codeText = (code: keyof typeof CODE_FALLBACK) => o.t(codeKey(code), CODE_FALLBACK[code]);
  const outline = objectOutlineMM(s);
  const out: DItem[] = [];
  if (outline) {
    const m = compose(scaleBy(scl), compose(rotateDeg(rotation), translate(c.x, c.y)));
    const segs = transformSegs(polySegs(outline), m);
    out.push(o.asHidden ? hidden(segs) : { k: 'path', segs, fill: objectTint(s) ?? INK.tone, stroke: INK.ink, width: PEN.outline });
    return out;
  }
  const ctx = objectGrammarContext(s);
  if (def.electrical) {
    const onWall = !!s.wallRelative?.wallId;
    const isFitting = def.grammar?.kind === 'light';
    if (isFitting && !o.symbolOnly && def.grammar) {
      out.push(...primItems(planPrims(def.grammar, { w, d }, ctx), place, { asHidden: o.asHidden, codeText }));
    }
    if (isFitting && o.fittingOnly) return out;
    // The electrician's symbol at its sheet size, traced by the planner's own code.
    const rec = new PathRecorder(compose(rotateDeg(rotation), translate(c.x, c.y)));
    traceSymbol(rec as unknown as CanvasRenderingContext2D, def.electrical, SYMBOL_MM, onWall ? -d / 2 : 0, w, w, typeof s.metadata?.spots === 'number' ? s.metadata.spots : undefined);
    out.push({ k: 'path', segs: rec.segs, stroke: INK.ink, width: PEN.outline, dash: def.electrical.symbol === 'lamp' ? HIDDEN_DASH : undefined });
    if (def.electrical.label) {
      const lp = compose(rotateDeg(rotation), translate(c.x, c.y));
      const [x, y] = [lp[4] + lp[0] * SYMBOL_MM * 0.3 + lp[2] * (onWall ? -d / 2 + SYMBOL_MM * 0.3 : SYMBOL_MM * 0.3), lp[5] + lp[1] * SYMBOL_MM * 0.3 + lp[3] * (onWall ? -d / 2 + SYMBOL_MM * 0.3 : SYMBOL_MM * 0.3)];
      out.push({ k: 'text', x, y, text: def.electrical.label, size: 1.3, anchor: 'start', color: INK.ink });
    }
    return out;
  }
  if (def.grammar) {
    const prims = planPrims(def.grammar, { w, d }, ctx);
    const overhead = isOverhead(ctx);
    out.push(...primItems(prims, place, { asHidden: o.asHidden || overhead, color: objectTint(s), codeText, noFill: o.faint }));
    return out;
  }
  // An older catalog symbol: its SVG paths stretched to the object's box, as the plan draws them.
  const sym = def.floorPlanSymbol;
  const [, , vbW, vbH] = sym.viewBox.split(' ').map(Number);
  const m = compose(scaleBy(w / (vbW || 1), d / (vbH || 1)), place);
  for (const p of sym.paths) {
    const segs = transformSegs(svgPathSegs(p.d), m);
    if (o.asHidden) out.push(hidden(segs));
    else out.push({ k: 'path', segs, fill: p.fill && p.fill !== 'none' ? objectTint(s) ?? p.fill : undefined, stroke: p.stroke === 'none' ? undefined : INK.ink, width: PEN.hair });
  }
  return out;
}

/** Each wall's length inside the room, outside its walls (Jossi's chains above the plan). */
function roomDimensions(room: FloorMapShape, shapes: FloorMapShape[], wallById: Map<string, FloorMapShape>, ppm: number, scale: number, clip: Box): DItem[] {
  const pts = (room.coordinates as PolygonCoordinates).points ?? [];
  const walls = [...wallById.values()]
    .filter((w) => !isBoundary(w))
    .map((w) => ({ id: w.id, ...(w.coordinates as LineCoordinates), thicknessMM: w.thicknessMM }));
  const pages = wallPages(pts, walls, ppm);
  const area = pts.reduce((n, p, i) => {
    const q = pts[(i + 1) % pts.length];
    return n + p.x * q.y - q.x * p.y;
  }, 0);
  const out: DItem[] = [];
  for (const page of pages) {
    const a = { x: page.start.x / ppm, y: page.start.y / ppm }, b = { x: page.end.x / ppm, y: page.end.y / ppm };
    // Outward: for a clockwise loop on screen (area > 0 with y down), the left of each edge is outside.
    const side: 1 | -1 = area > 0 ? 1 : -1;
    const ux = (b.x - a.x), uy = (b.y - a.y), L = Math.hypot(ux, uy) || 1;
    const nx = (uy / L) * side, ny = (-ux / L) * side;
    // Out to the clip's edge: the dimension sits just outside the cut-out, clear of the walls.
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const toEdge = Math.abs(nx) > Math.abs(ny)
      ? (nx > 0 ? clip.x + clip.w - mid.x : mid.x - clip.x)
      : (ny > 0 ? clip.y + clip.h - mid.y : mid.y - clip.y);
    out.push(...dimension(a, b, side, toEdge / scale + DIM_OUT - 4, scale));
  }
  void shapes;
  return out;
}
