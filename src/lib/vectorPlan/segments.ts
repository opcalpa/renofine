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
}

/** Start and end of a curve. A door swing ends on the jamb it closes against. */
export interface ArcEnds {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface PageLines {
  segments: Segment[];
  arcs: ArcEnds[];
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

  for (let i = 0; i < list.fnArray.length; i++) {
    const fn = list.fnArray[i];
    const args = list.argsArray[i] as unknown[] | null;

    if (fn === ops.save) ctmStack.push(ctm);
    else if (fn === ops.restore) ctm = ctmStack.pop() ?? ctm;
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
      const closeSub = (closed: boolean) => {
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
            const seg = { x1: cx, y1: cy, x2: nx, y2: ny, layer };
            segments.push(seg);
            sub.push(seg);
          }
          cx = nx; cy = ny;
          k += 3;
        } else if (op === CURVE_TO) {
          const [nx, ny] = apply(ctm, data[k + 5], data[k + 6]);
          arcs.push({ x1: cx, y1: cy, x2: nx, y2: ny });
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
    }
  }
  return { segments, arcs, width: page.width, height: page.height };
}
