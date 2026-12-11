/**
 * Dev-only readers of what is stored, for e2e and MCP checks. One set, spread into every view's debug handle (the
 * plan's `__rfEditorDebug`, 3D's `__rf3dScene`), so a test reads the same thing whichever view is open (dom 9 dec,
 * en sanning per sak). What a view DREW (cut walls, screen points) stays in that view's own handle.
 */
import { useFloorMapStore } from '../../store';

const shapes = () => useFloorMapStore.getState().shapes;
const byId = (id: string) => shapes().find((s) => s.id === id);

export const storeReaders = {
  getShapes: shapes,
  getSelection: () => useFloorMapStore.getState().selectedShapeIds,
  selectedIds: () => useFloorMapStore.getState().selectedShapeIds,
  selected: () => useFloorMapStore.getState().selectedShapeId,
  /** Select shapes as a click would. */
  select: (ids: string[]) => useFloorMapStore.getState().setSelectedShapeIds(ids),
  getView: () => useFloorMapStore.getState().viewState,
  // Scale calibration turns world units into millimetres, so a test that asserts millimetres has to know the
  // conversion rather than re-derive it from the code under test.
  getScale: () => useFloorMapStore.getState().scaleSettings,
  // Pin the view. Geometry tests translate screen pixels into millimetres, which only holds at a known zoom and pan.
  setView: (v: { zoom?: number; panX?: number; panY?: number }) => useFloorMapStore.getState().setViewState(v),
  getTool: () => useFloorMapStore.getState().activeTool,
  /** A stored shape's type and metadata (an opening's height and Till taket). */
  shape: (id: string) => {
    const s = byId(id);
    return s ? { id: s.id, type: s.type, positionOnWall: s.positionOnWall, metadata: s.metadata, wallRelative: s.wallRelative } : null;
  },
  /** The openings as stored: kind and wall. */
  openings: () =>
    shapes().filter((s) => s.type === 'opening').map((s) => ({ id: s.id, type: s.type, openingKind: s.openingKind, parentWallId: s.parentWallId })),
  /** A wall's height and shaped top as stored. */
  wallTop: (id: string) => {
    const w = byId(id);
    return w ? { heightMM: w.heightMM, wallTop: w.wallTop } : null;
  },
  /** The walls as stored, plan units. */
  wallLines: () => shapes().filter((s) => s.type === 'wall').map((s) => ({ id: s.id, coordinates: s.coordinates })),
  /** The colours wall faces carry of their own (not the room's), as stored. */
  wallFaceColours: () =>
    shapes().filter((s) => s.type === 'wall').flatMap((w) => Object.values(w.sides ?? {}).map((f) => f?.color ?? null).filter(Boolean)),
  /** Which möbel (groupId) an object belongs to, null when loose. */
  groupOf: (id: string) => byId(id)?.groupId ?? null,
  /** An object's colour and material as stored. */
  lookOf: (id: string) => {
    const s = byId(id);
    return s ? { color: s.color ?? null, material: (s.metadata?.material as string | undefined) ?? null } : null;
  },
};
