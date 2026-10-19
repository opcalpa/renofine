/**
 * Read the line work out of a vector PDF page, without rasterizing it.
 *
 * An architect's drawing is not a picture of walls, it IS the walls: every line
 * is stored with its exact coordinates. Rasterizing an A1 sheet to 1600 px
 * throws that away (a 180 mm wall becomes 1–2 px) and then asks a model to guess
 * it back. This walks pdf.js's operator list instead and returns every straight
 * stroke in page points, with the current transform applied.
 *
 * Pure: the caller passes pdf.js's OPS table and the operator list, so this file
 * has no runtime imports and runs both in the browser and in the eval harness.
 */

export interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Optional-content layer name, '' when the PDF has none. Diagnostic only. */
  layer: string;
  /**
   * Set when the segment belongs to a closed subpath: that loop's bounding box,
   * page units. A bathtub, a sink or a cabinet is one small closed loop that is
   * wide both ways; a wall piece drawn as a loop is long and thin.
   */
  loop?: { w: number; h: number };
  /** Part of the outline of a tone fill, which `fills` already carries exactly. */
  tone?: true;
  /** …painted as a fill only, never stroked: an outline nobody drew as a line. */
  fillOnly?: true;
  /** Stroked in grey: on an electrical plan, the line from a switch to its lamps. */
  gray?: true;
}

/** Start and end of a curve. A door swing ends on the jamb it closes against. */
export interface ArcEnds {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** A filled area that is neither white nor black: a floor drawn as a tone. */
export interface FillRing {
  points: { x: number; y: number }[];
  /** Rings of the same path inside the outline: a frame of tone around a hatch. */
  holes?: { x: number; y: number }[][];
  /** '#rrggbb'. */
  color: string;
}

/**
 * A short curve piece, kept with its midpoint: three points fix the circle it
 * lies on, so dashed circles (a lamp in a ceiling plan) are found from their
 * dashes. Long curves (door swings) stay in `arcs` only.
 */
export interface CurvePiece {
  gray?: true;
  x0: number;
  y0: number;
  xm: number;
  ym: number;
  x1: number;
  y1: number;
}

export interface PageLines {
  segments: Segment[];
  arcs: ArcEnds[];
  /** Curve pieces under CURVE_PIECE_PT across, and grey curves of any length, for symbol reading. Absent on older callers. */
  curves?: CurvePiece[];
  /** Grey (or coloured) filled areas bigger than a dot. Absent on older callers. */
  fills?: FillRing[];
  /**
   * Straight lines the hatch removal took out (hatch.ts): a stair's nosings are short and close,
   * like hatch, so they go with it. Kept here for the stair finder only (stairs.ts).
   */
  stairLines?: Segment[];
  /** Page size in points (1/72 inch), y pointing down like the canvas. */
  width: number;
  height: number;
}

type Matrix = [number, number, number, number, number, number];

interface OperatorList {
  fnArray: ArrayLike<number>;
  argsArray: ArrayLike<unknown>;
}

/** pdf.js path-data opcodes inside a constructPath argument. */
const MOVE_TO = 0;
const LINE_TO = 1;
const CURVE_TO = 2;
const QUAD_TO = 3;
const CLOSE_PATH = 4;

const multiply = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];

const apply = (m: Matrix, x: number, y: number): [number, number] => [
  m[0] * x + m[2] * y + m[4],
  m[1] * x + m[3] * y + m[5],
];

/**
 * Curves never bound a room (door swings, revision clouds, vectorized text), so
 * they are not segments. Their end points are kept, because a door swing is the
 * one thing that tells a door from an opening.
 */
export function extractPageLines(
  ops: Record<string, number>,
  list: OperatorList,
  page: { width: number; height: number },
  layerNames: Record<string, string> = {},
): PageLines {
  const segments: Segment[] = [];
  const arcs: ArcEnds[] = [];
  // PDF space is y-up from the bottom-left; flip once so everything downstream
  // reads like the canvas.
  let ctm: Matrix = [1, 0, 0, -1, 0, page.height];
  const ctmStack: Matrix[] = [];
  let layer = '';
  const layerStack: string[] = [];
  const fills: FillRing[] = [];
  const curves: CurvePiece[] = [];
  let fillColor = '#000000';
  const fillStack: string[] = [];
  let strokeGray = false;
  const strokeStack: boolean[] = [];
  const fillOps = new Set([ops.fill, ops.eoFill, ops.fillStroke, ops.eoFillStroke, ops.closeFillStroke, ops.closeEOFillStroke]);

  for (let i = 0; i < list.fnArray.length; i++) {
    const fn = list.fnArray[i];
    const args = list.argsArray[i] as unknown[] | null;

    if (fn === ops.save) {
      ctmStack.push(ctm);
      fillStack.push(fillColor);
      strokeStack.push(strokeGray);
    } else if (fn === ops.restore) {
      ctm = ctmStack.pop() ?? ctm;
      fillColor = fillStack.pop() ?? fillColor;
      strokeGray = strokeStack.pop() ?? strokeGray;
    } else if (fn === ops.setStrokeRGBColor) strokeGray = typeof args?.[0] === 'string' && isTone(args[0] as string);
    else if (fn === ops.setStrokeGray) strokeGray = isTone(grayHex(Number(args?.[0] ?? 0)));
    else if (fn === ops.setFillRGBColor) fillColor = typeof args?.[0] === 'string' ? (args[0] as string) : fillColor;
    else if (fn === ops.setFillGray) fillColor = grayHex(Number(args?.[0] ?? 0));
    else if (fn === ops.transform) ctm = multiply(ctm, args as unknown as Matrix);
    else if (fn === ops.beginMarkedContentProps) {
      layerStack.push(layer);
      const props = args?.[1] as { id?: string } | undefined;
      if (args?.[0] === 'OC' && props?.id) layer = layerNames[props.id] ?? props.id;
    } else if (fn === ops.beginMarkedContent) layerStack.push(layer);
    else if (fn === ops.endMarkedContent) layer = layerStack.pop() ?? '';
    else if (fn === ops.constructPath) {
      const paint = args?.[0];
      // endPath = a clipping path, never drawn.
      if (paint === ops.endPath) continue;
      const data = (args?.[1] as ArrayLike<number>[] | undefined)?.[0];
      if (!data) continue;
      let cx = 0, cy = 0, sx = 0, sy = 0;
      let sub: Segment[] = [];
      const tone = fillOps.has(paint as number) && isTone(fillColor);
      const pureFill = paint === ops.fill || paint === ops.eoFill;
      const toneRings: { x: number; y: number }[][] = [];
      const closeSub = (closed: boolean) => {
        if (tone && sub.length >= 3) {
          const ring = sub.map((g) => ({ x: g.x1, y: g.y1 }));
          const xs = ring.map((p) => p.x), ys = ring.map((p) => p.y);
          if (Math.max(...xs) - Math.min(...xs) > FILL_MIN_PT && Math.max(...ys) - Math.min(...ys) > FILL_MIN_PT) {
            toneRings.push(ring);
            for (const g of sub) {
              g.tone = true;
              if (pureFill) g.fillOnly = true;
            }
          }
        }
        if (closed && sub.length >= 3) {
          const xs = sub.flatMap((g) => [g.x1, g.x2]), ys = sub.flatMap((g) => [g.y1, g.y2]);
          const loop = { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
          for (const g of sub) g.loop = loop;
        }
        sub = [];
      };
      for (let k = 0; k < data.length; ) {
        const op = data[k];
        if (op === MOVE_TO) {
          closeSub(Math.abs(cx - sx) < 1e-6 && Math.abs(cy - sy) < 1e-6);
          [cx, cy] = apply(ctm, data[k + 1], data[k + 2]);
          sx = cx; sy = cy;
          k += 3;
        } else if (op === LINE_TO) {
          const [nx, ny] = apply(ctm, data[k + 1], data[k + 2]);
          if (nx !== cx || ny !== cy) {
            const seg: Segment = { x1: cx, y1: cy, x2: nx, y2: ny, layer };
            if (strokeGray) seg.gray = true;
            segments.push(seg);
            sub.push(seg);
          }
          cx = nx; cy = ny;
          k += 3;
        } else if (op === CURVE_TO) {
          const [nx, ny] = apply(ctm, data[k + 5], data[k + 6]);
          arcs.push({ x1: cx, y1: cy, x2: nx, y2: ny });
          // Grey curves of any length: a switch's line to its lamps is drawn as long Béziers.
          if (strokeGray || Math.hypot(nx - cx, ny - cy) < CURVE_PIECE_PT) {
            const [ax, ay] = apply(ctm, data[k + 1], data[k + 2]);
            const [bx, by] = apply(ctm, data[k + 3], data[k + 4]);
            // The Bézier at t = ½.
            curves.push({ ...(strokeGray ? { gray: true as const } : {}), x0: cx, y0: cy, xm: (cx + 3 * ax + 3 * bx + nx) / 8, ym: (cy + 3 * ay + 3 * by + ny) / 8, x1: nx, y1: ny });
          }
          cx = nx; cy = ny;
          k += 7;
        } else if (op === QUAD_TO) {
          const [nx, ny] = apply(ctm, data[k + 3], data[k + 4]);
          arcs.push({ x1: cx, y1: cy, x2: nx, y2: ny });
          cx = nx; cy = ny;
          k += 5;
        } else if (op === CLOSE_PATH) {
          if (sx !== cx || sy !== cy) {
            const seg = { x1: cx, y1: cy, x2: sx, y2: sy, layer };
            segments.push(seg);
            sub.push(seg);
          }
          cx = sx; cy = sy;
          closeSub(true);
          k += 1;
        } else {
          k += 1;
        }
      }
      closeSub(Math.abs(cx - sx) < 1e-6 && Math.abs(cy - sy) < 1e-6);
      fills.push(...withHoles(toneRings, fillColor));
    }
  }
  return { segments, arcs, fills, curves, width: page.width, height: page.height };
}

/** Rings of one filled path: a ring inside another is that one's hole (even-odd, one level). */
function withHoles(rings: { x: number; y: number }[][], color: string): FillRing[] {
  // A path of thousands of filled pieces (staves exported as shapes) has no frames
  // with holes worth an all-pairs test: each piece is its own area.
  if (rings.length > HOLE_TEST_MAX) return rings.map((points) => ({ points, color }));
  const out: FillRing[] = [];
  const holeOf = rings.map((r, i) => rings.findIndex((o, j) => j !== i && pointIn(r[0], o) && ringSpan(o) > ringSpan(r)));
  rings.forEach((r, i) => {
    if (holeOf[i] >= 0) return;
    const holes = rings.filter((_, j) => holeOf[j] === i);
    out.push(holes.length ? { points: r, holes, color } : { points: r, color });
  });
  return out;
}

const ringSpan = (r: { x: number; y: number }[]) =>
  Math.max(...r.map((p) => p.x)) - Math.min(...r.map((p) => p.x)) + Math.max(...r.map((p) => p.y)) - Math.min(...r.map((p) => p.y));

function pointIn(p: { x: number; y: number }, poly: { x: number; y: number }[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}

/** Above this many rings in one filled path, holes are not looked for. */
const HOLE_TEST_MAX = 200;

/** Curve pieces shorter than this (page points) are kept whole for symbol reading. */
const CURVE_PIECE_PT = 40;

/** A fill this small (page points, both ways) is a dot of a hatch, not an area. */
const FILL_MIN_PT = 8;

const grayHex = (g: number) => {
  const v = Math.round(Math.max(0, Math.min(1, g)) * 255).toString(16).padStart(2, '0');
  return `#${v}${v}${v}`;
};

/** Neither paper nor ink: white and black fills are backgrounds and wall poché. */
function isTone(hex: string): boolean {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return false;
  const lum = (0.299 * parseInt(m[1], 16) + 0.587 * parseInt(m[2], 16) + 0.114 * parseInt(m[3], 16)) / 255;
  return lum > 0.15 && lum < 0.95;
}
