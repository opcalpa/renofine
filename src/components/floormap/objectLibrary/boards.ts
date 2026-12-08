/**
 * The user's own object is a board (BACKLOG diy-object-is-a-board): what is
 * built on site — a shelf, a plinth, an electrical cabinet's sides, a bench —
 * is boards sawn and put together. So the panel speaks of material first,
 * then length × width × thickness, and how the board lies; the stored shape
 * stays the custom box it always was.
 *
 * Pure: no React, no store.
 */

import type { FloorMapShape } from '../types';
import type { SlabMaterial } from '../canvas/utils/slabMaterials';
import type { LineWeight, Prim } from './grammar/types';

/** The library entries that are boards: placed, drawn, or a shelf on the wall. */
export const BOARD_IDS: readonly string[] = ['custom_box', 'board_shelf'];
export const isBoardId = (id: string | undefined | null) => !!id && BOARD_IDS.includes(id);

/** Thicknesses the material is sold in, mm; the first is what a pick starts from. */
export const BOARD_THICKNESSES: Record<SlabMaterial, number[]> = {
  plywood: [18, 15, 12, 9, 6],
  mdf: [19, 16, 12, 22],
  chipboard: [18, 16, 22],
  board: [19, 16, 12, 22],
  laminate: [19, 16, 22],
  wood: [22, 20, 28, 40],
  stone: [20, 30],
  marble: [20, 30],
  steel: [2, 3],
};

/**
 * Lying (on the floor or a frame), on edge (a plinth, a back: its length along the floor), standing up on its end (a
 * bookcase's side: its length up, its width out into the room; Carl 8 dec: "horisontella och vertikala skivor som möter
 * varandra"), or on the wall at a height (a shelf). The same board in every one: only how it stands changes.
 */
export type BoardMount = 'lying' | 'edge' | 'upright' | 'wall';
export const BOARD_MOUNTS: BoardMount[] = ['lying', 'edge', 'upright', 'wall'];

/** Thinner than this a measure is a board's thickness, not a block's side. */
const BOARD_MAX_MM = 100;

/** How the board lies: as chosen, else told by which measure is thin. */
export function boardMountOf(shape: FloorMapShape, size: { width: number; depth: number; height: number; bottom: number }): BoardMount {
  const m = shape.metadata?.boardMount;
  if (m === 'lying' || m === 'edge' || m === 'upright' || m === 'wall') return m;
  if (size.height <= BOARD_MAX_MM) return size.bottom > 0 && shape.wallRelative ? 'wall' : 'lying';
  if (size.depth <= BOARD_MAX_MM) return 'edge';
  if (size.width <= BOARD_MAX_MM) return 'upright';
  return 'lying';
}

export interface BoardMeasures {
  lengthMM: number;
  widthMM: number;
  thicknessMM: number;
}

/** Length × width × thickness read off the object's width, depth and height for its mount. */
export function boardMeasures(mount: BoardMount, size: { width: number; depth: number; height: number }): BoardMeasures {
  if (mount === 'upright') return { lengthMM: size.height, widthMM: size.depth, thicknessMM: size.width };
  return mount === 'edge'
    ? { lengthMM: size.width, widthMM: size.height, thicknessMM: size.depth }
    : { lengthMM: size.width, widthMM: size.depth, thicknessMM: size.height };
}

/** The object size that gives these board measures in this mount. */
export function sizeForBoard(mount: BoardMount, b: Partial<BoardMeasures>): { width?: number; depth?: number; height?: number } {
  if (mount === 'upright') return { height: b.lengthMM, depth: b.widthMM, width: b.thicknessMM };
  return mount === 'edge'
    ? { width: b.lengthMM, height: b.widthMM, depth: b.thicknessMM }
    : { width: b.lengthMM, depth: b.widthMM, height: b.thicknessMM };
}

/**
 * A hole or cut-out through the board, its middle measured on the board's face:
 * from the left end, and from the edge nearest you (a board lying or a shelf:
 * its front edge; a board on edge: its top edge).
 */
export interface BoardHole {
  shape: 'rect' | 'circle';
  xMM: number;
  yMM: number;
  wMM: number;
  /** A circle's diameter is `wMM`; `hMM` is for a rectangle. */
  hMM?: number;
}

export function boardHolesOf(shape: FloorMapShape): BoardHole[] {
  const raw = shape.metadata?.boardHoles;
  return Array.isArray(raw) ? (raw as BoardHole[]).filter((h) => h && (h.shape === 'rect' || h.shape === 'circle') && h.wMM > 0) : [];
}

/** The carpenter's line for one board: count × length × width × thickness, material, then its holes. */
export function boardCutLine(
  b: BoardMeasures,
  material: string | null,
  holes: BoardHole[],
  words: { material: (m: string) => string; hole: (h: BoardHole) => string }
): string {
  const mm = (v: number) => Math.round(v).toLocaleString('sv-SE');
  const parts = [`1 × ${mm(b.lengthMM)} × ${mm(b.widthMM)} × ${mm(b.thicknessMM)} mm`];
  if (material) parts.push(words.material(material));
  return [parts.join(' '), ...holes.map(words.hole)].join(' · ');
}

type Pt = { x: number; y: number };

/**
 * The face the holes go through: a board lying (or a shelf) shows it to the
 * plan, a board on edge to the wall view. The other view sees the board's
 * thin edge, and a hole only as where it runs.
 */
export type BoardFace = 'plan' | 'front';
export const boardFaceOf = (mount: BoardMount): BoardFace => (mount === 'edge' ? 'front' : 'plan');

/** The face's box in the frame it is drawn in (y down): the plan's footprint, or the front seen from the room. */
export interface FaceBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A hole's middle in the face's frame: a lying board's nearest edge is its front, the bottom of the plan box. */
export function holeCentre(hole: BoardHole, face: BoardFace, box: FaceBox): Pt {
  return { x: box.x + hole.xMM, y: face === 'plan' ? box.y + box.h - hole.yMM : box.y + hole.yMM };
}

const holeSize = (h: BoardHole) => ({ w: h.wMM, h: h.shape === 'circle' ? h.wMM : (h.hMM ?? h.wMM) });

/** The holes wholly inside the face, a hair to spare: one past the edge is a notch, not a hole. */
export function holesInside(holes: BoardHole[], face: BoardFace, box: FaceBox): BoardHole[] {
  const m = 1;
  return holes.filter((h) => {
    const c = holeCentre(h, face, box);
    const s = holeSize(h);
    return c.x - s.w / 2 >= box.x + m && c.x + s.w / 2 <= box.x + box.w - m && c.y - s.h / 2 >= box.y + m && c.y + s.h / 2 <= box.y + box.h - m;
  });
}

/** The hole's outline in the face's frame (a circle as `segments` points), to cut through a solid. */
export function holeOutline(hole: BoardHole, face: BoardFace, box: FaceBox, segments = 32): Pt[] {
  const c = holeCentre(hole, face, box);
  const s = holeSize(hole);
  if (hole.shape === 'circle') {
    return Array.from({ length: segments }, (_, k) => ({
      x: c.x + (s.w / 2) * Math.cos((2 * Math.PI * k) / segments),
      y: c.y + (s.h / 2) * Math.sin((2 * Math.PI * k) / segments),
    }));
  }
  return [
    { x: c.x - s.w / 2, y: c.y - s.h / 2 },
    { x: c.x + s.w / 2, y: c.y - s.h / 2 },
    { x: c.x + s.w / 2, y: c.y + s.h / 2 },
    { x: c.x - s.w / 2, y: c.y + s.h / 2 },
  ];
}

const mmText = (v: number) => Math.round(v).toLocaleString('sv-SE');
/** What the wall view writes beside a hole: ø68, or 150 × 80. */
export const holeNote = (h: BoardHole) => (h.shape === 'circle' ? `ø${mmText(h.wMM)}` : `${mmText(h.wMM)} × ${mmText(h.hMM ?? h.wMM)}`);

/**
 * The holes as the grammar draws them in one view of the board's box (`w` × `h` mm, y down).
 * Through the face the view looks at: each hole's outline in a hairline (dashed when the
 * board lies above the plan's cut) and, in the wall view, its size written beside it. Seen on
 * the board's edge: two dashed lines where the hole runs. No fills: a hole is the board's absence.
 */
export function boardHolePrims(
  holes: BoardHole[],
  mount: BoardMount,
  view: 'plan' | 'elevation',
  box: { w: number; h: number },
  opts: { hidden?: boolean } = {}
): Prim[] {
  // Standing up, its face looks sideways: seen neither from above nor from the front, so the holes are drawn in its own view.
  if (!holes.length || mount === 'upright') return [];
  const face = boardFaceOf(mount);
  const faceBox = { x: 0, y: 0, w: box.w, h: box.h };
  const line: LineWeight = opts.hidden ? 'hidden' : 'hair';
  const out: Prim[] = [];
  if ((face === 'plan') === (view === 'plan')) {
    for (const hole of holesInside(holes, face, faceBox)) {
      const c = holeCentre(hole, face, faceBox);
      const s = holeSize(hole);
      out.push(
        hole.shape === 'circle'
          ? { t: 'circle', x: c.x, y: c.y, r: s.w / 2, line }
          : { t: 'rect', x: c.x - s.w / 2, y: c.y - s.h / 2, w: s.w, h: s.h, line }
      );
      // A centre cross, as a carpenter marks a hole to bore (blind review: a dashed circle alone was lost).
      const k = Math.min(s.w, s.h) * 0.3;
      out.push({ t: 'poly', pts: [c.x - k, c.y, c.x + k, c.y], line: 'hair' }, { t: 'poly', pts: [c.x, c.y - k, c.x, c.y + k], line: 'hair' });
      out.push({ t: 'note', x: c.x + s.w / 2, y: c.y, text: holeNote(hole) });
    }
    return out;
  }
  // Seen on its edge (a shelf in the wall view): where the hole runs, dashed through the board,
  // its centre line standing out past both faces so an 18 mm edge still shows it, and its size.
  const over = 40;
  for (const hole of holes) {
    const s = holeSize(hole);
    const x0 = hole.xMM - s.w / 2, x1 = hole.xMM + s.w / 2;
    if (x0 < 1 || x1 > box.w - 1) continue;
    out.push(
      { t: 'poly', pts: [x0, 0, x0, box.h], line: 'hidden' },
      { t: 'poly', pts: [x1, 0, x1, box.h], line: 'hidden' },
      { t: 'poly', pts: [hole.xMM, -over, hole.xMM, box.h + over], line: 'hair', mark: true },
      { t: 'note', x: x1, y: -over / 2, text: holeNote(hole), mark: true }
    );
  }
  return out;
}
