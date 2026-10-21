/**
 * Täcksidor (planner-cad-basics-polish): a kitchen run's open end gets a cover
 * panel, the board a snickare puts on the side of the last cabinet so the
 * carcass never shows. Same family as the worktop and the plinth: read from
 * the units, never drawn by hand.
 *
 * - Every end of a kitchen unit that stands free (no wall, no other object
 *   beside it at its height) is SUGGESTED a panel, switched off per end in
 *   Objektdetaljer (`metadata.endPanels = { left: false }`; only "off" is
 *   stored, so a unit moved to a new free end gets its panel again).
 * - An end whose side still shows is a CHOICE, off until switched on
 *   (`{ right: true }`): a tall unit above the base units beside it, or one
 *   beside a free-standing fridge, which is where a run really ends.
 * - An end against a wall, or with a carcass beside it as tall as it, has
 *   nothing to cover.
 * - Left and right are as you face the unit's front, which is how the wall
 *   view and 3D draw it.
 *
 * Pure geometry in plan millimetres, so the wall view and 3D read the same
 * answer.
 */

export const END_PANEL_MM = 19;
/** How far past its end a unit looks for a wall or a neighbour, mm. */
const PROBE_MM = 40;

export type PanelSide = 'left' | 'right';

export interface PanelUnit {
  id: string;
  /** Plan centre, mm. */
  cx: number;
  cy: number;
  /** Along the front, and out from the wall, mm. */
  w: number;
  d: number;
  /** Plan rotation in degrees (canvas convention: clockwise, y down). */
  rot: number;
  bottom: number;
  h: number;
  /** A kitchen carcass (cabinet, integrated appliance): only these take a panel. */
  carcass: boolean;
  /** Ends switched off by the user. */
  off?: Partial<Record<PanelSide, boolean>>;
  /** Ends switched on by the user where the panel is a choice. */
  on?: Partial<Record<PanelSide, boolean>>;
}

export interface PanelWall {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thickness: number;
}

export interface EndPanel {
  id: string;
  side: PanelSide;
}

/** The unit's own axes: `u` along the front to its right as you face it, `n` out of the front. */
export function unitAxes(rotDeg: number) {
  const r = (rotDeg * Math.PI) / 180;
  return { u: { x: Math.cos(r), y: Math.sin(r) }, n: { x: -Math.sin(r), y: Math.cos(r) } };
}

function distToSegment(p: { x: number; y: number }, w: PanelWall): number {
  const dx = w.x2 - w.x1;
  const dy = w.y2 - w.y1;
  const L2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p.x - w.x1) * dx + (p.y - w.y1) * dy) / L2));
  return Math.hypot(p.x - (w.x1 + t * dx), p.y - (w.y1 + t * dy));
}

function inside(p: { x: number; y: number }, o: PanelUnit): boolean {
  const { u, n } = unitAxes(o.rot);
  const rx = p.x - o.cx;
  const ry = p.y - o.cy;
  return Math.abs(rx * u.x + ry * u.y) <= o.w / 2 && Math.abs(rx * n.x + ry * n.y) <= o.d / 2;
}

const overlapsInHeight = (a: PanelUnit, b: PanelUnit) => b.bottom < a.bottom + a.h - 1 && b.bottom + b.h > a.bottom + 1;

type EndKind = 'wall' | 'free' | 'shows' | 'covered';

/** What stands at one end of the unit: a wall, nothing, something its side still shows past, or a unit that covers it. */
function endKind(unit: PanelUnit, side: PanelSide, units: PanelUnit[], walls: PanelWall[]): EndKind {
  const { u } = unitAxes(unit.rot);
  const s = side === 'right' ? 1 : -1;
  const p = { x: unit.cx + u.x * s * (unit.w / 2 + PROBE_MM), y: unit.cy + u.y * s * (unit.w / 2 + PROBE_MM) };
  if (walls.some((w) => distToSegment(p, w) <= w.thickness / 2 + 5)) return 'wall';
  const beside = units.filter((o) => o.id !== unit.id && overlapsInHeight(unit, o) && inside(p, o));
  if (!beside.length) return 'free';
  const covers = (o: PanelUnit) => o.carcass && o.bottom <= unit.bottom + 1 && o.bottom + o.h >= unit.bottom + unit.h - 1;
  return beside.some(covers) ? 'covered' : 'shows';
}

const SIDES: PanelSide[] = ['left', 'right'];

/** The ends that stand free, before the user's choice: suggested a panel. */
export function freeEnds(unit: PanelUnit, units: PanelUnit[], walls: PanelWall[]): PanelSide[] {
  if (!unit.carcass) return [];
  return SIDES.filter((side) => endKind(unit, side, units, walls) === 'free');
}

/** The ends where a panel is a choice, off until chosen: the side shows past what stands beside it. */
export function choiceEnds(unit: PanelUnit, units: PanelUnit[], walls: PanelWall[]): PanelSide[] {
  if (!unit.carcass) return [];
  return SIDES.filter((side) => endKind(unit, side, units, walls) === 'shows');
}

/** The ends that carry a panel now: free ones not switched off, chosen ones switched on. */
export function panelSides(unit: PanelUnit, units: PanelUnit[], walls: PanelWall[]): PanelSide[] {
  if (!unit.carcass) return [];
  return SIDES.filter((side) => {
    const kind = endKind(unit, side, units, walls);
    return (kind === 'free' && !unit.off?.[side]) || (kind === 'shows' && !!unit.on?.[side]);
  });
}

/** The panels to draw. */
export function endPanels(units: PanelUnit[], walls: PanelWall[]): EndPanel[] {
  return units.flatMap((unit) => panelSides(unit, units, walls).map((side) => ({ id: unit.id, side })));
}
