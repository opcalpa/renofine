/**
 * An open fireplace in 3D as its parts (dom 12 dec "Spisen sitter i väggen" § 3, S1): the breast in its surface,
 * the firebox as a dark room in it with the opening where the wall view draws it, a stack of logs on an iron, and
 * the shelf on top. Pure geometry in the fireplace's own frame (mm, origin at its back left, y = 0 on the wall, the
 * room toward +y, z up), so the plan, the wall view and 3D read the same outlines from buildingRules.
 */
import {
  buildingOutline,
  fireboxOutline,
  fireplaceOpening,
  fireplaceShelfOutline,
  FIREPLACE_SHELF_MM,
} from '../../objectLibrary/grammar/buildingRules';
import type { FireplaceCorner, FireplaceLook } from '../../objectLibrary/grammar/types';

export type Pt = { x: number; y: number };
export type P3 = [number, number, number];

export interface FireplaceLog {
  /** The log's middle, mm. */
  at: P3;
  length: number;
  radius: number;
  /** Turned about z, radians: 0 lies along x. */
  turn: number;
}

export interface FireplaceForm {
  /**
   * The breast's outline, and the breast round the opening: the outline with the firebox cut into its front face, or,
   * when the firebox goes on into the wall behind, the two jambs either side of it.
   */
  outline: Pt[];
  notched: Pt[][];
  firebox: Pt[];
  /** The breast's height under the shelf, and the opening's sill and top, mm over the floor. */
  bodyMM: number;
  openBottom: number;
  openTop: number;
  shelf: Pt[] | null;
  logs: FireplaceLog[];
  /** The iron the logs lie on: from, to. */
  iron: [P3, P3];
  /** The ink: the breast's edges off the walls and the opening's frame, as segment pairs. */
  ink: [P3, P3][];
}

/** An edge lies on a wall: the back (y = 0), and for a corner fireplace the side (x = 0) too. */
export const onWall = (corner: FireplaceCorner, a: Pt, b: Pt): boolean =>
  (Math.abs(a.y) < 1 && Math.abs(b.y) < 1) || (corner && Math.abs(a.x) < 1 && Math.abs(b.x) < 1);

/** Where p lies along a → b (0 at a, 1 at b), and how far off the line it is. */
function along(a: Pt, b: Pt, p: Pt): { t: number; off: number } {
  const ex = b.x - a.x, ey = b.y - a.y;
  const len2 = ex * ex + ey * ey || 1;
  const t = ((p.x - a.x) * ex + (p.y - a.y) * ey) / len2;
  const off = Math.abs((p.x - a.x) * ey - (p.y - a.y) * ex) / Math.sqrt(len2);
  return { t, off };
}

/** The outline with the firebox spliced into the edge its front lies on: in at one front point, round the back, out. */
export function notchOutline(outline: Pt[], firebox: Pt[]): Pt[] {
  const [fa, fb, bb, ba] = firebox;
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i], b = outline[(i + 1) % outline.length];
    const pa = along(a, b, fa), pb = along(a, b, fb);
    if (pa.off > 1 || pb.off > 1 || Math.min(pa.t, pb.t) < 0 || Math.max(pa.t, pb.t) > 1) continue;
    const cut = pa.t < pb.t ? [fa, ba, bb, fb] : [fb, bb, ba, fa];
    return [...outline.slice(0, i + 1), ...cut, ...outline.slice(i + 1)];
  }
  return outline;
}

/** The two jambs either side of a firebox that runs through the breast's back (y = 0) into the wall. */
function jambs(w: number, d: number, firebox: Pt[]): Pt[][] {
  const [fa, fb, bb, ba] = firebox;
  const atWall = (front: Pt, back: Pt) => front.x + ((back.x - front.x) * front.y) / (front.y - back.y || 1);
  const xa = atWall(fa, ba), xb = atWall(fb, bb);
  return [
    [{ x: 0, y: 0 }, { x: xa, y: 0 }, fa, { x: 0, y: d }],
    [{ x: xb, y: 0 }, { x: w, y: 0 }, { x: w, y: d }, fb],
  ].filter((p) => Math.abs(p[1].x - p[0].x) > 1 || Math.abs(p[2].x - p[3].x) > 1);
}

/** A square block round its opening: the block with the firebox's box taken out of its outer corner. */
function squareNotch(w: number, d: number, firebox: Pt[]): Pt[] {
  const [frontEnd, , sideEnd, inner] = firebox;
  return [{ x: 0, y: 0 }, { x: w, y: 0 }, sideEnd, inner, frontEnd, { x: 0, y: d }];
}

export function fireplaceForm(corner: FireplaceCorner, w: number, d: number, h: number, look: FireplaceLook, wallBehindMM?: number): FireplaceForm {
  const dims = { w, d };
  const square = corner === 'square';
  const outline = (corner ? buildingOutline({ kind: 'fireplace', corner: true, square }, dims) : null) ?? [
    { x: 0, y: 0 },
    { x: w, y: 0 },
    { x: w, y: d },
    { x: 0, y: d },
  ];
  const firebox = fireboxOutline(corner, dims, corner ? undefined : wallBehindMM);
  const shelfOn = look.shelf !== 'none' && h > FIREPLACE_SHELF_MM * 4;
  const bodyMM = shelfOn ? h - FIREPLACE_SHELF_MM : h;
  const open = fireplaceOpening(h);
  const openTop = Math.min(open.top, bodyMM - 40);
  const openBottom = Math.min(open.bottom, openTop - 40);

  // The logs: two side by side on the iron, one across them, along the opening and set back from it. A square block's
  // box opens round its corner: the logs lie across the box's middle, from the front end of the opening to the side end.
  const [fa, fb, bb, ba] = square ? [firebox[0], firebox[2], firebox[3], firebox[3]] : firebox;
  const front = { x: (fa.x + fb.x) / 2, y: (fa.y + fb.y) / 2 };
  const back = { x: (ba.x + bb.x) / 2, y: (ba.y + bb.y) / 2 };
  const setBack = square ? 0 : 0.55;
  const mid = { x: front.x + (back.x - front.x) * setBack, y: front.y + (back.y - front.y) * setBack };
  const turn = Math.atan2(fb.y - fa.y, fb.x - fa.x);
  const ux = Math.cos(turn), uy = Math.sin(turn);
  // Toward the back, across the opening.
  const inX = back.x - front.x, inY = back.y - front.y;
  const inLen = Math.hypot(inX, inY) || 1;
  const nx = inX / inLen, ny = inY / inLen;
  const openW = Math.hypot(fb.x - fa.x, fb.y - fa.y);
  const r = Math.max(25, Math.min(55, openW * 0.05));
  const len = Math.min(openW * 0.62, 520);
  const ironZ = openBottom + 30;
  const at = (dx: number, dn: number, z: number): P3 => [mid.x + ux * dx + nx * dn, mid.y + uy * dx + ny * dn, z];
  const logs: FireplaceLog[] = [
    { at: at(-len * 0.04, -r * 1.1, ironZ + r), length: len, radius: r, turn: turn + 0.22 },
    { at: at(len * 0.05, r * 1.1, ironZ + r), length: len * 0.94, radius: r * 1.08, turn: turn - 0.18 },
    { at: at(0, 0, ironZ + r * 2.75), length: len * 1.02, radius: r * 0.9, turn: turn + 0.07 },
  ];
  const iron: [P3, P3] = [at(-len * 0.55, 0, ironZ), at(len * 0.55, 0, ironZ)];

  // Ink: the breast's corners and its top and bottom off the walls, and the opening's frame. A line on a wall's face
  // stands 2 mm off it, so the wall does not cut it into dashes.
  const raw: [P3, P3][] = [];
  const n = outline.length;
  for (let i = 0; i < n; i++) {
    const a = outline[i], b = outline[(i + 1) % n];
    if (onWall(corner, a, b)) continue;
    raw.push([[a.x, a.y, 0], [b.x, b.y, 0]], [[a.x, a.y, bodyMM], [b.x, b.y, bodyMM]]);
  }
  for (let i = 0; i < n; i++) {
    const prev = outline[(i - 1 + n) % n], p = outline[i], next = outline[(i + 1) % n];
    if (onWall(corner, prev, p) && onWall(corner, p, next)) continue;
    // The square block's outer corner is open between the sill and the lintel: no edge there.
    if (square && Math.abs(p.x - w) < 1 && Math.abs(p.y - d) < 1) {
      raw.push([[p.x, p.y, 0], [p.x, p.y, openBottom]], [[p.x, p.y, openTop], [p.x, p.y, bodyMM]]);
      continue;
    }
    raw.push([[p.x, p.y, 0], [p.x, p.y, bodyMM]]);
  }
  // The opening's frame: across the front, or on a square block round its corner (front end → corner → side end).
  const path = square ? [firebox[0], firebox[1], firebox[2]] : [fa, fb];
  for (let i = 0; i + 1 < path.length; i++) {
    const a = path[i], b = path[i + 1];
    raw.push([[a.x, a.y, openBottom], [b.x, b.y, openBottom]], [[a.x, a.y, openTop], [b.x, b.y, openTop]]);
  }
  const ends = [path[0], path[path.length - 1]];
  for (const p of ends) raw.push([[p.x, p.y, openBottom], [p.x, p.y, openTop]]);

  const off = (p: P3): P3 => [corner && p[0] < 1 ? p[0] + 2 : p[0], p[1] < 1 ? p[1] + 2 : p[1], p[2]];
  const ink = raw.map(([a, b]) => [off(a), off(b)] as [P3, P3]);

  return {
    outline,
    notched: square ? [squareNotch(w, d, firebox)] : !corner && firebox[2].y < 0.5 ? jambs(w, d, firebox) : [notchOutline(outline, firebox)],
    firebox,
    bodyMM,
    openBottom,
    openTop,
    shelf: shelfOn ? fireplaceShelfOutline(corner, dims) : null,
    logs,
    iron,
    ink,
  };
}
