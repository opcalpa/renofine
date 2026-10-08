/**
 * Which drawing does a point belong to?
 *
 * Everything one import places carries the same tag — `metadata.importId`
 * for "Läs väggar ur PDF", `metadata.traceId` for "Rita av lagret". That tag is
 * what lets "Ange ett mått" rescale the whole drawing from one known length
 * instead of one wall at a time.
 */

import type { FloorMapShape, LineCoordinates, PolygonCoordinates } from '../../types';
import { useFloorMapStore } from '../../store';
import { mmToWorld } from '../core/units';
import type { Point } from '../state/uiStore';

type GroupKey = 'traceId' | 'importId';

export interface ImportGroup {
  key: GroupKey;
  value: string;
}

export function groupOf(shape: FloorMapShape | null | undefined): ImportGroup | null {
  const m = shape?.metadata;
  if (typeof m?.traceId === 'string') return { key: 'traceId', value: m.traceId };
  if (typeof m?.importId === 'string') return { key: 'importId', value: m.importId };
  return null;
}

function onCurrentPlan(): FloorMapShape[] {
  const store = useFloorMapStore.getState();
  return store.shapes.filter((s) => s.planId === store.currentPlanId || !s.planId);
}

export function planHasImportGroup(): boolean {
  return onCurrentPlan().some((s) => groupOf(s) !== null);
}

function distanceToSegment(p: Point, c: LineCoordinates): number {
  const dx = c.x2 - c.x1;
  const dy = c.y2 - c.y1;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - c.x1) * dx + (p.y - c.y1) * dy) / len2));
  return Math.hypot(p.x - (c.x1 + t * dx), p.y - (c.y1 + t * dy));
}

function inside(p: Point, poly: Point[]): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

/**
 * The tagged drawing under a point: a wall within reach beats a room the
 * point merely sits in, because a measured length runs along walls.
 * `toleranceWorld` is how far off a wall a click may land and still count.
 */
export function groupAt(point: Point, toleranceWorld: number): ImportGroup | null {
  const tagged = onCurrentPlan().filter((s) => groupOf(s));
  let best: { group: ImportGroup; d: number } | null = null;
  for (const s of tagged) {
    if (s.type !== 'wall') continue;
    const reach = Math.max(toleranceWorld, mmToWorld((s.thicknessMM ?? 0) / 2));
    const d = distanceToSegment(point, s.coordinates as LineCoordinates);
    if (d <= reach && (!best || d < best.d)) best = { group: groupOf(s)!, d };
  }
  if (best) return best.group;
  for (const s of tagged) {
    if (s.type !== 'room') continue;
    const pts = (s.coordinates as PolygonCoordinates).points;
    if (pts?.length && inside(point, pts)) return groupOf(s);
  }
  return null;
}

/**
 * Every shape of a drawing, including the layer a trace was read from — the
 * picture must grow with what was drawn on it, or they stop lining up.
 */
export function collectGroup(group: ImportGroup): string[] {
  const shapes = onCurrentPlan();
  const members = shapes.filter((s) => s.metadata?.[group.key] === group.value);
  const ids = new Set(members.map((s) => s.id));
  for (const m of members) {
    const layerId = m.metadata?.traceLayerId;
    if (typeof layerId === 'string') ids.add(layerId);
  }
  return [...ids];
}
