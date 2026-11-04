/**
 * Where a wall's length is written. Centred on the wall, never longer than the wall itself and
 * never over another wall's figure (short pieces in a row stacked "2 386 02 mm", blind review
 * 19 okt). The longer wall wins a clash; the shorter one is read off its neighbours. A room's name
 * wins over any length (blind review 390 px, 21 okt: "5 200 mm" across "Hall").
 *
 * Objects are soft: a length steps aside for the basin or the base units standing at the wall
 * (demot 21 okt: "2 200" across the basin), first to the wall's other side when that face is as
 * long, then along the wall (an outlet never turns the room's 4 000 into the outside's 4 300).
 * With no free place it is written where it was, because a wall without its length is worse
 * than a figure over a cabinet.
 */
import type { FloorMapShape } from '../../types';
import { isHiddenOnPlan } from '../planLayers';
import { objectBounds } from '../objects/objectModel';
import { doorLeaf, hasSill, openingPlacement } from './openingGeometry';
import { formatWorldAsMm, mmToWorld } from '../core/units';
import type { LabelBox } from './roomLabel';
import type { DimensionRun } from './wallRun';
import type { WallSideKey } from './wallSides';

/** Dimension text size on screen, px; a character is about this share of it wide. */
export const DIM_FONT_PX = 11;
const DIM_CHAR = 0.6;
/** Gap between the wall's face (its centre line, without a thickness) and the text's far edge, screen px. */
const DIM_OFFSET_PX = 14;

/** Along the wall (share of its length), then which side: the middle first, either side. */
const PLACES: Array<{ t: number; side: 1 | -1 }> = [
  { t: 0.5, side: 1 },
  { t: 0.5, side: -1 },
  ...[0.3, 0.7, 0.2, 0.8].flatMap((t) => [
    { t, side: 1 as const },
    { t, side: -1 as const },
  ]),
];

export interface DimensionLabel {
  key: string;
  /** The one wall a typed length moves; null for a length over several pieces. */
  wallId: string | null;
  x: number;
  y: number;
  /** Distance from (x, y) to the text's top edge in the wall's frame, world units (Konva offsetY). */
  offsetY: number;
  width: number;
  angle: number;
  text: string;
  /** The wall face the text stands beside ("front" = the normal (-uy, ux) of run a → b): the length written and typed. */
  face: WallSideKey;
}

/**
 * A run's faces: each one's length (world units), how far they stand from the centre line, and
 * the face a room lies beside when only one does. Without them, both faces read the centre line.
 */
export type RunFaces = Record<WallSideKey, number> & {
  halfThickness?: number;
  roomSide?: WallSideKey | null;
  skip?: boolean;
  /** Written after the figure when it is not the inside ("väggmitt"): every such number says what it is (CLAUDE.md). */
  suffix?: string;
};
export type FacesOf = (run: DimensionRun) => RunFaces;

const overlaps = (a: LabelBox, b: LabelBox) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

export function dimensionLabels(
  runs: DimensionRun[],
  zoom: number,
  keepClear: LabelBox[] = [],
  objects: LabelBox[] = [],
  facesOf?: FacesOf,
): DimensionLabel[] {
  const items = runs.flatMap((run) => {
    const length = Math.hypot(run.b.x - run.a.x, run.b.y - run.a.y);
    const faces: RunFaces = facesOf?.(run) ?? { front: length, back: length };
    if (faces.skip) return [];
    const tail = faces.suffix ? ` ${faces.suffix}` : '';
    const texts = { front: formatWorldAsMm(faces.front) + tail, back: formatWorldAsMm(faces.back) + tail };
    let angle = (Math.atan2(run.b.y - run.a.y, run.b.x - run.a.x) * 180) / Math.PI;
    if (angle > 90 || angle < -90) angle += 180; // keep text upright
    // Measured from the end the upright text reads from, so t runs left to right on screen.
    const flip = Math.abs((Math.atan2(run.b.y - run.a.y, run.b.x - run.a.x) * 180) / Math.PI - angle) > 1;
    const [from, to] = flip ? [run.b, run.a] : [run.a, run.b];
    const textWidth = (text: string) => (text.length * DIM_CHAR * DIM_FONT_PX) / zoom;
    // Placed by the wider of the two, so the side it lands on never depends on which it reads.
    const width = Math.max(textWidth(texts.front), textWidth(texts.back));
    // The upright text's "above" in the run's frame: which face that is.
    const r = (angle * Math.PI) / 180;
    const aboveIsFront = Math.sin(r) * -(run.b.y - run.a.y) + -Math.cos(r) * (run.b.x - run.a.x) > 0;
    // A wall with a room on one side is read from the room: what was typed, what is measured there.
    const first: 1 | -1 = faces.roomSide ? ((faces.roomSide === 'front') === aboveIsFront ? 1 : -1) : 1;
    // Out past the face, with a hair of air: the figure never touches the wall it measures.
    const clear = faces.halfThickness ? faces.halfThickness + 3 / zoom : 0;
    return [{ run, from, to, length, angle, texts, textWidth, width, aboveIsFront, first, clear }];
  });

  const placed: LabelBox[] = [...keepClear];
  const out: DimensionLabel[] = [];
  const h = (DIM_FONT_PX + 4) / zoom;
  const off = DIM_OFFSET_PX / zoom;

  for (const d of [...items].sort((a, b) => b.length - a.length)) {
    if (d.length * zoom < 40 || d.width > 0.9 * d.length) continue; // too small to label
    const r = (d.angle * Math.PI) / 180;
    const candidates = PLACES.filter(({ t }) => Math.abs(t - 0.5) * d.length + d.width / 2 <= d.length / 2).map(
      ({ t, side: s }) => {
        const side = (s * d.first) as 1 | -1;
        const x = d.from.x + (d.to.x - d.from.x) * t;
        const y = d.from.y + (d.to.y - d.from.y) * t;
        // Text top in the wall's frame: above the wall, or mirrored below it, clear of its face.
        const top = side === 1 ? -(off + d.clear) : off + d.clear - h;
        const corners = [[-d.width / 2, top], [d.width / 2, top], [-d.width / 2, top + h], [d.width / 2, top + h]].map(
          ([u, v]) => ({ x: x + u * Math.cos(r) - v * Math.sin(r), y: y + u * Math.sin(r) + v * Math.cos(r) }),
        );
        const box = {
          x0: Math.min(...corners.map((p) => p.x)),
          y0: Math.min(...corners.map((p) => p.y)),
          x1: Math.max(...corners.map((p) => p.x)),
          y1: Math.max(...corners.map((p) => p.y)),
        };
        return { x, y, offsetY: -top, box, side };
      },
    );
    const blocked = (c: (typeof candidates)[number], boxes: LabelBox[]) => boxes.some((b) => overlaps(c.box, b));
    // A name or a longer length in the middle still means "read it off the neighbours", as before;
    // only an object sends the length looking for another place.
    const middle = candidates[0];
    if (!middle || blocked(middle, placed)) continue;
    // Stepping aside never changes the figure: the other side is the other face (outside a room
    // that is the wall's outer length, 4 000 read as 4 300 once outlets stood at the wall, våg 4).
    // So the length crosses only when both faces read alike, and otherwise moves along its own face.
    const faceAt = (c: (typeof candidates)[number]): WallSideKey => ((c.side === 1) === d.aboveIsFront ? 'front' : 'back');
    const sameFigure = (c: (typeof candidates)[number]) => d.texts[faceAt(c)] === d.texts[faceAt(middle)];
    const free = (c: (typeof candidates)[number]) => !blocked(c, placed) && !blocked(c, objects) && sameFigure(c);
    const pick = blocked(middle, objects) ? (candidates.find(free) ?? middle) : middle;
    placed.push(pick.box);
    const face = faceAt(pick);
    out.push({
      key: d.run.face ? `${d.run.ids.join('+')}@${Math.round(d.run.a.x)},${Math.round(d.run.a.y)}` : d.run.ids.join('+'),
      wallId: d.run.ids.length === 1 && (!d.run.face || d.run.onlyBesideRoom) ? d.run.ids[0] : null,
      x: pick.x,
      y: pick.y,
      offsetY: pick.offsetY,
      width: d.textWidth(d.texts[face]),
      angle: d.angle,
      text: d.texts[face],
      face,
    });
  }
  return out;
}

/** The boxes of the objects the plan draws (the same ones ObjectsLayer shows), for lengths to step around. */
export function planObjectBoxes(shapes: FloorMapShape[], planId: string | null, hiddenCategories: string[]): LabelBox[] {
  const out: LabelBox[] = [];
  for (const s of shapes) {
    if (!s.metadata?.isUnifiedObject || typeof s.metadata?.unifiedObjectId !== 'string') continue;
    if (planId && s.planId && s.planId !== planId) continue;
    if (s.hidden || isHiddenOnPlan(s, hiddenCategories)) continue;
    const b = objectBounds(s);
    if (b) out.push({ x0: b.minX, y0: b.minY, x1: b.maxX, y1: b.maxY });
  }
  return [...out, ...swingBoxes(shapes, planId)];
}

/**
 * A door's leaf and swing, as a box a wall's length keeps clear of (Cowork F417: the swing was drawn
 * over "3 050 mm"). The quarter circle drawn in OpeningsLayer, from the hinge.
 */
/** How far past a wall's face a length is written, mm: the reach of an opening's keep-clear box. */
const GAP_REACH_MM = 220;

function swingBoxes(shapes: FloorMapShape[], planId: string | null): LabelBox[] {
  const walls = new Map(shapes.filter((s) => s.type === 'wall').map((w) => [w.id, w]));
  const out: LabelBox[] = [];
  for (const o of shapes) {
    if (o.type !== 'opening' || o.hidden || !o.parentWallId) continue;
    if (planId && o.planId && o.planId !== planId) continue;
    const kind = o.openingKind ?? 'door';
    const wall = walls.get(o.parentWallId);
    const placement = wall && openingPlacement(o, wall);
    if (!placement) continue;
    // The gap itself, out past both faces as far as a length stands: a figure written across a door or
    // a passage reads as "2 [door] mm" (blind review 4 nov). Windows keep the wall's line, so not them.
    if (!hasSill(kind)) {
      const { u, n, halfThickness } = placement.frame;
      const hw = placement.widthWorld / 2;
      const reach = halfThickness + mmToWorld(GAP_REACH_MM);
      const c = placement.center;
      const pts = [-1, 1].flatMap((a) => [-1, 1].map((b) => ({ x: c.x + u.x * hw * a + n.x * reach * b, y: c.y + u.y * hw * a + n.y * reach * b })));
      out.push({
        x0: Math.min(...pts.map((p) => p.x)),
        y0: Math.min(...pts.map((p) => p.y)),
        x1: Math.max(...pts.map((p) => p.x)),
        y1: Math.max(...pts.map((p) => p.y)),
      });
    }
    if (kind !== 'door' && kind !== 'balcony_door') continue;
    const { hinge, arcRotationDeg } = doorLeaf(placement, o.openingDirection, o.metadata?.swingSide as 'left' | 'right' | undefined);
    const r = placement.widthWorld;
    const pts = [hinge];
    for (let a = 0; a <= 90; a += 15) {
      const rad = ((arcRotationDeg + a) * Math.PI) / 180;
      pts.push({ x: hinge.x + r * Math.cos(rad), y: hinge.y + r * Math.sin(rad) });
    }
    out.push({
      x0: Math.min(...pts.map((p) => p.x)),
      y0: Math.min(...pts.map((p) => p.y)),
      x1: Math.max(...pts.map((p) => p.x)),
      y1: Math.max(...pts.map((p) => p.y)),
    });
  }
  return out;
}
