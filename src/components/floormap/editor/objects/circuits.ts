/**
 * Elcentralens grupper (BACKLOG electrical-panel-circuits-2026-12-07): which fuse feeds which socket, light
 * and appliance, so the plan answers "vilken säkring går till köket" and can be checked against the electrician's
 * drawing row by row.
 *
 * Same rule as the switch arcs (switchLinks.ts): one place to write. The panel keeps its groups in
 * `metadata.circuits`, each with the ids of the things it feeds; a socket knows its group only by looking it up.
 * A deleted socket drops out of every list, and a thing is in at most one group (assigning moves it).
 */

import type { FloorMapShape } from '../../types';
import { getObjectDef } from './objectModel';

export const PANEL_ID = 'electrical_panel';

/** The fuse sizes a Swedish group central holds (säkringsautomat / propp). */
export const CIRCUIT_AMPS = [6, 10, 13, 16, 20, 25] as const;

export interface Circuit {
  id: string;
  /** The number on the panel's label ("3"), as the electrician wrote it. */
  nr: string;
  amps: number;
  /** Jordfelsbrytare: 30 mA (personskydd) or none. */
  rcd: boolean;
  /** Three-phase (spis, laddbox). */
  threePhase?: boolean;
  /** What the electrician wrote on the label ("Kök, uttag"). */
  label: string;
  /** The shapes it feeds. */
  feeds: string[];
}

/** Appliances that take their own group, beside everything in the electrical category. */
const POWERED_IDS = new Set([
  'refrigerator', 'freezer', 'fridge_freezer', 'dishwasher', 'oven', 'microwave', 'cooktop', 'stove', 'range_hood',
  'plumbing_washing_machine', 'plumbing_towel_rail', 'plumbing_mirror_lit', 'hvac_water_heater', 'hvac_sauna_heater',
]);

export const isPanel = (s: FloorMapShape) => s.metadata?.unifiedObjectId === PANEL_ID;

/** A thing a group can feed: a socket, switch, light or an appliance; never the panel itself. */
export function isPowered(s: FloorMapShape): boolean {
  if (!s.metadata?.isUnifiedObject || isPanel(s)) return false;
  const def = getObjectDef(s);
  return !!def && (def.category === 'electrical' || POWERED_IDS.has(def.id));
}

function readCircuit(v: unknown): Circuit | null {
  if (!v || typeof v !== 'object') return null;
  const c = v as Record<string, unknown>;
  if (typeof c.id !== 'string') return null;
  return {
    id: c.id,
    nr: typeof c.nr === 'string' ? c.nr : String(c.nr ?? ''),
    amps: typeof c.amps === 'number' ? c.amps : 10,
    rcd: c.rcd !== false,
    threePhase: c.threePhase === true,
    label: typeof c.label === 'string' ? c.label : '',
    feeds: Array.isArray(c.feeds) ? c.feeds.filter((x): x is string => typeof x === 'string') : [],
  };
}

export function circuitsOf(panel: FloorMapShape): Circuit[] {
  const list = panel.metadata?.circuits;
  return Array.isArray(list) ? list.map(readCircuit).filter((c): c is Circuit => !!c) : [];
}

export interface CircuitRef {
  panel: FloorMapShape;
  circuit: Circuit;
}

/** Every group on the plan, panel by panel, in the panel's order. */
export function allCircuits(shapes: FloorMapShape[]): CircuitRef[] {
  return shapes.filter(isPanel).flatMap((panel) => circuitsOf(panel).map((circuit) => ({ panel, circuit })));
}

/** The group that feeds this thing, or null. */
export function circuitOf(shape: FloorMapShape, shapes: FloorMapShape[]): CircuitRef | null {
  return allCircuits(shapes).find((r) => r.circuit.feeds.includes(shape.id)) ?? null;
}

/** The things a group feeds that are still on the plan. */
export function fedBy(circuit: Circuit, shapes: FloorMapShape[]): FloorMapShape[] {
  const byId = new Map(shapes.map((s) => [s.id, s]));
  return circuit.feeds.map((id) => byId.get(id)).filter((s): s is FloorMapShape => !!s && isPowered(s));
}

/** Powered things no group feeds (only asked once a panel exists: without one, nothing is missing yet). */
export function unassigned(shapes: FloorMapShape[]): FloorMapShape[] {
  const refs = allCircuits(shapes);
  if (!shapes.some(isPanel)) return [];
  const fed = new Set(refs.flatMap((r) => r.circuit.feeds));
  return shapes.filter((s) => isPowered(s) && !fed.has(s.id));
}

/** "3 · Kök, uttag · 16 A": the group as its label reads. */
export function circuitLine(c: Circuit): string {
  const amps = `${c.amps} A${c.threePhase ? ' 3-fas' : ''}`;
  return [c.nr, c.label, amps].filter(Boolean).join(' · ');
}

const withCircuits = (panel: FloorMapShape, circuits: Circuit[]): FloorMapShape['metadata'] => ({ ...panel.metadata, circuits });

/** The panel's metadata with one group changed. */
export function updateCircuit(panel: FloorMapShape, id: string, patch: Partial<Omit<Circuit, 'id'>>): FloorMapShape['metadata'] {
  return withCircuits(panel, circuitsOf(panel).map((c) => (c.id === id ? { ...c, ...patch } : c)));
}

/** A new group numbered after the highest, 10 A with jordfel (the usual for a socket group). */
export function addCircuit(panel: FloorMapShape, id: string): FloorMapShape['metadata'] {
  const list = circuitsOf(panel);
  const top = list.reduce((m, c) => Math.max(m, parseInt(c.nr, 10) || 0), 0);
  return withCircuits(panel, [...list, { id, nr: String(top + 1), amps: 10, rcd: true, label: '', feeds: [] }]);
}

export function removeCircuit(panel: FloorMapShape, id: string): FloorMapShape['metadata'] {
  return withCircuits(panel, circuitsOf(panel).filter((c) => c.id !== id));
}

/**
 * The panel updates that put `thingId` on the group `target` (null: on none). A thing is fed by one group, so it
 * leaves any other group first, on this panel or another. A click on the group it is already on takes it off.
 */
export function assignToCircuit(
  shapes: FloorMapShape[],
  thingId: string,
  target: { panelId: string; circuitId: string } | null,
): Array<{ id: string; metadata: FloorMapShape['metadata'] }> {
  // A group that no longer exists (deleted while in hand) takes nothing: the thing keeps the group it has.
  if (target && !allCircuits(shapes).some((r) => r.panel.id === target.panelId && r.circuit.id === target.circuitId)) return [];
  const current = circuitOf({ id: thingId } as FloorMapShape, shapes);
  const toggleOff = !!target && current?.panel.id === target.panelId && current.circuit.id === target.circuitId;
  const out: Array<{ id: string; metadata: FloorMapShape['metadata'] }> = [];
  for (const panel of shapes.filter(isPanel)) {
    const list = circuitsOf(panel);
    let changed = false;
    const next = list.map((c) => {
      const has = c.feeds.includes(thingId);
      const wants = !toggleOff && !!target && panel.id === target.panelId && c.id === target.circuitId;
      if (has === wants) return c;
      changed = true;
      return { ...c, feeds: wants ? [...c.feeds, thingId] : c.feeds.filter((f) => f !== thingId) };
    });
    if (changed) out.push({ id: panel.id, metadata: withCircuits(panel, next) });
  }
  return out;
}
