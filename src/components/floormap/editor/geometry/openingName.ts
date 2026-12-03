/**
 * An opening's name follows from where it sits (dom 3 dec): a window with a room on both sides is an Innerfönster.
 * No own object in the library; the plan's row, Öppningsdetaljer, 3D, the tree and Mängder all say the same word.
 */

import type { FloorMapShape } from '../../types';
import { roomsBesideWall } from './wallSides';

/** The kind as named: 'inner_window' for a window between two rooms. */
export type OpeningNameKind = NonNullable<FloorMapShape['openingKind']> | 'inner_window';

export function isInnerWindow(opening: FloorMapShape, shapes: FloorMapShape[]): boolean {
  if ((opening.openingKind ?? 'door') !== 'window') return false;
  const wall = shapes.find((s) => s.id === opening.parentWallId);
  if (!wall) return false;
  const beside = roomsBesideWall(wall, shapes, wall.planId ?? null);
  return !!beside.front && !!beside.back && beside.front.id !== beside.back.id;
}

export function openingNameKind(opening: FloorMapShape, shapes: FloorMapShape[]): OpeningNameKind {
  return isInnerWindow(opening, shapes) ? 'inner_window' : (opening.openingKind ?? 'door');
}

type T = (key: string, fallback: string) => string;

export const INNER_WINDOW_LABEL: [string, string] = ['floormap.opening.innerWindow', 'Innerfönster'];

export function innerWindowLabel(t: T): string {
  return t(...INNER_WINDOW_LABEL);
}
