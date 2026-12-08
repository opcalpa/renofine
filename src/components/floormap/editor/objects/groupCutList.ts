/**
 * A site-built group (BACKLOG site-built-shelf-as-one-object, step 1): own
 * boards grouped into one object — the oak shelf, the kitchen bench, a
 * radiator cover. One outer measure, and the boards as a cut list the way a
 * carpenter writes it: length × width × thickness, identical boards counted.
 *
 * Pure: shapes in, numbers out. The outer measure follows the group's first
 * board's turn, so a shelf along a vertical wall still reads width × depth.
 */

import type { FloorMapShape } from '../../types';
import { objectFootprintWorld, objectPlacement } from './objectModel';
import { objectSize } from './objectSize';
import { worldToMm } from '../core/units';
import { isRod, rodFormOf, type RodForm } from './rodForm';

/**
 * Thicker than this is no board: a 750 mm block is a box to be built of
 * boards, and its height must not be printed as a thickness (Cowork F122).
 */
export const MAX_BOARD_MM = 100;

export interface GroupBoard {
  lengthMM: number;
  widthMM: number;
  /** For a block (`isBlock`), its third and smallest measure, not a thickness. */
  thicknessMM: number;
  material: string | null;
  /** Rounded corners as drawn, radius per corner (mm), only those > 0. */
  cornerRadiiMM: number[];
  isBlock: boolean;
  count: number;
  /** A stav (dom 8 dec § 5): length, then its section across × up, named by its form in the list. */
  rod?: { form: RodForm; acrossMM: number; upMM: number };
}

export interface GroupCutList {
  /** Outer measure (mm): along the group, across it, floor to top. */
  widthMM: number;
  depthMM: number;
  heightMM: number;
  /** Bottom of the lowest board above the floor (mm). */
  bottomMM: number;
  boards: GroupBoard[];
  boardCount: number;
}

export function groupCutList(members: FloorMapShape[]): GroupCutList | null {
  const sized = members.flatMap((s) => {
    const z = objectSize(s);
    const fp = objectFootprintWorld(s);
    return z && fp && z.height ? [{ s, z: { ...z, height: z.height }, fp }] : [];
  });
  if (sized.length === 0) return null;

  // Axes of the first board: the group's own frame in plan.
  const r = (objectPlacement(sized[0].s).rotation * Math.PI) / 180;
  const ax = { x: Math.cos(r), y: Math.sin(r) };
  const ay = { x: -Math.sin(r), y: Math.cos(r) };
  let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity, bottom = Infinity, top = -Infinity;
  for (const { s, z, fp } of sized) {
    const { center, rotation } = objectPlacement(s);
    const rr = (rotation * Math.PI) / 180;
    const ux = { x: Math.cos(rr), y: Math.sin(rr) };
    const uy = { x: -Math.sin(rr), y: Math.cos(rr) };
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const p = { x: center.x + (ux.x * fp.w * sx + uy.x * fp.d * sy) / 2, y: center.y + (ux.y * fp.w * sx + uy.y * fp.d * sy) / 2 };
      const a = p.x * ax.x + p.y * ax.y;
      const b = p.x * ay.x + p.y * ay.y;
      minA = Math.min(minA, a); maxA = Math.max(maxA, a);
      minB = Math.min(minB, b); maxB = Math.max(maxB, b);
    }
    bottom = Math.min(bottom, z.bottom ?? 0);
    top = Math.max(top, (z.bottom ?? 0) + z.height);
  }

  const byKey = new Map<string, GroupBoard>();
  for (const { s, z } of sized) {
    if (isRod(s)) {
      const form = rodFormOf(s.metadata);
      const lengthMM = Math.round(z.width), acrossMM = Math.round(z.depth ?? 0), upMM = Math.round(z.height);
      const material = typeof s.metadata?.material === 'string' ? (s.metadata.material as string) : null;
      const key = `rod|${form}|${lengthMM}|${acrossMM}|${upMM}|${material}`;
      const row = byKey.get(key) ?? { lengthMM, widthMM: acrossMM, thicknessMM: upMM, material, cornerRadiiMM: [], isBlock: false, count: 0, rod: { form, acrossMM, upMM } };
      row.count++;
      byKey.set(key, row);
      continue;
    }
    const [lengthMM, widthMM, thicknessMM] = [z.width, z.depth ?? 0, z.height].map(Math.round).sort((a, b) => b - a);
    const material = typeof s.metadata?.material === 'string' ? (s.metadata.material as string) : null;
    const raw = s.metadata?.cornerRadiiMM;
    const cornerRadiiMM = Array.isArray(raw) ? raw.map(Number).filter((r) => r > 0).map(Math.round).sort((a, b) => b - a) : [];
    const isBlock = thicknessMM > MAX_BOARD_MM;
    const key = `${lengthMM}|${widthMM}|${thicknessMM}|${material}|${cornerRadiiMM.join(',')}`;
    const row = byKey.get(key) ?? { lengthMM, widthMM, thicknessMM, material, cornerRadiiMM, isBlock, count: 0 };
    row.count++;
    byKey.set(key, row);
  }
  const boards = [...byKey.values()].sort((a, b) => b.lengthMM - a.lengthMM || b.widthMM - a.widthMM);

  return {
    widthMM: Math.round(worldToMm(maxA - minA)),
    depthMM: Math.round(worldToMm(maxB - minB)),
    heightMM: Math.round(top - bottom),
    bottomMM: Math.round(bottom),
    boards,
    boardCount: sized.length,
  };
}
