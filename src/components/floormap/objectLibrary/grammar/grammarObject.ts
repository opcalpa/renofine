/**
 * A catalog entry described by the grammar. The static symbols are generated
 * at the default size for older consumers; the planner and the wall view redraw
 * from `grammar` at the instance's real size.
 *
 * Adding an object to the library (object-library-intake-flow): one entry
 * here — id, Swedish name, i18n key, category, real size, grammar and where it
 * sits — plus the name in en.json and sv.json. `npm run test:unit -- library`
 * checks every entry draws in plan and wall view; `npm run object:sheet` draws
 * them all on one contact sheet to look at before committing.
 */

import type { UnifiedObjectDefinition, WallBehavior } from '../types';
import { elevationPrims, planPrims } from './rules';
import { primsToSymbol } from './toSymbol';
import type { GrammarSpec } from './types';

/**
 * Where the object sits, in one word: on the floor against a wall, hung on a
 * wall at a height (mm to its bottom edge), or loose in the room.
 */
export type Mount = 'floor' | 'loose' | { wall: number };

function wallBehaviorOf(mount: Mount, canFlip: boolean): WallBehavior {
  if (mount === 'loose') {
    return { attachesToWall: false, penetratesWall: false, defaultElevationMM: 0, side: 'none', canFlip, canRotate: true };
  }
  const elevation = mount === 'floor' ? 0 : mount.wall;
  return { attachesToWall: true, penetratesWall: false, defaultElevationMM: elevation, side: 'interior', canFlip, canRotate: true };
}

/** Either the full `wallBehavior` (older entries) or the short `mount`; `mount` wins when both are given. */
type GrammarEntry = Omit<UnifiedObjectDefinition, 'floorPlanSymbol' | 'elevationSymbol' | 'grammar' | 'wallBehavior'> & {
  grammar: GrammarSpec;
  wallBehavior?: WallBehavior;
  mount?: Mount;
  canFlip?: boolean;
  /** WallBehavior.roundsCorner, with `mount`. */
  roundsCorner?: WallBehavior['roundsCorner'];
};

export function grammarObject(entry: GrammarEntry): UnifiedObjectDefinition {
  const { mount, canFlip, roundsCorner, ...rest } = entry;
  const base = mount ? wallBehaviorOf(mount, canFlip ?? false) : entry.wallBehavior ?? wallBehaviorOf('loose', false);
  const wallBehavior = roundsCorner ? { ...base, roundsCorner } : base;
  const { width, depth, height } = entry.dimensions;
  const ctx = { bottomMM: wallBehavior.defaultElevationMM, heightMM: height };
  return {
    ...rest,
    wallBehavior,
    floorPlanSymbol: primsToSymbol(planPrims(entry.grammar, { w: width, d: depth }, ctx), width, depth),
    elevationSymbol: primsToSymbol(elevationPrims(entry.grammar, { w: width, d: height }, ctx), width, height),
  };
}
