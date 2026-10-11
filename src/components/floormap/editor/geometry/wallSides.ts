/**
 * A wall has two faces, and each can be finished on its own: the kitchen side
 * tiled to 2 050 mm with paint above, the hall side just painted. The finish
 * lives on the wall shape (`sides.front` / `sides.back`); "front" is the side
 * the wall's normal (-uy, ux) points to — the same convention the 3D wall
 * faces and the elevation view's side test use.
 *
 * The room on each side is read from the plan, never stored: when the rooms
 * are redrawn the labels follow.
 */

import type { FloorMapShape, WallSideFinish } from '../../types';
import { pointInPolygon } from '../../utils/roomItemLink';
import { mmToWorld } from '../core/units';
import { paintLabel } from '@/lib/paintColour';

export type WallSideKey = 'front' | 'back';

export const WALL_SIDE_KEYS: WallSideKey[] = ['front', 'back'];

/** Lower-band materials with their usual height, colour and wall-view pattern. */
export const WALL_BAND_MATERIALS: {
  value: NonNullable<WallSideFinish['lower']>['material'];
  labelKey: string;
  fallback: string;
  heightMM: number;
  color: string;
  pattern: 'tileGrid' | 'largeTile' | 'speckle' | null;
}[] = [
  { value: 'tile', labelKey: 'wallDetails.band.tile', fallback: 'Kakel', heightMM: 2050, color: '#f4f3ef', pattern: 'tileGrid' },
  { value: 'mosaic', labelKey: 'wallDetails.band.mosaic', fallback: 'Mosaik', heightMM: 2050, color: '#e4e9ec', pattern: 'tileGrid' },
  { value: 'stone', labelKey: 'wallDetails.band.stone', fallback: 'Natursten', heightMM: 2050, color: '#d9d4cc', pattern: 'largeTile' },
  { value: 'panel', labelKey: 'wallDetails.band.panel', fallback: 'Panel', heightMM: 1200, color: '#ece7dd', pattern: null },
  { value: 'concrete', labelKey: 'wallDetails.band.concrete', fallback: 'Betong', heightMM: 2050, color: '#d6d3cf', pattern: 'speckle' },
];

export function bandMaterial(material: string | undefined) {
  return WALL_BAND_MATERIALS.find((m) => m.value === material) ?? null;
}

type Line = { x1: number; y1: number; x2: number; y2: number };

function lineOf(wall: FloorMapShape): Line | null {
  const c = wall.coordinates as Line;
  return typeof c?.x1 === 'number' ? c : null;
}

/** Which face of the wall a plan point is on. */
export function wallSideOf(wall: FloorMapShape, p: { x: number; y: number }): WallSideKey {
  const c = lineOf(wall);
  if (!c) return 'front';
  const ux = c.x2 - c.x1;
  const uy = c.y2 - c.y1;
  return (p.x - c.x1) * -uy + (p.y - c.y1) * ux >= 0 ? 'front' : 'back';
}

/**
 * The room on each face: the smallest room polygon that contains a point just
 * off the face (a quarter, half and three quarters along, so a wall that only
 * partly borders a room still finds it).
 */
export function roomsBesideWall(
  wall: FloorMapShape,
  shapes: FloorMapShape[],
  planId: string | null
): Record<WallSideKey, FloorMapShape | null> {
  const c = lineOf(wall);
  if (!c) return { front: null, back: null };
  const L = Math.hypot(c.x2 - c.x1, c.y2 - c.y1);
  if (L === 0) return { front: null, back: null };
  const ux = (c.x2 - c.x1) / L;
  const uy = (c.y2 - c.y1) / L;
  const offset = mmToWorld((wall.thicknessMM ?? 100) / 2 + 100);
  const rooms = shapes
    .filter((s) => s.type === 'room' && (!planId || !s.planId || s.planId === planId))
    .map((room) => ({ room, points: (room.coordinates as { points?: { x: number; y: number }[] }).points ?? [] }))
    .filter((r) => r.points.length >= 3)
    .map((r) => ({ ...r, area: Math.abs(r.points.reduce((a, p, i, pts) => a + (pts[(i + 1) % pts.length].x + p.x) * (pts[(i + 1) % pts.length].y - p.y), 0) / 2) }));
  const find = (sign: number) => {
    const samples = [0.25, 0.5, 0.75].map((t) => ({
      x: c.x1 + ux * L * t + -uy * offset * sign,
      y: c.y1 + uy * L * t + ux * offset * sign,
    }));
    let best: { room: FloorMapShape; area: number } | null = null;
    for (const r of rooms) {
      if (best && r.area >= best.area) continue;
      if (samples.some((p) => pointInPolygon(p, r.points))) best = r;
    }
    return best?.room ?? null;
  };
  return { front: find(1), back: find(-1) };
}

/** The paint colour that shows on a face: the wall's own, else the room's. */
export function wallFaceColor(wall: FloorMapShape, side: WallSideKey, room: FloorMapShape | null): string | null {
  return wall.sides?.[side]?.color ?? room?.wallSurfaceColor ?? null;
}

/** The sides' paint codes as one line ("NCS S 0502-Y · Alcro / NCS S 1002-Y"), or null. */
export function sidesPaintLine(sides: FloorMapShape['sides']): string | null {
  const labels = [...new Set(WALL_SIDE_KEYS.map((k) => paintLabel(sides?.[k]?.paint)).filter(Boolean))];
  return labels.length ? labels.join(' / ') : null;
}
