/**
 * The title block's revision rows from the plan's versions (BACKLOG
 * plan-versions-and-revision-clouds step 3): one row per saved version,
 * newest on top, each saying what changed since the one before it. When the
 * plan on screen differs from the newest version, the sheet that goes out is
 * the next revision, so its row comes first ("B · today · 1 vägg flyttad").
 * Without versions the sheet is "A · Första utgåvan", as before.
 *
 * Pure: versions and the plan in, rows out.
 */

import type { FloorMapShape } from '../../types';
import { describeChanges, nextRev, revisionRows, sortVersions, type PlanVersion } from '../versions/planVersions';
import { planDiff } from '../versions/planDiff';
import type { SheetRevRow } from './sheetLayout';
import type { SheetClouds } from './cloudView';

type Translate = (key: string, options: { count: number; defaultValue?: string }) => string;

export interface SheetRevisions {
  rows: SheetRevRow[];
  /** The newest version, when the plan has moved on from it: the sheet goes out as the next letter. */
  changedSince: PlanVersion | null;
}

/**
 * The clouds a sheet carries when the planner shows none: what this revision changed, the way an
 * architect marks rev B's changes on rev B. A plan moved on from its newest version: from that
 * version to now, marked with the next letter. Otherwise from the version before the newest to
 * the newest, marked with its letter. None with fewer than that.
 */
export function defaultSheetClouds(versions: readonly PlanVersion[], now: readonly FloorMapShape[]): SheetClouds | null {
  if (!versions.length) return null;
  const sorted = sortVersions(versions);
  const latest = sorted[sorted.length - 1];
  const sinceLatest = planDiff(latest.shapes, [...now]);
  if (sinceLatest.length) return { rev: nextRev(versions), fromRev: latest.rev, before: latest.shapes, after: [...now], changes: sinceLatest };
  if (sorted.length < 2) return null;
  const previous = sorted[sorted.length - 2];
  const changes = planDiff(previous.shapes, latest.shapes);
  return changes.length ? { rev: latest.rev, fromRev: previous.rev, before: previous.shapes, after: latest.shapes, changes } : null;
}

export function sheetRevisions(input: {
  versions: readonly PlanVersion[];
  /** The plan as it is now. */
  now: readonly FloorMapShape[];
  today: string;
  firstIssue: string;
  t: Translate;
}): SheetRevisions {
  const { versions, now, today, firstIssue, t } = input;
  if (!versions.length) return { rows: [{ rev: 'A', date: today, text: firstIssue }], changedSince: null };
  const saved = revisionRows([...versions], t).map((r) => ({ rev: r.rev, date: r.date, text: r.text || r.name || firstIssue }));
  const latest = sortVersions(versions)[versions.length - 1];
  const changes = planDiff(latest.shapes, [...now]);
  if (!changes.length) return { rows: saved, changedSince: null };
  return { rows: [{ rev: nextRev(versions), date: today, text: describeChanges(changes, t) }, ...saved], changedSince: latest };
}
