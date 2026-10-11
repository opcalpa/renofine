/**
 * A catalog entry described by the grammar. The static symbols are generated
 * at the default size for older consumers; the planner and the wall view redraw
 * from `grammar` at the instance's real size.
 */

import type { UnifiedObjectDefinition } from '../types';
import { elevationPrims, planPrims } from './rules';
import { primsToSymbol } from './toSymbol';
import type { GrammarSpec } from './types';

type GrammarEntry = Omit<UnifiedObjectDefinition, 'floorPlanSymbol' | 'elevationSymbol' | 'grammar'> & {
  grammar: GrammarSpec;
};

export function grammarObject(entry: GrammarEntry): UnifiedObjectDefinition {
  const { width, depth, height } = entry.dimensions;
  const ctx = { bottomMM: entry.wallBehavior.defaultElevationMM };
  return {
    ...entry,
    floorPlanSymbol: primsToSymbol(planPrims(entry.grammar, { w: width, d: depth }, ctx), width, depth),
    elevationSymbol: primsToSymbol(elevationPrims(entry.grammar, { w: width, d: height }, ctx), width, height),
  };
}
