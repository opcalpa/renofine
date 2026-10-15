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

/** Lying (on the floor or a frame), standing on edge (a side, a plinth), or on the wall at a height (a shelf). */
export type BoardMount = 'lying' | 'edge' | 'wall';
export const BOARD_MOUNTS: BoardMount[] = ['lying', 'edge', 'wall'];

/** Thinner than this a measure is a board's thickness, not a block's side. */
const BOARD_MAX_MM = 100;

/** How the board lies: as chosen, else told by which measure is thin. */
export function boardMountOf(shape: FloorMapShape, size: { width: number; depth: number; height: number; bottom: number }): BoardMount {
  const m = shape.metadata?.boardMount;
  if (m === 'lying' || m === 'edge' || m === 'wall') return m;
  if (size.height <= BOARD_MAX_MM) return size.bottom > 0 && shape.wallRelative ? 'wall' : 'lying';
  if (size.depth <= BOARD_MAX_MM) return 'edge';
  return 'lying';
}

export interface BoardMeasures {
  lengthMM: number;
  widthMM: number;
  thicknessMM: number;
}

/** Length × width × thickness read off the object's width, depth and height for its mount. */
export function boardMeasures(mount: BoardMount, size: { width: number; depth: number; height: number }): BoardMeasures {
  return mount === 'edge'
    ? { lengthMM: size.width, widthMM: size.height, thicknessMM: size.depth }
    : { lengthMM: size.width, widthMM: size.depth, thicknessMM: size.height };
}

/** The object size that gives these board measures in this mount. */
export function sizeForBoard(mount: BoardMount, b: Partial<BoardMeasures>): { width?: number; depth?: number; height?: number } {
  return mount === 'edge'
    ? { width: b.lengthMM, height: b.widthMM, depth: b.thicknessMM }
    : { width: b.lengthMM, depth: b.widthMM, height: b.thicknessMM };
}

/** A hole or cut-out in the board's face, mm from its left end and its top (or back) edge. */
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
