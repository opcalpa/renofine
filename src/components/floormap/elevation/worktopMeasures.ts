/**
 * Bänkskivans Bredd och Djup (dom 3 dec § 2.2): both are counted from the cabinets under it, so a typed or dragged
 * figure changes what decides it. Bredd = the run + the overhang left + right; Djup = the cabinets' depth + the
 * overhang at the front. A typed width goes to the free end (not against a wall or a tall cabinet), the right one
 * when both are free; under the run it cannot go, and the row says so.
 *
 * Everything in mm, in the scene's plan frame (x, y), as `SceneWorktop` gives it.
 */

import { WORKTOP_OVERHANG_FRONT_MM, type WorktopSpec } from './worktops';

export interface WorktopPiece {
  centerX: number;
  centerY: number;
  length: number;
  depth: number;
  bottom: number;
  rotationDeg: number;
  ids: string[];
  spec?: WorktopSpec;
}

/** A wall as a centre line with a thickness, mm. */
export interface WallLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thicknessMM: number;
}

/** A thing standing on the floor, mm: its footprint and how high it reaches. */
export interface Standing {
  id: string;
  centerX: number;
  centerY: number;
  width: number;
  depth: number;
  rotationDeg: number;
  top: number;
}

/** Along the run (left → right as you face the fronts) and out to the front. */
export function worktopAxes(rotationDeg: number) {
  const r = (rotationDeg * Math.PI) / 180;
  return { u: { x: Math.cos(r), y: Math.sin(r) }, n: { x: -Math.sin(r), y: Math.cos(r) } };
}

/** How far a probe looks past an end for a wall or a tall cabinet, mm. */
const PROBE_MM = 30;

/** Which ends of the piece are free: nothing stands against them (a wall, a tall cabinet, a fridge). */
export function worktopFreeEnds(piece: WorktopPiece, walls: WallLine[], standing: Standing[]): { left: boolean; right: boolean } {
  const { u } = worktopAxes(piece.rotationDeg);
  const top = piece.bottom;
  const probe = (sign: -1 | 1) => ({
    x: piece.centerX + u.x * sign * (piece.length / 2 + PROBE_MM),
    y: piece.centerY + u.y * sign * (piece.length / 2 + PROBE_MM),
  });
  const blocked = (p: { x: number; y: number }) =>
    walls.some((w) => distanceToSegment(p, w) <= w.thicknessMM / 2 + 5) ||
    standing.some((s) => !piece.ids.includes(s.id) && s.top > top + 1 && inside(p, s));
  return { left: !blocked(probe(-1)), right: !blocked(probe(1)) };
}

export type WidthResult =
  | { patch: Partial<WorktopSpec>; side: 'left' | 'right'; outMM: number }
  | { minMM: number }
  | { blocked: true };

/** The overhangs that give the piece the width `widthMM`: the difference goes to the free end, right first. */
export function worktopWidthTo(piece: WorktopPiece, widthMM: number, free: { left: boolean; right: boolean }): WidthResult {
  const left = piece.spec?.overhangLeftMM ?? 0;
  const right = piece.spec?.overhangRightMM ?? 0;
  const run = piece.length - left - right;
  if (widthMM < run - 0.5) return { minMM: Math.round(run) };
  const delta = Math.round(widthMM - piece.length);
  if (delta >= 0) {
    const side = free.right ? 'right' : free.left ? 'left' : null;
    if (!side) return delta === 0 ? { patch: {}, side: 'right', outMM: right } : { blocked: true };
    const outMM = (side === 'right' ? right : left) + delta;
    return { patch: side === 'right' ? { overhangRightMM: outMM } : { overhangLeftMM: outMM }, side, outMM };
  }
  // Narrower: off the free end first, then the other.
  const first: 'left' | 'right' = free.right || !free.left ? 'right' : 'left';
  let take = -delta;
  const out = { left, right };
  for (const side of [first, first === 'right' ? 'left' : 'right'] as const) {
    const off = Math.min(out[side], take);
    out[side] -= off;
    take -= off;
  }
  return { patch: { overhangLeftMM: out.left, overhangRightMM: out.right }, side: first, outMM: out[first] };
}

export type DepthResult = { patch: Partial<WorktopSpec>; frontMM: number } | { minMM: number };

/** The front overhang that gives the piece the depth `depthMM`. */
export function worktopDepthTo(piece: WorktopPiece, depthMM: number): DepthResult {
  const front = piece.spec?.overhangFrontMM ?? WORKTOP_OVERHANG_FRONT_MM;
  const rest = piece.depth - front;
  if (depthMM < rest - 0.5) return { minMM: Math.round(rest) };
  const frontMM = Math.round(depthMM - rest);
  return { patch: { overhangFrontMM: frontMM }, frontMM };
}

function distanceToSegment(p: { x: number; y: number }, w: WallLine): number {
  const dx = w.x2 - w.x1;
  const dy = w.y2 - w.y1;
  const L2 = dx * dx + dy * dy;
  const t = L2 ? Math.max(0, Math.min(1, ((p.x - w.x1) * dx + (p.y - w.y1) * dy) / L2)) : 0;
  return Math.hypot(p.x - (w.x1 + dx * t), p.y - (w.y1 + dy * t));
}

function inside(p: { x: number; y: number }, s: Standing): boolean {
  const { u, n } = worktopAxes(s.rotationDeg);
  const dx = p.x - s.centerX;
  const dy = p.y - s.centerY;
  return Math.abs(dx * u.x + dy * u.y) <= s.width / 2 + 1 && Math.abs(dx * n.x + dy * n.y) <= s.depth / 2 + 1;
}
