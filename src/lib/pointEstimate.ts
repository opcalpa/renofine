/**
 * El och VVS per punkt (BACKLOG takeoff-from-the-drawing, step 4): an
 * electrician prices a kitchen by its outlets, switches and spots, a plumber
 * by its taps, drains and WCs, never by the floor's square metres. The planner
 * counts the objects per definition (`roomTakeoff`, written to the rooms row as
 * `dimensions.takeoff.objects`); this says which of them are a point of work
 * for which trade, and how they read in a sentence ("6 uttag, 2 brytare").
 *
 * Pure: counts in, points out. No React, no Supabase, no object library (the
 * estimate runs in the task dialog, far from the planner).
 */

export type PointTrade = 'electrical' | 'plumbing';

export type PointGroup = 'outlet' | 'switch' | 'spot' | 'lamp' | 'tap' | 'wc' | 'drain' | 'machine';

interface PointKind {
  trade: PointTrade;
  group: PointGroup;
  /** Points of work one object is (a double vanity has two taps). */
  points?: number;
}

/** The object definitions that are a point of work, by id. Everything else on the plan is not. */
const POINT_KINDS: Record<string, PointKind> = {
  single_outlet: { trade: 'electrical', group: 'outlet' },
  double_outlet: { trade: 'electrical', group: 'outlet' },
  usb_outlet: { trade: 'electrical', group: 'outlet' },
  data_outlet: { trade: 'electrical', group: 'outlet' },
  tv_outlet: { trade: 'electrical', group: 'outlet' },
  light_switch: { trade: 'electrical', group: 'switch' },
  dimmer_switch: { trade: 'electrical', group: 'switch' },
  spotlight: { trade: 'electrical', group: 'spot' },
  downlight: { trade: 'electrical', group: 'spot' },
  ceiling_lamp: { trade: 'electrical', group: 'lamp' },
  wall_lamp: { trade: 'electrical', group: 'lamp' },
  pendant_lamp: { trade: 'electrical', group: 'lamp' },
  mirror_light: { trade: 'electrical', group: 'lamp' },
  spot_track: { trade: 'electrical', group: 'lamp' },
  plumbing_mirror_lit: { trade: 'electrical', group: 'lamp' },
  plumbing_sink: { trade: 'plumbing', group: 'tap' },
  plumbing_basin_inset: { trade: 'plumbing', group: 'tap' },
  plumbing_vanity: { trade: 'plumbing', group: 'tap' },
  plumbing_vanity_double: { trade: 'plumbing', group: 'tap', points: 2 },
  plumbing_shower: { trade: 'plumbing', group: 'tap' },
  plumbing_shower_set: { trade: 'plumbing', group: 'tap' },
  plumbing_rain_shower: { trade: 'plumbing', group: 'tap' },
  plumbing_bathtub: { trade: 'plumbing', group: 'tap' },
  plumbing_bathtub_built_in: { trade: 'plumbing', group: 'tap' },
  kitchen_sink: { trade: 'plumbing', group: 'tap' },
  plumbing_toilet: { trade: 'plumbing', group: 'wc' },
  plumbing_toilet_wall_hung: { trade: 'plumbing', group: 'wc' },
  plumbing_floor_drain: { trade: 'plumbing', group: 'drain' },
  plumbing_washing_machine: { trade: 'plumbing', group: 'machine' },
  dishwasher: { trade: 'plumbing', group: 'machine' },
};

/** The order the groups are said in: what the trade prices first. */
const GROUP_ORDER: PointGroup[] = ['outlet', 'switch', 'spot', 'lamp', 'tap', 'wc', 'drain', 'machine'];

/** One object sort the drawing counted in a room (`dimensions.takeoff.objects`). */
export interface DrawnObjectCount {
  def: string;
  count: number;
}

export interface PointGroupCount {
  group: PointGroup;
  count: number;
}

export interface TradePoints {
  /** Points of work: what the hours are counted from. */
  points: number;
  /** Per group, in the order the trade says them; empty groups left out. */
  groups: PointGroupCount[];
}

export function pointKindOf(defId: string): PointKind | null {
  return POINT_KINDS[defId] ?? null;
}

/** The trade's points among these counts (one room, or several summed). */
export function tradePoints(counts: DrawnObjectCount[], trade: PointTrade): TradePoints {
  const byGroup = new Map<PointGroup, number>();
  let points = 0;
  for (const c of counts) {
    const kind = POINT_KINDS[c.def];
    if (!kind || kind.trade !== trade || !(c.count > 0)) continue;
    points += c.count * (kind.points ?? 1);
    byGroup.set(kind.group, (byGroup.get(kind.group) ?? 0) + c.count);
  }
  return {
    points,
    groups: GROUP_ORDER.filter((g) => byGroup.has(g)).map((g) => ({ group: g, count: byGroup.get(g)! })),
  };
}

/** Two point tallies as one (rooms summed). */
export function addTradePoints(a: TradePoints, b: TradePoints): TradePoints {
  const byGroup = new Map<PointGroup, number>();
  for (const g of [...a.groups, ...b.groups]) byGroup.set(g.group, (byGroup.get(g.group) ?? 0) + g.count);
  return {
    points: a.points + b.points,
    groups: GROUP_ORDER.filter((g) => byGroup.has(g)).map((g) => ({ group: g, count: byGroup.get(g)! })),
  };
}

/** The object counts a rooms row carries, or null when the planner never wrote them (a room not drawn). */
export function drawnObjectCounts(dimensions: unknown): DrawnObjectCount[] | null {
  if (!dimensions || typeof dimensions !== 'object') return null;
  const takeoff = (dimensions as { takeoff?: unknown }).takeoff;
  if (!takeoff || typeof takeoff !== 'object') return null;
  const objects = (takeoff as { objects?: unknown }).objects;
  if (!Array.isArray(objects)) return null;
  return objects
    .filter((o): o is DrawnObjectCount => !!o && typeof o === 'object' && typeof (o as DrawnObjectCount).def === 'string' && typeof (o as DrawnObjectCount).count === 'number')
    .map((o) => ({ def: o.def, count: o.count }));
}
