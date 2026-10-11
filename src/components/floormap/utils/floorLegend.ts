/**
 * Golvlegenden: what happens to each floor, drawn the way an architect's
 * flooring plan draws it (Furusundsgatan 14 - Flooring.pdf is the model).
 *
 * - keep        existing floor, untouched        → its pattern, faded
 * - refinish    existing, sanded and refinished  → its pattern, full strength
 * - new         new floor (material says which)  → its pattern on its tint
 * - newMatching new floor matching the existing  → solid grey, like the PDF
 *
 * Underfloor heating is a separate yes/no per room, drawn as a dashed zone.
 * The legend lists only what the plan actually uses, one row per
 * (material, state) pair, plus a heating row when any room has it.
 */

import type { FloorMapShape, FloorState } from '../types';
import { floorMaterialLabel } from './roomFinish';
import type { FloorPatternId } from '../canvas/utils/surfacePatterns';

export interface FloorStateOption {
  value: FloorState;
  labelKey: string;
  fallback: string;
  hintKey: string;
  hintFallback: string;
}

export const FLOOR_STATES: FloorStateOption[] = [
  { value: 'keep', labelKey: 'floorDetails.state.keep', fallback: 'Befintligt, behålls', hintKey: 'floorDetails.state.keepHint', hintFallback: 'Rörs inte' },
  { value: 'refinish', labelKey: 'floorDetails.state.refinish', fallback: 'Befintligt, slipas och lackas', hintKey: 'floorDetails.state.refinishHint', hintFallback: 'Samma golv, nytt ytskikt' },
  { value: 'new', labelKey: 'floorDetails.state.new', fallback: 'Nytt golv', hintKey: 'floorDetails.state.newHint', hintFallback: 'Materialet ovan läggs nytt' },
  { value: 'newMatching', labelKey: 'floorDetails.state.newMatching', fallback: 'Nytt, matchar befintligt', hintKey: 'floorDetails.state.newMatchingHint', hintFallback: 'Kompletteras så det inte syns' },
];

export const floorStateOption = (state: FloorState | null | undefined) =>
  FLOOR_STATES.find((s) => s.value === state) ?? null;

/** Solid fill for "new, matching existing" — the PDF's dark grey. */
export const MATCHING_FILL = '#8d8d8d';
/** Dashed outline colour for an underfloor-heating zone. */
export const HEATING_STROKE = '#d9622b';

export interface FloorLook {
  /** Fill override; null = the room's own tint. */
  fill: string | null;
  /** Pattern to draw on top, or none. */
  pattern: FloorPatternId | null;
  patternOpacity: number;
}

/** How a room's floor is drawn, given its material pattern and state. */
export function floorLook(shape: Pick<FloorMapShape, 'surfacePattern' | 'floorState'>): FloorLook {
  const pattern = (shape.surfacePattern as FloorPatternId | null | undefined) ?? null;
  switch (shape.floorState) {
    case 'newMatching':
      return { fill: MATCHING_FILL, pattern: null, patternOpacity: 0 };
    case 'keep':
      return { fill: null, pattern, patternOpacity: 0.4 };
    default:
      return { fill: null, pattern, patternOpacity: 1 };
  }
}

export interface FloorLegendRow {
  key: string;
  material: string | null;
  state: FloorState | null;
  tint: string | null;
  look: FloorLook;
  /** i18n parts; the renderer joins "material, state". */
  materialLabel: { key: string; fallback: string } | null;
  stateLabel: { key: string; fallback: string } | null;
  rooms: string[];
}

/**
 * One row per (material, state) pair the plan's rooms use, in the order the
 * PDF lists them: kept/refinished first, then new. Rooms with neither a
 * material nor a state say nothing and are left out.
 */
export function floorLegendRows(rooms: FloorMapShape[]): FloorLegendRow[] {
  const rows = new Map<string, FloorLegendRow>();
  for (const room of rooms) {
    if (room.type !== 'room') continue;
    const material = room.surfaceLabel ?? null;
    const state = room.floorState ?? null;
    if (!material && !state) continue;
    // "New, matching" is one look whatever the material: one row.
    const key = state === 'newMatching' ? 'newMatching' : `${material ?? '-'}|${state ?? '-'}`;
    const existing = rows.get(key);
    if (existing) {
      if (room.name) existing.rooms.push(room.name);
      continue;
    }
    const opt = floorStateOption(state);
    rows.set(key, {
      key,
      material: state === 'newMatching' ? null : material,
      state,
      tint: room.surfaceTint ?? null,
      look: floorLook(room),
      materialLabel: state === 'newMatching' ? null : floorMaterialLabel(material),
      stateLabel: opt ? { key: opt.labelKey, fallback: opt.fallback } : null,
      rooms: room.name ? [room.name] : [],
    });
  }
  const order: (FloorState | null)[] = ['keep', 'refinish', null, 'new', 'newMatching'];
  return [...rows.values()].sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state));
}

export const planHasFloorHeating = (rooms: FloorMapShape[]) =>
  rooms.some((r) => r.type === 'room' && r.floorHeating);
