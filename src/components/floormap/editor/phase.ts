/**
 * Fasning, as on a Swedish ombyggnadsritning: what stays (befintligt), what is
 * torn out (rivs) and what is built (nytt), on one drawing. A wall, an opening
 * or a library object carries `metadata.phase`; a missing field is
 * `existing`, so every plan drawn before this reads exactly as it did.
 *
 * The drawing language is the architect's, not colours: rivs is a dashed
 * outline with no fill, nytt is the wall body drawn black (an object or an
 * opening a heavier line), befintligt is drawn light grey, as the trade draws
 * what stays. Only while the plan has fasning switched on (Visning); off,
 * everything is drawn as always.
 */

import type { FloorMapShape } from '../types';
import { isBoundary } from '../utils/wallKind';

export type Phase = 'existing' | 'demolish' | 'new';
export const PHASES: Phase[] = ['existing', 'demolish', 'new'];

const isLibraryObject = (s: FloorMapShape) => !!s.metadata?.isUnifiedObject && typeof s.metadata?.unifiedObjectId === 'string';

/** Whether the shape can be torn out or built new: a wall (not a room boundary), an opening, a library object. */
export function isPhaseable(shape: FloorMapShape): boolean {
  if (shape.type === 'wall') return !isBoundary(shape);
  return shape.type === 'opening' || isLibraryObject(shape);
}

/** The shape's own phase; anything unset or unknown is existing. */
export function phaseOf(shape: FloorMapShape | undefined | null): Phase {
  const p = shape?.metadata?.phase;
  return p === 'demolish' || p === 'new' ? p : 'existing';
}

/**
 * The phase the plan draws: existing for everything while fasning is off. A
 * door or a cabinet on a wall that is torn out goes with it, unless it says
 * otherwise itself.
 */
export function shownPhase(shape: FloorMapShape, phasing: boolean, host?: FloorMapShape | null): Phase {
  if (!phasing || !isPhaseable(shape)) return 'existing';
  const own = phaseOf(shape);
  if (own === 'existing' && host && phaseOf(host) === 'demolish') return 'demolish';
  return own;
}

/**
 * Which drawing the plan shows with fasning on, as the architect hands out two sheets of one
 * ombyggnad: `before` is the rivningsplan (what stands now, what is torn out dashed, nothing new),
 * `after` the finished layout (what stays and what is built, nothing torn out). `all` is both.
 */
export type PhaseStage = 'all' | 'before' | 'after';

/** Whether a shape is drawn at this stage; rooms and everything without a phase always are. */
export function inStage(shape: FloorMapShape, stage: PhaseStage, phasing: boolean, host?: FloorMapShape | null): boolean {
  if (!phasing || stage === 'all') return true;
  const phase = shownPhase(shape, phasing, host);
  return stage === 'before' ? phase !== 'new' : phase !== 'demolish';
}

/** The shapes a stage shows; the same array when it shows them all, so nothing downstream rebuilds. */
export function shapesInStage(shapes: FloorMapShape[], stage: PhaseStage, phasing: boolean): FloorMapShape[] {
  if (!phasing || stage === 'all') return shapes;
  const walls = new Map(shapes.filter((s) => s.type === 'wall').map((w) => [w.id, w]));
  return shapes.filter((s) => {
    const host = hostWallId(s);
    return inStage(s, stage, phasing, host ? walls.get(host) : null);
  });
}

/** The wall a shape stands in or hangs on, if any. */
export function hostWallId(shape: FloorMapShape): string | null {
  if (shape.type === 'opening') return shape.parentWallId ?? null;
  return shape.wallRelative?.wallId ?? null;
}

/** The update that gives a shape a phase; existing removes the field, so the shape is as it was. */
export function phaseUpdates(shape: FloorMapShape, phase: Phase): Partial<FloorMapShape> {
  const rest = { ...shape.metadata };
  delete rest.phase;
  return { metadata: phase === 'existing' ? rest : { ...rest, phase } };
}

/** One phase for a selection, or null when they differ. */
export function commonPhase(shapes: FloorMapShape[]): Phase | null {
  const phases = shapes.filter(isPhaseable).map(phaseOf);
  if (phases.length === 0) return null;
  return phases.every((p) => p === phases[0]) ? phases[0] : null;
}

/** What a newly drawn shape gets: new while the plan has fasning on, else nothing (existing). */
export function phaseForNew(phasing: boolean): { phase?: Phase } {
  return phasing ? { phase: 'new' } : {};
}

/** A copy or a paste made while fasning is on: it is something you add, so it is new. */
export function asNew(shape: FloorMapShape): FloorMapShape {
  return isPhaseable(shape) ? { ...shape, metadata: { ...shape.metadata, phase: 'new' } } : shape;
}

/**
 * The drawing language, in screen pixels. Dashes as the hidden lines
 * (OBJECT_STYLE) but longer, so rivs never reads as "above the cut plane".
 */
export const PHASE_STYLE = {
  /** Rivs: long dash, short gap. */
  demolishDashPx: [6, 3],
  demolishInk: '#1f2328',
  demolishLinePx: 1.1,
  /** Rivs: the grey hatch inside a wall that goes, this far apart. */
  demolishHatchPx: 5,
  /** Nytt: the wall body nearly black. */
  newWallFill: '#1f2328',
  /** Befintligt while fasning is shown: a grey body with a grey edge, so black reads as new at once. */
  existingWallFill: '#b8bdc5',
  existingWallEdge: '#6b7280',
  /** Befintligt doors, windows and their swings while fasning is shown. */
  existingInk: '#6b7280',
  /** Nytt on a glass wall or a partition: its hairlines this dark and heavy; a partition's body this grey. */
  newHairlinePx: 1.2,
  newPartitionFill: '#6b7280',
  /** Nytt: an object's or an opening's lines this much heavier. */
  newLineScale: 1.6,
  /** The rooms' floors (colour, pattern, zones) at this share of their strength while fasning is shown. */
  roomFillStrength: 0.3,
} as const;
