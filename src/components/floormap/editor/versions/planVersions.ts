/**
 * Plan versions: a named, dated snapshot of the plan's parts with a revision letter (A, B, C…),
 * the way a drawing goes out to the builder as "Layout rev A". Pure: letters, the stored form of
 * a snapshot, and the title block's revision row that the sheet export prints.
 */

import type { FloorMapShape } from '../../types';
import { rowToShape, shapeToRow, type ShapeRow } from '../../utils/shapeRow';
import { countChanges, planDiff, type PlanChange } from './planDiff';

export interface PlanVersion {
  id: string;
  planId: string;
  /** Revision letter: A for the first version of the plan, then B, C… */
  rev: string;
  /** What the user called it ("Till snickaren"); may be empty. */
  name: string;
  /** ISO time it was saved. */
  createdAt: string;
  shapes: FloorMapShape[];
}

/** A version's parts as stored: the same rows (millimetres) the plan itself is saved as. */
export type StoredShape = Omit<ShapeRow, 'plan_id'>;

export function toStoredShapes(shapes: readonly FloorMapShape[], planId: string): StoredShape[] {
  return shapes.map((s) => {
    const { id, shape_type, color, stroke_color, shape_data, room_id, schema_version } = shapeToRow(s, planId, '');
    return { id, shape_type, color, stroke_color, shape_data, room_id, schema_version };
  });
}

export function fromStoredShapes(rows: readonly StoredShape[], planId: string): FloorMapShape[] {
  return rows.map((r) => rowToShape({ ...r, plan_id: planId }));
}

/** A version's date as the list and the banner say it ("22 okt. 2026"). */
export const shortDate = (iso: string, lang: string) => {
  try {
    return new Date(iso).toLocaleDateString(lang, { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return iso.slice(0, 10);
  }
};

/** 1 → A, 26 → Z, 27 → AA. */
export function revLetterOf(n: number): string {
  let i = Math.max(1, Math.floor(n));
  let out = '';
  while (i > 0) {
    const r = (i - 1) % 26;
    out = String.fromCharCode(65 + r) + out;
    i = Math.floor((i - 1) / 26);
  }
  return out;
}

/** A → 1, Z → 26, AA → 27; anything else 0. */
export function revNumber(rev: string): number {
  if (!/^[A-Z]+$/.test(rev)) return 0;
  return [...rev].reduce((n, ch) => n * 26 + (ch.charCodeAt(0) - 64), 0);
}

/** The letter the next saved version gets: one after the highest so far. */
export function nextRev(versions: readonly Pick<PlanVersion, 'rev'>[]): string {
  return revLetterOf(versions.reduce((m, v) => Math.max(m, revNumber(v.rev)), 0) + 1);
}

/** Oldest first, by letter. */
export function sortVersions<T extends Pick<PlanVersion, 'rev'>>(versions: readonly T[]): T[] {
  return [...versions].sort((a, b) => revNumber(a.rev) - revNumber(b.rev));
}

type Translate = (key: string, options: { count: number; defaultValue?: string }) => string;

/** "1 ny dörr, 2 väggar flyttade": the changes in words (new first, then moved, changed, removed), as on Jossi's revision rows. */
export function describeChanges(changes: readonly PlanChange[], t: Translate): string {
  return countChanges(changes)
    .map(({ part, change, count }) => t(`planVersions.change.${part}.${change}`, { count }))
    .join(', ');
}

export interface RevisionRow {
  rev: string;
  /** YYYY-MM-DD, as a title block writes it. */
  date: string;
  /** What changed, in words; empty for the first version (nothing to compare with). */
  text: string;
  name: string;
}

/**
 * The title block's revision row for `version`: its letter, its date, and what changed since
 * the version before it (`changes` = planDiff(previous, version)). The sheet export prints one
 * row per version, newest on top.
 */
export function revisionRow(version: Pick<PlanVersion, 'rev' | 'createdAt' | 'name'>, changes: readonly PlanChange[] | null, t: Translate): RevisionRow {
  return {
    rev: version.rev,
    date: version.createdAt.slice(0, 10),
    text: changes ? describeChanges(changes, t) : '',
    name: version.name,
  };
}

/** Every version's revision row, newest on top: each says what changed since the one before it. */
export function revisionRows(versions: readonly PlanVersion[], t: Translate): RevisionRow[] {
  const sorted = sortVersions(versions);
  return sorted
    .map((v, i) => revisionRow(v, i === 0 ? null : planDiff(sorted[i - 1].shapes, v.shapes), t))
    .reverse();
}
