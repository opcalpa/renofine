/**
 * Plan versions for the rest of the app. The sheet export's title block reads its revision rows
 * here: `loadVersions({ planId, projectId, inBrowser })`, then `revisionRows(versions, t)` gives one
 * row per version, newest on top ({ rev, date, text: "1 ny dörr, 2 väggar flyttade", name }).
 */

export { planDiff, countChanges, type PlanChange, type ChangeKind, type PartKind } from './planDiff';
export { describeChanges, revisionRow, revisionRows, nextRev, type PlanVersion, type RevisionRow } from './planVersions';
export { loadVersions, type Where as VersionsWhere } from './versionsRepo';
