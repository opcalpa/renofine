/**
 * Ett mått som syns går att dra och skriva (dom 3 dec § 2.1). Each kind of thing describes its measures here, once:
 * what the measure is called, how it is written and where it is dragged in 3D. A unit test asks, for every measure,
 * that the writer exists and the grip is there, so a new kind cannot show a figure that only goes one way.
 *
 * A description, not a rebuild: the grips that work (furniture, openings, a wall's top) stay as they are and are
 * only named here. A measure counted from something else (a worktop's width from its cabinets) says so in
 * `countedFrom`, and its writer changes that something.
 */

import type { CommandName } from '../core/commands';

export type MeasureKind = 'wall' | 'opening' | 'object' | 'worktop';

/** The shared writers that are not commands: every view calls the same one. */
type SharedWriter = 'objectSizeUpdates' | 'slideOpeningTo';

/** The 3D grip components, by file name under 3d/scene. */
export type Grip3D = 'WallTopGrips3D' | 'OpeningGrips3D' | 'ObjectGrips3D' | 'WorktopGrips3D';

export interface Measure {
  key: string;
  labelKey: string;
  fallback: string;
  write: CommandName | SharedWriter;
  grip: Grip3D;
  countedFrom?: string;
}

const MEASURES: Record<MeasureKind, Measure[]> = {
  wall: [{ key: 'height', labelKey: 'objectDetails.height', fallback: 'Höjd', write: 'wall.setHeight', grip: 'WallTopGrips3D' }],
  opening: [
    { key: 'width', labelKey: 'objectDetails.width', fallback: 'Bredd', write: 'opening.setWidth', grip: 'OpeningGrips3D' },
    { key: 'height', labelKey: 'objectDetails.height', fallback: 'Höjd', write: 'opening.setHeight', grip: 'OpeningGrips3D' },
    { key: 'sill', labelKey: 'floormap.opening3d.sill', fallback: 'Underkant', write: 'opening.setHeight', grip: 'OpeningGrips3D' },
    { key: 'gap', labelKey: 'floormap.opening3d.gap', fallback: 'Avstånd till hörnet', write: 'slideOpeningTo', grip: 'OpeningGrips3D' },
  ],
  object: [
    { key: 'width', labelKey: 'objectDetails.width', fallback: 'Bredd', write: 'objectSizeUpdates', grip: 'ObjectGrips3D' },
    { key: 'depth', labelKey: 'objectDetails.depth', fallback: 'Djup', write: 'objectSizeUpdates', grip: 'ObjectGrips3D' },
    { key: 'height', labelKey: 'objectDetails.height', fallback: 'Höjd', write: 'objectSizeUpdates', grip: 'ObjectGrips3D' },
  ],
  worktop: [
    { key: 'width', labelKey: 'objectDetails.width', fallback: 'Bredd', write: 'worktop.setSpec', grip: 'WorktopGrips3D', countedFrom: 'the cabinets under it + the overhang left and right' },
    { key: 'depth', labelKey: 'objectDetails.depth', fallback: 'Djup', write: 'worktop.setSpec', grip: 'WorktopGrips3D', countedFrom: 'the cabinets\' depth + the overhang at the front' },
  ],
};

export function measuresOf(kind: MeasureKind): Measure[] {
  return MEASURES[kind];
}

export const MEASURE_KINDS = Object.keys(MEASURES) as MeasureKind[];
