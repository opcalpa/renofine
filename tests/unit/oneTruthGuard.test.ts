/**
 * En sanning per sak, steg 0 (docs/beslut-fable-2026-12-09-en-sanning-per-sak.md): the places where a view
 * decides for itself what the shared layers should decide. Each count is a ceiling: it may only go down.
 *
 * Red with "above its ceiling": a view got a new copy. Call the shared core instead (settleMove, openDetailsFor,
 * faceRooms, pointInPolygon...), or, if the shared core cannot do it yet, teach the core.
 * Red with "below its ceiling": you removed a copy. Lower the number here in the same commit, so it stays down.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

const ROOT = 'src/components/floormap';
/** Where the views live: they draw and point, they do not snap, collide or derive. */
const VIEW_PATHS = ['3d', 'elevation', 'RoomElevationView.tsx', 'editor/tools', 'editor/EditorCanvas.tsx', 'editor/render'];

function filesUnder(rel: string): string[] {
  const full = path.join(ROOT, rel);
  if (statSync(full).isFile()) return [rel];
  return readdirSync(full).flatMap((f) => filesUnder(path.join(rel, f))).filter((f) => /\.tsx?$/.test(f));
}

/** Code lines only: imports and the helper's own definition do not count as a call. */
function codeLines(src: string): string[] {
  return src.split('\n').filter((l) => !/^\s*(import|export \{|\/\/|\*|\/\*\*)/.test(l));
}

/** Snap and collision helpers that the placement rule should call, not a view (CLAUDE.md "Vyn säger var handen är"). */
const PLACEMENT_HELPERS = [
  'snapWallEdge', 'snapAlongWall', 'wallGapAround', 'keepClear', 'trySnapObjectToWall', 'boardFitUpdates',
  'snapFreeEdge', 'neighbourStop', 'moveAlongWall', 'snapElevationDrag', 'clampPosition', 'spanToNeighbour',
];

/** Lines in each file that match `pattern`, leaving out the lines that match `definition` (the helper's own body). */
function count(files: string[], pattern: RegExp, definition?: RegExp): Record<string, number> {
  const out: Record<string, number> = {};
  for (const f of files) {
    const lines = codeLines(readFileSync(path.join(ROOT, f), 'utf8'));
    const n = lines.filter((l) => pattern.test(l) && !definition?.test(l)).length;
    if (n) out[f] = n;
  }
  return out;
}

function assertCeilings(name: string, now: Record<string, number>, ceilings: Record<string, number>) {
  const problems: string[] = [];
  for (const [f, n] of Object.entries(now)) {
    const max = ceilings[f] ?? 0;
    if (n > max) problems.push(`${f}: ${n}, above its ceiling ${max}`);
    if (n < max) problems.push(`${f}: ${n}, below its ceiling ${max}: lower it here`);
  }
  for (const [f, max] of Object.entries(ceilings)) if (!(f in now)) problems.push(`${f}: 0, below its ceiling ${max}: remove the line here`);
  assert.deepEqual(problems, [], `${name}\n${problems.join('\n')}\nNow: ${JSON.stringify(now, null, 2)}`);
}

const viewFiles = VIEW_PATHS.flatMap(filesUnder);
const allFiles = filesUnder('.').map((f) => f.replace(/^\.\//, ''));

test('views call snap and collision helpers no more than today (they should go through settleMove)', () => {
  const names = PLACEMENT_HELPERS.join('|');
  const pattern = new RegExp(`\\b(${names})\\(`);
  const definition = new RegExp(`\\b(function|const|let)\\s+(${names})\\b`);
  assertCeilings('placement helpers in views', count(viewFiles, pattern, definition), PLACEMENT_CEILINGS);
});

test('a detail panel is opened from no more places than today (should be one openDetailsFor)', () => {
  const pattern = /\bset(Wall|Object|Opening|Worktop)Details(Id|Ids)\((?!\s*null)|\bsetMultiDetailsOpen\(\s*true/;
  // The store's own setters and the one rule (details/openDetails.ts) are the allowed places.
  const files = allFiles.filter((f) => !f.endsWith('uiStore.ts') && !f.endsWith('details/openDetails.ts'));
  assertCeilings('detail panel openers', count(files, pattern), DETAILS_CEILINGS);
});

test('no new private copy of a shared geometry helper', () => {
  const pattern = /\b(function|const)\s+(pointInPolygon|roomAt|EDGE_SNAP_MM|DEFAULT_OPENING_WIDTH_MM)\b/;
  const files = allFiles.filter((f) => !f.endsWith('geometry/pointInPolygon.ts') && !f.endsWith('geometry/openingGeometry.ts') && !f.endsWith('objects/objectSnap.ts'));
  assertCeilings('private copies', count(files, pattern), COPY_CEILINGS);
});

// Ceilings, 9 dec 2026. Only ever lower them.
const PLACEMENT_CEILINGS: Record<string, number> = {
  '3d/hooks/useObjectDrag.ts': 3,
  '3d/hooks/useObjectResize.ts': 4,
  '3d/hooks/useScene3DKeys.ts': 1,
  '3d/scene/PlaceObject3D.tsx': 3,
  '3d/utils/objectGrips.ts': 1,
  '3d/utils/openingGhost.ts': 1,
  'RoomElevationView.tsx': 3,
  'editor/tools/ObjectPlaceTool.ts': 1,
  'editor/tools/SelectTool.ts': 5,
  'elevation/ElevationResizeHandles.tsx': 2,
};
const DETAILS_CEILINGS: Record<string, number> = {
  '3d/SceneContent.tsx': 1,
  '3d/WallMenu3D.tsx': 1,
  '3d/scene/WallFaceRow3D.tsx': 1,
  'RoomElevationView.tsx': 4,
  'details/HostRow.tsx': 1,
  'details/ObjectDetailsPanel.tsx': 1,
  'details/OpeningDetailsPanel.tsx': 1,
  'details/WallDetailsPanel.tsx': 1,
  'details/WorktopRow.tsx': 1,
  'editor/FeatureSearchResults.tsx': 4,
  'editor/instructions/InstructionCallouts.tsx': 3,
  'editor/layersTree/treeActions.ts': 3,
  'editor/viewerGestures.ts': 3,
  'elevation/ElevationObjectRow.tsx': 1,
  'elevation/ElevationWorktops.tsx': 1,
};
const COPY_CEILINGS: Record<string, number> = {
  '3d/utils/sceneModel.ts': 1,
  'editor/EditorCanvas.tsx': 1,
  'editor/HoverRow.tsx': 1,
  'editor/geometry/objectRooms.ts': 1,
  'editor/geometry/roomReconciler.ts': 1,
  'editor/viewJump.ts': 1,
  'elevation/edgeRuns.ts': 1,
  'utils/floorZones.ts': 1,
};

// Ett mått per sak (docs/beslut-fable-2026-12-11-ett-matt-per-sak.md): a size is read through objectSize. The store
// keeps the stored fields equal (oneSize.ts), so these reads are safe, but a new one is a new place to get wrong.
const SIZE_HOME = ['editor/objects/objectModel.ts', 'editor/objects/objectSize.ts', 'editor/objects/oneSize.ts', 'types.ts'];
test('a size is read from its stored fields in no more places than today (should be objectSize)', () => {
  const pattern = /\b(customWidthMM|customDepthMM|elevationHeight|dimensions3D)\b|\b(wallRelative|rel)\??\.(width|depth|height)\b/;
  const files = allFiles.filter((f) => !SIZE_HOME.includes(f));
  assertCeilings('direct size reads', count(files, pattern), SIZE_READ_CEILINGS);
});

// Ceilings, 11 dec 2026. Only ever lower them.
const SIZE_READ_CEILINGS: Record<string, number> = {
  '3d/hooks/useObjectDrag.ts': 1,
  '3d/hooks/useObjectResize.ts': 1,
  '3d/utils/groupMove.ts': 1,
  '3d/utils/sceneObjects.ts': 3,
  '3d/utils/worktopBoard.ts': 3,
  'canvas/utils/viewSync.ts': 11,
  'canvas/utils/wallCoordinates.ts': 6,
  'details/HostRow.tsx': 1,
  'details/StairRow.tsx': 2,
  'editor/core/commands.ts': 2,
  'editor/electricalImport.ts': 1,
  'editor/export/wallView.ts': 5,
  'editor/FeatureSearchResults.tsx': 1,
  'editor/geometry/wallMerge.ts': 3,
  'editor/HoverRow.tsx': 1,
  'editor/importMerge.ts': 1,
  'editor/importOnWall.ts': 1,
  'editor/objects/cornerCopy.ts': 4,
  'editor/objects/drawnObject.ts': 3,
  'editor/objects/fillRowAbove.ts': 5,
  'editor/objects/fillToWall.ts': 6,
  'editor/objects/FillToWallButton.tsx': 1,
  'editor/objects/hearth.ts': 1,
  'editor/objects/housing.ts': 6,
  'editor/objects/objectArrange.ts': 2,
  'editor/objects/objectGaps.ts': 6,
  'editor/objects/objectHost.ts': 2,
  'editor/objects/objectRetype.ts': 5,
  'editor/objects/objectSnap.ts': 10,
  'editor/objects/pillarForm.ts': 2,
  'editor/objects/placeObject.ts': 1,
  'editor/objects/rodForm.ts': 2,
  'editor/objects/settleMove.ts': 2,
  'editor/objects/ShelfBetweenButton.tsx': 1,
  'editor/review/planReview.ts': 1,
  'editor/review/wallFitFindings.ts': 5,
  'editor/takeoff/roomTakeoff.ts': 3,
  'editor/tools/SelectTool.ts': 2,
  'editor/vectorImport.ts': 2,
  'elevation/ElevationFrontJoints.tsx': 2,
  'elevation/elevationImport.ts': 3,
  'elevation/ElevationResizeHandles.tsx': 1,
  'elevation/ElevationWorktops.tsx': 1,
  'elevation/endPanelsOfPlan.ts': 2,
  'elevation/freeObjects.ts': 1,
  'elevation/plinthRow.ts': 3,
  'furniture/furnitureGeometry.ts': 1,
  'HoverInfoTooltip.tsx': 13,
  'objectLibraryDefinitions.ts': 22,
  'RoomElevationView.tsx': 8,
  'shapes/ImageObjectShape.tsx': 6,
};
