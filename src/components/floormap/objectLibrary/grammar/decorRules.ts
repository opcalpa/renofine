/**
 * What makes a room lived in (Carl 16 dec): books on the shelves, plants in pots, and the built-in bookcase against a
 * wall. Plan, wall view and 3D from the same numbers, like the rest of the furniture grammar (furnitureRules.ts).
 */
import { box, seg, sheet } from './prims';
import type { FurnitureSolid } from './furnitureRules';
import type { GrammarDims, PlantKind, Prim } from './types';

type Hex = `#${string}`;

/** Covers in muted pigments, the art's own family (furnitureRules ART), never a screen's saturation. */
const COVERS: Hex[] = ['#c4673f', '#d6a443', '#8fa58b', '#5f7d95', '#2c3a45', '#efe9df', '#a8846a', '#7a8e9c', '#b5a98f', '#4f5d4c'];
const LEAF: Hex = '#5f7b5c';
const LEAF_LIGHT: Hex = '#7d9a76';
const LEAF_DARK: Hex = '#46604a';
const POT: Hex = '#efe9df';
const TERRACOTTA: Hex = '#c08060';
const TRUNK: Hex = '#8a6a4a';

const block = (x: number, y: number, z: number, w: number, d: number, h: number, color?: Hex): FurnitureSolid => ({ x, y, z, w, d, h, ...(color ? { color } : {}) });

// ─── Books ───────────────────────────────────────────────────────────────

export interface Book {
  x: number;
  w: number;
  h: number;
  d: number;
  color: Hex;
}

/**
 * The books along a row of this width, the same every time for the same size (a seeded walk, not Math.random): spines
 * 22–48 mm, heights 72–100 % of the row, now and then a thin gap where a book was taken out.
 */
export function booksAlong(w: number, h: number, d: number, salt = 0): Book[] {
  let seed = (Math.round(w) * 73856093) ^ (Math.round(h) * 19349663) ^ (salt * 83492791) ^ 0x5bd1e995;
  const next = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const out: Book[] = [];
  let x = 0;
  let last = -1;
  while (x < w - 18) {
    const bw = Math.min(w - x, 22 + next() * 26);
    let c = Math.floor(next() * COVERS.length);
    if (c === last) c = (c + 3) % COVERS.length;
    last = c;
    out.push({ x, w: bw, h: h * (0.72 + next() * 0.28), d: d * (0.8 + next() * 0.2), color: COVERS[c] });
    x += bw + (next() < 0.08 ? 6 : 0);
  }
  return out;
}

export const booksPlan = (w: number, d: number): Prim[] => [sheet(w, d)];

export const booksElevation = (w: number, h: number): Prim[] =>
  booksAlong(w, h, 1).map((b) => ({ t: 'rect', x: b.x, y: h - b.h, w: b.w, h: b.h, line: 'hair', fill: b.color }));

export const booksSolids = (w: number, d: number, h: number): FurnitureSolid[] => booksAlong(w, h, d).map((b) => block(b.x, d - b.d, 0, b.w, b.d, b.h, b.color));

/** A row of books inside a bookcase: `left` mm from its left side, `wide` mm long, standing on `z` mm, at most `tall` high. */
export interface ShelfRow {
  left: number;
  wide: number;
  z: number;
  tall: number;
}

/** The bookcase's books from the front, over its boards; each row its own mix, so two shelves never look copied. */
export const shelfBooksElevation = (rows: ShelfRow[], h: number): Prim[] =>
  rows.flatMap((r, i) =>
    booksAlong(r.wide, r.tall, 1, i + 1).map((b) => ({ t: 'rect', x: r.left + b.x, y: h - r.z - b.h, w: b.w, h: b.h, line: 'hair', fill: b.color }) as Prim),
  );

/** The bookcase's books in 3D, `back` mm from its back, spines in line `depth` mm out; they keep their covers when the bookcase is painted. */
export const shelfBooksSolids = (rows: ShelfRow[], depth: number, back: number): FurnitureSolid[] =>
  rows.flatMap((r, i) => booksAlong(r.wide, r.tall, depth, i + 1).map((b) => ({ ...block(r.left + b.x, back + depth - b.d, r.z, b.w, b.d, b.h, b.color), ownColor: true })));

// ─── Plants ──────────────────────────────────────────────────────────────

/** How tall the pot is, mm, out of the plant's whole height. */
const potOf = (h: number, w: number) => Math.min(h * 0.32, Math.max(160, w * 0.45));

/** The leaf mass seen from above: a lobed outline, a palm's fronds, a snake plant's few blades. */
export function plantPlan(plant: PlantKind, w: number, d: number): Prim[] {
  const cx = w / 2;
  const cy = d / 2;
  const r = Math.min(w, d) / 2;
  const pot: Prim = { t: 'circle', x: cx, y: cy, r: r * 0.45, line: 'hair' };
  const rays = (n: number, inner: number, outer: number, turn = 0): Prim[] =>
    Array.from({ length: n }, (_, i) => {
      const a = turn + (i * 2 * Math.PI) / n;
      return seg(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner, cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
    });
  switch (plant) {
    case 'snake':
      return [pot, ...rays(6, r * 0.05, r * 0.42, 0.3)];
    case 'palm':
    case 'zz':
      return [pot, ...rays(plant === 'palm' ? 8 : 7, r * 0.2, r * 0.98, 0.2)];
    default: {
      // A lobed crown: a circle of bumps, as plans draw a plant.
      const n = plant === 'monstera' ? 7 : 11;
      const pts: number[] = [];
      for (let i = 0; i < n * 6; i++) {
        const a = (i / (n * 6)) * 2 * Math.PI;
        const bump = 0.86 + 0.14 * Math.abs(Math.sin((a * n) / 2));
        pts.push(cx + Math.cos(a) * r * bump, cy + Math.sin(a) * r * bump);
      }
      return [{ t: 'poly', pts, closed: true, line: 'outline', fill: 'paper' }, pot];
    }
  }
}

/** Seen from the side: the pot, and the plant's own silhouette over it. */
export function plantElevation(plant: PlantKind, w: number, h: number): Prim[] {
  const potH = potOf(h, w);
  const potW = Math.min(w * 0.55, 380);
  const top = h - potH;
  const px = (w - potW) / 2;
  const pot: Prim = { t: 'poly', pts: [px, top, px + potW, top, px + potW * 0.9, h, px + potW * 0.1, h], closed: true, line: 'outline', fill: plant === 'olive' ? TERRACOTTA : POT };
  const cx = w / 2;
  switch (plant) {
    case 'snake': {
      // Upright blades, pointed, a little apart.
      const blades = [-0.28, -0.12, 0.04, 0.2, 0.32].map((o, i) => {
        const bx = cx + o * potW;
        const tip = top - (h - potH) * (0.75 + (i % 2) * 0.25);
        const half = Math.max(22, potW * 0.09);
        return { t: 'poly', pts: [bx - half, top, bx - half * 0.6, tip + 60, bx, tip, bx + half * 0.6, tip + 60, bx + half, top], closed: true, line: 'hair', fill: i % 2 ? LEAF_LIGHT : LEAF } as Prim;
      });
      return [...blades, pot];
    }
    case 'palm':
    case 'zz': {
      // Stems from the pot, arching out, leaves along them.
      const n = plant === 'palm' ? 7 : 6;
      const out: Prim[] = [];
      for (let i = 0; i < n; i++) {
        const f = (i / (n - 1)) * 2 - 1;
        const ex = cx + f * w * 0.48;
        const ey = top - (h - potH) * (1 - Math.abs(f) * (plant === 'palm' ? 0.55 : 0.3));
        out.push({ t: 'poly', pts: [cx, top, (cx + ex) / 2 + f * 30, (top + ey) / 2 - 40, ex, ey], line: 'hair' });
        out.push({ t: 'ellipse', x: (cx + ex) / 2 + f * 40, y: (top + ey) / 2 - 20, rx: plant === 'palm' ? 70 : 40, ry: plant === 'palm' ? 18 : 22, line: 'hair', fill: i % 2 ? LEAF : LEAF_LIGHT });
      }
      return [...out, pot];
    }
    case 'olive':
    case 'ficus': {
      // A trunk out of the pot, a crown on it.
      const crownR = Math.min(w / 2, (h - potH) * 0.38);
      const crownY = crownR;
      const trunkW = plant === 'olive' ? 30 : 24;
      return [
        { t: 'rect', x: cx - trunkW / 2, y: crownY, w: trunkW, h: top - crownY, line: 'hair', fill: TRUNK },
        { t: 'ellipse', x: cx, y: crownY, rx: crownR, ry: crownR * 0.9, line: 'outline', fill: plant === 'olive' ? '#9aa88a' : LEAF },
        pot,
      ];
    }
    default: {
      // Monstera: big leaves on stems fanning out of the pot.
      const out: Prim[] = [];
      const leaves = [-0.38, -0.15, 0.1, 0.34];
      leaves.forEach((f, i) => {
        const lx = cx + f * w;
        const ly = top - (h - potH) * (0.45 + (i % 2) * 0.3);
        const lr = Math.min(w * 0.22, (h - potH) * 0.28);
        out.push(seg(cx, top, lx, ly + lr * 0.4));
        out.push({ t: 'ellipse', x: lx, y: ly, rx: lr, ry: lr * 0.8, line: 'outline', fill: i % 2 ? LEAF_DARK : LEAF });
      });
      return [...out, pot];
    }
  }
}

/** In 3D: the pot as a cylinder, the green as a few soft spheres or upright blades. */
export function plantSolids(plant: PlantKind, w: number, d: number, h: number): FurnitureSolid[] {
  const potH = potOf(h, w);
  const potW = Math.min(Math.min(w, d) * 0.55, 380);
  const pot: FurnitureSolid = { ...block((w - potW) / 2, (d - potW) / 2, 0, potW, potW, potH, plant === 'olive' ? TERRACOTTA : POT), round: true };
  const green = h - potH;
  const ball = (cx: number, cy: number, z: number, s: number, color: Hex): FurnitureSolid => ({ ...block(cx - s / 2, cy - s / 2, z, s, s, s, color), sphere: true });
  const mid = { x: w / 2, y: d / 2 };
  switch (plant) {
    case 'snake':
      return [pot, ...[-0.2, 0, 0.18].map((o, i) => block(mid.x + o * potW - 25, mid.y - 8 + i * 6, potH, 50, 16, green * (0.7 + (i % 2) * 0.3), i % 2 ? LEAF_DARK : LEAF))];
    case 'olive':
    case 'ficus': {
      const crown = Math.min(w, d, green * 0.75);
      const trunk = plant === 'olive' ? 40 : 30;
      return [
        pot,
        { ...block(mid.x - trunk / 2, mid.y - trunk / 2, potH, trunk, trunk, green - crown * 0.6, TRUNK), round: true },
        ball(mid.x, mid.y, h - crown, crown, plant === 'olive' ? '#9aa88a' : LEAF),
      ];
    }
    default: {
      // Monstera, palm, zz: a loose crown of three soft masses.
      const s = Math.min(w, d) * (plant === 'palm' ? 0.55 : 0.6);
      return [
        pot,
        ball(mid.x - w * 0.18, mid.y, potH + green * 0.25, s, LEAF),
        ball(mid.x + w * 0.16, mid.y - d * 0.1, potH + green * 0.4, s * 0.9, LEAF_LIGHT),
        ball(mid.x, mid.y + d * 0.12, h - s, s, LEAF_DARK),
      ];
    }
  }
}

// ─── Built-in bookcase ───────────────────────────────────────────────────

/** A board's thickness, mm. */
export const BOARD_MM = 18;
export const BUILTIN_BOX_DEFAULT = { w: 400, h: 350 };

export interface BuiltinLayout {
  /** The boxes' left edges and widths, mm from the left, between the sides. */
  cols: { x: number; w: number }[];
  /** The shelves' tops (open boxes), mm from the floor of the bookcase, each box's height. */
  rows: { z: number; h: number }[];
  /** The cupboards under: height, and whether they have doors. 0 = boxes to the floor. */
  baseMM: number;
  baseDoors: boolean;
  doors: number;
}

/** The boxes as many as fit the size, each as near the chosen box as the size allows: the count follows the size. */
export function builtinLayout(w: number, h: number, box = BUILTIN_BOX_DEFAULT, baseMM = 0, baseDoors = true): BuiltinLayout {
  const inner = w - 2 * BOARD_MM;
  const n = Math.max(1, Math.round(inner / (box.w + BOARD_MM)));
  const cw = (inner - (n - 1) * BOARD_MM) / n;
  const cols = Array.from({ length: n }, (_, i) => ({ x: BOARD_MM + i * (cw + BOARD_MM), w: cw }));
  const base = Math.max(0, Math.min(baseMM, h - 200));
  const upper = h - base - BOARD_MM;
  const m = Math.max(1, Math.round(upper / (box.h + BOARD_MM)));
  const rh = (upper - m * BOARD_MM) / m;
  const rows = Array.from({ length: m }, (_, i) => ({ z: base + BOARD_MM + i * (rh + BOARD_MM), h: rh }));
  const doors = Math.max(1, Math.round(w / 500));
  return { cols, rows, baseMM: base, baseDoors, doors };
}

export function builtinPlan(w: number, d: number, layout: BuiltinLayout): Prim[] {
  const out: Prim[] = [box(w, d)];
  for (const c of layout.cols.slice(1)) out.push(seg(c.x - BOARD_MM / 2, 0, c.x - BOARD_MM / 2, d));
  return out;
}

export function builtinElevation(w: number, h: number, layout: BuiltinLayout): Prim[] {
  const out: Prim[] = [box(w, h)];
  const y = (z: number) => h - z;
  if (layout.baseMM > 0 && layout.baseDoors) {
    out.push({ t: 'rect', x: 0, y: y(layout.baseMM), w, h: layout.baseMM, line: 'outline', fill: 'tone' });
    for (let i = 1; i < layout.doors; i++) out.push(seg((w * i) / layout.doors, y(layout.baseMM), (w * i) / layout.doors, h));
  } else if (layout.baseMM > 0) {
    // Open below: deeper boxes with one shelf, the same dividers.
    for (const c of layout.cols) out.push({ t: 'rect', x: c.x, y: y(layout.baseMM), w: c.w, h: layout.baseMM - BOARD_MM, line: 'hair', fill: 'paper' });
    out.push(seg(BOARD_MM, y(layout.baseMM / 2), w - BOARD_MM, y(layout.baseMM / 2)));
  }
  for (const r of layout.rows) {
    for (const c of layout.cols) out.push({ t: 'rect', x: c.x, y: y(r.z + r.h), w: c.w, h: r.h, line: 'hair', fill: 'paper' });
  }
  return out;
}

/** The boards: two sides, the top, a shelf under every row, the dividers; the base a closed body. Books go in the boxes. */
export function builtinSolids(w: number, d: number, h: number, layout: BuiltinLayout): FurnitureSolid[] {
  const T = BOARD_MM;
  const out: FurnitureSolid[] = [block(0, 0, 0, T, d, h), block(w - T, 0, 0, T, d, h), block(T, 0, h - T, w - 2 * T, d, T), block(T, 0, 0, w - 2 * T, T, h)];
  if (layout.baseMM > 0 && layout.baseDoors) out.push(block(T, 0, 0, w - 2 * T, d, layout.baseMM));
  else if (layout.baseMM > 0) out.push(block(T, 0, 0, w - 2 * T, d, T), block(T, 0, layout.baseMM / 2 - T / 2, w - 2 * T, d, T));
  const above = layout.baseDoors ? layout.rows[0]?.z ?? T : T;
  for (const r of layout.rows) out.push(block(T, 0, r.z - T, w - 2 * T, d, T));
  for (const c of layout.cols.slice(1)) out.push(block(c.x - T, 0, above, T, d, h - T - above));
  return out;
}
