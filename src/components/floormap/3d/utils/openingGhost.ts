/**
 * The door, window or opening about to be set into a wall in 3D (dom 3 dec § 1.1): where it would land under the
 * pointer, before the click. The same width as the plan's tool gives it (never wider than the wall), its left gap in
 * steps of 50 mm as when it is slid along the wall, and the gaps to the wall's ends to show beside it.
 *
 * Pure: a wall and a place along it in, the opening's place and size out (mm, along the wall from its start).
 */
import type { FloorMapShape } from '../../types';
import { worldToMm, mmToWorld } from '../../editor/core/units';
import { OPENING_DEFAULT_WIDTH_MM, clampPosition, openingHeights, wallFrame } from '../../editor/geometry/openingGeometry';
import { openingGaps, slideOpeningTo, type OpeningFace } from '../../editor/geometry/openingResize';

export type OpeningKind = NonNullable<FloorMapShape['openingKind']>;

export interface OpeningGhost {
  /** Where the click would put the opening's centre, 0–1 along the wall: what `opening.add` takes. */
  t: number;
  startMM: number;
  widthMM: number;
  bottomMM: number;
  heightMM: number;
  /** Free wall to the start and to the end of the wall. */
  leftMM: number;
  rightMM: number;
}

export function openingGhost(wall: FloorMapShape, kind: OpeningKind, t: number, free = false, face?: OpeningFace): OpeningGhost | null {
  const frame = wallFrame(wall);
  if (!frame) return null;
  const widthMM = Math.round(Math.min(OPENING_DEFAULT_WIDTH_MM[kind] ?? 900, worldToMm(frame.length)));
  const probe: FloorMapShape = {
    id: 'ghost',
    type: 'opening',
    openingKind: kind,
    parentWallId: wall.id,
    positionOnWall: clampPosition(t, mmToWorld(widthMM), frame),
    coordinates: { x1: 0, y1: 0, x2: 0, y2: 0 },
    metadata: { widthMM },
  };
  const rough = openingGaps(probe, wall, face);
  if (!rough) return null;
  const stepped = slideOpeningTo(probe, wall, rough.startMM, free, face) ?? probe.positionOnWall!;
  const placed = { ...probe, positionOnWall: stepped };
  const gaps = openingGaps(placed, wall, face);
  const whole = openingGaps(placed, wall);
  if (!gaps || !whole) return null;
  const { heightMM, sillMM } = openingHeights(placed);
  return {
    t: stepped,
    startMM: whole.startMM,
    widthMM: gaps.widthMM,
    bottomMM: sillMM,
    heightMM,
    leftMM: Math.round(gaps.startMM),
    rightMM: Math.round(gaps.endMM),
  };
}
