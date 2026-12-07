/**
 * A cabinet front as rows (BACKLOG cabinet-front-as-rows): Carl's kitchen has
 * two equal drawers, three drawers, a slimmer top drawer, and an 80 cabinet
 * with two fronts on its height — no fixed list of fronts covers that, rows
 * do. The three chips stay as macros that write rows.
 *
 * Pure: rows and a front height in, row boxes out.
 */

import type { CabinetFront, FrontRow } from './types';

/** Between two fronts, mm. */
export const FRONT_GAP_MM = 3;
/** A drawer over doors starts this deep (the chip "Låda över dörrar"). */
const TOP_DRAWER_MM = 200;
/** A row is never thinner than this, mm: what is left goes to the others. */
export const MIN_ROW_MM = 80;

/** The shallow top drawer of a three-drawer unit (cutlery), mm. */
const CUTLERY_DRAWER_MM = 150;

/**
 * The rows a chip writes. Drawers: a shallow top drawer over two deep ones, the
 * Nordic norm (cutlery on top, pots below; Carl 2026-10-15), or two equal in a
 * unit lower than 600 front.
 */
export function macroRows(front: CabinetFront, frontH: number): FrontRow[] {
  if (front === 'drawers')
    return frontH >= 600 ? [{ kind: 'drawer', heightMM: CUTLERY_DRAWER_MM }, { kind: 'drawer' }, { kind: 'drawer' }] : [{ kind: 'drawer' }, { kind: 'drawer' }];
  if (front === 'drawerDoors') return [{ kind: 'drawer', heightMM: TOP_DRAWER_MM }, { kind: 'doors' }];
  return [{ kind: 'doors' }];
}

/** The chip these rows are, or null when they are the user's own. */
export function macroOf(rows: FrontRow[], frontH: number): CabinetFront | null {
  const same = (a: FrontRow[], b: FrontRow[]) =>
    a.length === b.length && a.every((r, i) => r.kind === b[i].kind && r.heightMM === b[i].heightMM && r.doors === b[i].doors);
  return (['doors', 'drawers', 'drawerDoors'] as CabinetFront[]).find((f) => same(rows, macroRows(f, frontH))) ?? null;
}

export function isFrontRows(v: unknown): v is { rows: FrontRow[] } {
  const rows = (v as { rows?: unknown } | null)?.rows;
  return Array.isArray(rows) && rows.length > 0 && rows.every((r) => r && (r.kind === 'drawer' || r.kind === 'doors' || r.kind === 'open'));
}

/**
 * Which pictures a front offers (dom 7 dec, canvas "Front"): a base unit, a wall
 * unit, a tall unit, or an appliance behind the kitchen's fronts (dishwasher).
 */
export type FrontSort = 'base' | 'wall' | 'tall' | 'panel';

export type FrontPreset =
  | 'drawers3' | 'drawers2' | 'drawerDoors' | 'doors' | 'open'
  | 'door1' | 'doors2'
  | 'full' | 'split' | 'drawersLow'
  | 'front1' | 'front2';

/** At most five per sort, in the order they are shown. */
export const FRONT_PRESETS: Record<FrontSort, FrontPreset[]> = {
  base: ['drawers3', 'drawers2', 'drawerDoors', 'doors', 'open'],
  wall: ['door1', 'doors2', 'open'],
  tall: ['full', 'split', 'drawersLow'],
  panel: ['front1', 'front2'],
};

/** The upper door of a split tall unit takes this share of the front (as tall units were always drawn). */
const SPLIT_SHARE = 0.4;
/** Each drawer under the door of a tall unit, mm. */
const LOW_DRAWER_MM = 400;

/** The rows a picture writes. */
export function presetRows(p: FrontPreset, frontH: number): FrontRow[] {
  switch (p) {
    case 'drawers3':
      return [{ kind: 'drawer', heightMM: CUTLERY_DRAWER_MM }, { kind: 'drawer' }, { kind: 'drawer' }];
    case 'drawers2':
    case 'front2':
      return [{ kind: 'drawer' }, { kind: 'drawer' }];
    case 'drawerDoors':
      return [{ kind: 'drawer', heightMM: TOP_DRAWER_MM }, { kind: 'doors' }];
    case 'doors':
    case 'full':
      return [{ kind: 'doors' }];
    case 'open':
      return [{ kind: 'open' }];
    case 'door1':
    case 'front1':
      return [{ kind: 'doors', doors: 1 }];
    case 'doors2':
      return [{ kind: 'doors', doors: 2 }];
    case 'split':
      return [{ kind: 'doors', heightMM: Math.round(frontH * SPLIT_SHARE - FRONT_GAP_MM / 2) }, { kind: 'doors' }];
    case 'drawersLow':
      return [{ kind: 'doors' }, { kind: 'drawer', heightMM: LOW_DRAWER_MM }, { kind: 'drawer', heightMM: LOW_DRAWER_MM }];
  }
}

/**
 * The picture these rows are, or null when they are the user's own. `cols` is
 * the doors a row without its own count gets (one per 600 of width), so an 80
 * wall unit's default row is "Två luckor".
 */
export function presetOf(sort: FrontSort, rows: FrontRow[], frontH: number, cols: number): FrontPreset | null {
  const key = (rs: FrontRow[]) =>
    resolveRows(rs, frontH)
      .map((r) => `${r.kind}:${Math.round(r.h)}:${r.kind === 'doors' ? (r.doors ?? cols) : ''}`)
      .join('|');
  const own = key(rows);
  return FRONT_PRESETS[sort].find((p) => key(presetRows(p, frontH)) === own) ?? null;
}

export interface ResolvedRow extends FrontRow {
  /** From the front's top, mm. */
  y: number;
  h: number;
}

/**
 * Each row's place: set heights are kept (locked), the rest share what is left
 * equally; the gaps between fronts come off the rows. Set heights that do not
 * fit are shrunk together so every row keeps MIN_ROW_MM.
 */
export function resolveRows(rows: FrontRow[], frontH: number): ResolvedRow[] {
  const n = rows.length;
  const usable = frontH - FRONT_GAP_MM * (n - 1);
  const free = rows.filter((r) => !r.heightMM).length;
  let set = rows.reduce((s, r) => s + (r.heightMM ?? 0), 0);
  const room = usable - free * MIN_ROW_MM;
  const shrink = set > room && set > 0 ? Math.max(0, room) / set : 1;
  set *= shrink;
  const share = free ? Math.max(MIN_ROW_MM, (usable - set) / free) : 0;
  let y = 0;
  return rows.map((r, i) => {
    const h = i === n - 1 ? Math.max(0, frontH - y) : r.heightMM ? r.heightMM * shrink : share;
    const out = { ...r, y, h };
    y += h + FRONT_GAP_MM;
    return out;
  });
}

/** Drawers in a front: what Mängder counts (a drawer is bought, runners and all). */
export const drawerCount = (rows: FrontRow[]) => rows.filter((r) => r.kind === 'drawer').length;
