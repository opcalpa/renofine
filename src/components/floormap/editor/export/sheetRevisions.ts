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

type Translate = (key: string, options: { count: number; defaultValue?: string }) => string;

export interface SheetRevisions {
  rows: SheetRevRow[];
  /** The newest version, when the plan has moved on from it: the sheet goes out as the next letter. */
  changedSince: PlanVersion | null;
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
