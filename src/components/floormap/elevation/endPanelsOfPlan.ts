/**
 * The plan's objects and walls as endPanels.ts reads them (plan mm), so the
 * wall view, 3D and Objektdetaljer ask the same question of the same drawing.
 */
import type { FloorMapShape } from '../types';
import { getObjectDef, isUnifiedObjectShape, objectElevationMM, objectHeightMM, objectPlacement } from '../editor/objects/objectModel';
import { worldPerMm } from '../editor/core/units';
import { isColdSpec } from '../objectLibrary/grammar/applianceRules';
import { choiceEnds, endPanels, freeEnds, panelSides, type EndPanel, type PanelSide, type PanelUnit, type PanelWall } from './endPanels';

const DEFAULT_WALL_MM = 120;

/** A kitchen carcass: cabinets and the appliances that wear the kitchen's fronts. */
function isCarcass(shape: FloorMapShape): boolean {
  const def = getObjectDef(shape);
  const g = def?.grammar;
  if (def?.category !== 'kitchen' || !g) return false;
  if (g.kind === 'cabinet') return true;
  return g.kind === 'appliance' && (g.front === 'panel' || (isColdSpec(g) && shape.metadata?.integrated === true));
}

function offOf(shape: FloorMapShape): PanelUnit['off'] {
  const v = shape.metadata?.endPanels;
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  return { left: o.left === false, right: o.right === false };
}

function onOf(shape: FloorMapShape): PanelUnit['on'] {
  const v = shape.metadata?.endPanels;
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  return { left: o.left === true, right: o.right === true };
}

export function panelUnitsOf(shapes: FloorMapShape[]): PanelUnit[] {
  const k = worldPerMm();
  const out: PanelUnit[] = [];
  for (const s of shapes) {
    // An oven in its housing is inside the unit, not beside it.
    if (!isUnifiedObjectShape(s) || s.metadata?.host) continue;
    const def = getObjectDef(s);
    if (!def) continue;
    const { center, rotation } = objectPlacement(s);
    out.push({
      id: s.id,
      cx: center.x / k,
      cy: center.y / k,
      w: s.wallRelative?.width ?? def.dimensions.width,
      d: s.wallRelative?.depth ?? def.dimensions.depth,
      rot: rotation,
      bottom: objectElevationMM(s) ?? 0,
      h: objectHeightMM(s) ?? def.dimensions.height,
      carcass: isCarcass(s),
      off: offOf(s),
      on: onOf(s),
    });
  }
  return out;
}

export function panelWallsOf(shapes: FloorMapShape[]): PanelWall[] {
  const k = worldPerMm();
  return shapes
    .filter((s) => s.type === 'wall')
    .flatMap((s) => {
      const c = s.coordinates as { x1?: number; y1?: number; x2?: number; y2?: number };
      if (typeof c?.x1 !== 'number' || typeof c.y1 !== 'number' || typeof c.x2 !== 'number' || typeof c.y2 !== 'number') return [];
      return [{ x1: c.x1 / k, y1: c.y1 / k, x2: c.x2 / k, y2: c.y2 / k, thickness: s.thicknessMM ?? DEFAULT_WALL_MM }];
    });
}

/** Every panel the plan draws. */
export function planEndPanels(shapes: FloorMapShape[]): EndPanel[] {
  return endPanels(panelUnitsOf(shapes), panelWallsOf(shapes));
}

/**
 * One unit's ends as Objektdetaljer offers them: free ones (suggested), ones
 * where the panel is a choice, and which of all of them carry a panel now.
 */
export function unitEndPanels(shape: FloorMapShape, shapes: FloorMapShape[]): { free: PanelSide[]; choice: PanelSide[]; on: PanelSide[] } {
  const units = panelUnitsOf(shapes);
  const unit = units.find((u) => u.id === shape.id);
  if (!unit) return { free: [], choice: [], on: [] };
  const walls = panelWallsOf(shapes);
  return { free: freeEnds(unit, units, walls), choice: choiceEnds(unit, units, walls), on: panelSides(unit, units, walls) };
}
