/**
 * Ephemeral editor UI state — never persisted, never in undo history.
 *
 * Holds in-progress interaction state (draft polylines, snap indicators,
 * marquee box, dimension input) so pointer-move previews never touch the
 * shapes array or trigger history.
 */

import { create } from 'zustand';
import type { ImportPreview } from '../vectorImport';
import { useFloorMapStore } from '../../store';

export interface Point {
  x: number;
  y: number;
}

export interface Calibration {
  shapeId: string;
  from: Point;
  to: Point;
  /** Every shape of the traced/imported drawing to rescale together. */
  groupIds?: string[];
  /**
   * "Skala om allt jag ritat" (kalibrera-om-hela-planen): what is drawn on the
   * plan, the picture left out. Offered beside "Bara bilden" when there is a
   * picture, alone when there is none.
   */
  drawnIds?: string[];
  /** The clicks were on what is drawn (not on the picture): that is the choice the prompt starts on. */
  measuredOnDrawing?: boolean;
  /** Both clicks caught a room's corners, so the typed length can be hit exactly (the walls keep their thickness). */
  corners?: boolean;
}

export interface SnapGlyph {
  kind: 'endpoint' | 'midpoint' | 'grid' | 'ortho' | 'alignment' | 'tee' | 'perpendicular' | 'extension';
  at: Point; // world coords
  /** Direction of the wall a 'tee' or 'perpendicular' lands on (radians). */
  angle?: number;
}

export interface SnapGuideLine {
  from: Point;
  to: Point;
  distanceLabel?: string;
  /** 'distance': a measured gap (blue, with end ticks); 'lock': a wall held straight from its fixed point; default: an alignment line. */
  kind?: 'align' | 'distance' | 'lock';
  /** Which way a distance guide points from the object (free-object guides). */
  dir?: 'left' | 'right' | 'up' | 'down';
}

export interface Measurement {
  from: Point;
  to: Point;
}

/** saved: the database has it · pending: a change waits for the debounce · saving: on its way · failed: refused, retrying. */
/** `offline`: kept in this browser, sent to the project when the connection is back. */
export type SaveState = 'saved' | 'pending' | 'saving' | 'failed' | 'offline';

interface EditorUiState {
  /** Wall polyline being drawn (committed vertices, world coords). */
  draftPoints: Point[];
  /** Current rubber-band endpoint (world coords). */
  draftCursor: Point | null;
  /** Live label for the segment being drawn, e.g. "2 400 mm". */
  draftLabel: string | null;
  /** Digits typed while drawing (type-to-dimension). */
  dimensionInput: string;

  snapGlyphs: SnapGlyph[];
  snapGuides: SnapGuideLine[];

  marquee: { start: Point; end: Point } | null;
  /** An object is being dragged out of the palette: the palette steps aside so the whole canvas takes the drop. */
  paletteDragging: boolean;
  /** What a library search adds to the next object of a card (a pillar's form from "halvpelare"); used once. */
  placeMetadata: { defId: string; metadata: Record<string, unknown> } | null;
  setPlaceMetadata: (v: { defId: string; metadata: Record<string, unknown> } | null) => void;

  canUndo: boolean;
  canRedo: boolean;
  /** Bumped on every committed change — used by autosave. */
  dirtyCounter: number;
  /** The latest change was destructive (a delete) — autosave skips its debounce. */
  dirtyUrgent: boolean;
  /** Where the drawing stands against the database, shown beside the zoom (owner, not the demo). */
  saveState: SaveState;
  /** Room shape awaiting the naming dialog (dblclick or new auto-room). */
  namingShapeId: string | null;
  /** Object whose details panel is open (dblclick in plan, wall view or 3D). */
  objectDetailsId: string | null;
  /** "Koppla lampor": the switch whose lights a click on the plan adds or removes. */
  linkingSwitchId: string | null;
  /** "Välj brytare" on a light: the same linking, from the light's side — a click on a switch links it. */
  linkingLightId: string | null;
  /** "Koppla saker" on a group of the elcentral: a click on a socket, light or appliance puts it on the group. */
  linkingCircuit: { panelId: string; circuitId: string } | null;
  setLinkingCircuit: (c: { panelId: string; circuitId: string } | null) => void;
  /**
   * The face a click in 3D landed on, and where along it (dom 9 dec D2): the wall is selected, the face is what is
   * painted. Read only while that wall alone is selected.
   */
  wallFace: { wallId: string; side: 'front' | 'back'; t: number } | null;
  /**
   * Senast (dom 10 dec): per sort of thing, the rows last used from the menu's folds, newest first, at most two. Kept
   * in this browser between visits; empty for someone who has not used a fold yet.
   */
  recentMenuRows: Record<string, string[]>;
  rememberMenuRow: (kind: string, id: string) => void;
  setWallFace: (f: { wallId: string; side: 'front' | 'back'; t: number } | null) => void;
  /** Wall whose details panel is open (dblclick on a wall). One details panel at a time. */
  wallDetailsId: string | null;
  /** The face the wall view was looking at when it opened Väggdetaljer: listed first, marked. */
  wallDetailsSide: 'front' | 'back' | null;
  /** The room the wall view looks from: on a face two rooms share, its part comes first. */
  wallDetailsRoomId: string | null;
  /** The corner whose grip was clicked on the plan: Väggdetaljer opens "Rundat hörn" with it picked (`at` = when). */
  wallDetailsCorner: { end: 'start' | 'end'; at: number } | null;
  /** Room whose Golvdetaljer panel is open (dblclick on a room). */
  roomPanelId: string | null;
  /** Door or window whose Öppningsdetaljer panel is open (dblclick on an opening). */
  openingDetailsId: string | null;
  /** The task whose conversation is open beside the plan (a mark on the plan, or a line in Arbeten i rummet). */
  taskPanelId: string | null;
  /** The room panel it was opened from, so "‹" goes back there. */
  taskPanelFromRoomId: string | null;
  /** One details panel for the whole selection (2+ of one kind): a change goes to all. */
  multiDetailsOpen: boolean;
  /** Bänkskivedetaljer: the base units a clicked worktop rests on (wall view). */
  worktopDetailsIds: string[] | null;
  /** A box of a built-in bookcase gone into with a second click (wall view): the point in it, mm from its left end and floor. */
  builtinPart: { id: string; x: number; z: number } | null;
  /** A built-in bookcase's shelf lines marked in the wall view (builtinLines.ts): their indexes, bottom to top. */
  builtinLines: { id: string; picked: number[] } | null;
  /** Floor zone inside that room the panel is editing; null = the whole room. */
  roomPanelZoneId: string | null;
  /** When the room panel was last opened, and the row it opens with when asked from elsewhere (3D ceiling → "ceiling-paint"). */
  roomPanelRow: { row: string | null; at: number } | null;
  /** A pointer gesture (move, resize, rotate) is in progress: overlays that would cover it hide. */
  gestureActive: boolean;
  /** The "?" dialog with the keys the editor listens to. */
  shortcutsOpen: boolean;
  /** "Mängder för hela planen": every room's quantities summed. */
  planTakeoffOpen: boolean;
  /** Ghost preview while placing an opening on a wall. */
  openingGhost: { rect: Point[]; valid: boolean } | null;
  /** Laid-down measure-tool distances (cleared when the tool deactivates). */
  measurements: Measurement[];
  /** Wall whose dimension label is being edited inline (click on the label). */
  wallLengthEditId: string | null;
  /** The face whose length was clicked (the figure stands beside it); null = the centre line. */
  wallLengthEditFace: 'front' | 'back' | null;
  /** A custom object (a board, your own box) whose measures are typed in place: double-click on its size. */
  objectSizeEditId: string | null;
  setObjectSizeEditId: (id: string | null) => void;
  /**
   * Scale calibration awaiting its real-world length: the two points the person
   * clicked on a background image, and the layer they belong to. Set by the
   * calibrate tool, consumed by CalibrationEditor, cleared on commit or Escape.
   *
   * With `groupIds` the clicks landed on a traced or imported plan instead of
   * an image, and the whole drawing is rescaled ("Ange ett mått").
   */
  calibration: Calibration | null;
  /**
   * The background layer being traced step by step, or null. Lives here rather
   * than in the toolbar so the panel can render over the CANVAS — it asks "does
   * this look right?", which a modal covering the drawing cannot.
   */
  traceLayerId: string | null;
  /**
   * The wall tool starts here, from a selected wall's free end ("Rita vidare
   * härifrån"): the first corner is placed, the new walls take the old one's
   * thickness and kind, and the tool hands back to select when the chain ends.
   */
  wallStartAt: { x: number; y: number; thicknessMM?: number; wallKind?: 'boundary' } | null;
  /** After an import: the questions where the reader was unsure, and the shape asked about now. */
  importQuestions: { importId: string; name: string | null; questions: import('../importQuestions').ImportQuestion[] } | null;
  questionTarget: string | null;
  /** More shapes the same row is about ("5 saker ligger utanför alla rum"), outlined with the target. */
  questionAlso: string[];
  /** The wall under the pointer in select: its free ends show the "draw on" plus before it is selected. */
  hoverWallId: string | null;
  /**
   * An import landing stage by stage (vectorImport's stageVectorImport): its
   * rooms are placed, the walls and furnishings wait in the panel over the plan.
   */
  importStages: { name: string; rooms: number; stages: { id: 'rooms' | 'walls' | 'details'; count: number; objectIds?: string[]; apply: () => void }[]; rescale?: () => void; roomFloors?: { room: string; material: string }[]; askArea?: { oneFloor: boolean; before: Set<string>; apply: (m2: number) => void } } | null;
  /** Text shape being edited inline (placement or double-click). */
  textEditId: string | null;
  /** Request from the canvas to open the wall elevation view ("Visa väggvy"). */
  elevationRequest: {
    roomShapeId: string;
    wallId?: string;
    /** Walking in from the mini plan: face the same way, near this point (world). */
    facing?: { direction: string; at: { x: number; y: number } };
  } | null;
  /**
   * An elevation sheet read from the plan's "Ladda upp en ritning", waiting for
   * its wall view to open: the view then reads it at once.
   */
  pendingWallImport: { bytes: Uint8Array; name: string; wallId: string; view?: { x0: number; floorY: number }; at?: { x: number; y: number }; peek?: boolean } | null;
  /** Live preview while placing a library object (true footprint, snapped state). */
  objectGhost: {
    definitionId: string;
    center: Point;
    rotation: number;
    widthWorld: number;
    depthWorld: number;
    snapped: boolean;
  } | null;

  setDraft: (points: Point[], cursor: Point | null, label: string | null) => void;
  clearDraft: () => void;
  setDimensionInput: (v: string) => void;
  setSnapFeedback: (glyphs: SnapGlyph[], guides: SnapGuideLine[]) => void;
  setMarquee: (m: { start: Point; end: Point } | null) => void;
  setPaletteDragging: (on: boolean) => void;
  setHistoryFlags: (canUndo: boolean, canRedo: boolean) => void;
  markDirty: (urgent?: boolean) => void;
  setSaveState: (state: SaveState) => void;
  setNamingShapeId: (id: string | null) => void;
  setObjectDetailsId: (id: string | null) => void;
  /** Objektdetaljer asked open on a row (a corner grip's click opens Rundade hörn on that corner). */
  objectDetailsRow: { id: string; row: string; corner?: number; at: number } | null;
  openObjectRow: (id: string, row: string, corner?: number) => void;
  setLinkingSwitchId: (id: string | null) => void;
  setLinkingLightId: (id: string | null) => void;
  setWallDetailsId: (id: string | null, side?: 'front' | 'back' | null, roomId?: string | null) => void;
  /** Väggdetaljer for `id` with "Rundat hörn" open on that end's corner. */
  openWallCorner: (id: string, end: 'start' | 'end') => void;
  setRoomPanelId: (id: string | null, zoneId?: string | null, row?: string | null) => void;
  setTaskPanelId: (id: string | null, fromRoomId?: string | null) => void;
  setOpeningDetailsId: (id: string | null) => void;
  setMultiDetailsOpen: (open: boolean) => void;
  setWorktopDetailsIds: (ids: string[] | null) => void;
  setBuiltinPart: (part: { id: string; x: number; z: number } | null) => void;
  setBuiltinLines: (lines: { id: string; picked: number[] } | null) => void;
  setGestureActive: (active: boolean) => void;
  setShortcutsOpen: (open: boolean) => void;
  /** The room and wall the wall view is showing, so the top bar's Plan · Vägg · 3D knows where you were. */
  wallViewLooking: { roomShapeId?: string; wallId?: string } | null;
  setWallViewLooking: (looking: EditorUiState['wallViewLooking']) => void;
  /** "Visa tak" in 3D, set from the Visa menu: orbiting, the ceilings are hidden unless this is on. */
  showCeiling3d: boolean;
  /** How 3D looks: from outside (orbit) or standing inside (walk). The view switcher's 3D and Gå set it. */
  mode3d: 'orbit' | 'walk';
  setMode3d: (mode: 'orbit' | 'walk') => void;
  /** Gå: the mouse turns the head without a press (pointer lock); Esc lets go. Read by WalkControls. */
  walkMouseLook: boolean;
  setWalkMouseLook: (on: boolean) => void;
  /** Save the drawing now (⌘S) where the plan's canvas is not mounted: set by the wall view's and 3D's autosave. */
  saveNow: (() => Promise<boolean>) | null;
  setSaveNow: (save: EditorUiState['saveNow']) => void;
  setShowCeiling3d: (on: boolean) => void;
  setPlanTakeoffOpen: (open: boolean) => void;
  setOpeningGhost: (g: { rect: Point[]; valid: boolean } | null) => void;
  setMeasurements: (m: Measurement[]) => void;
  setCalibration: (c: Calibration | null) => void;
  setTraceLayerId: (id: string | null) => void;
  setWallStartAt: (at: EditorUiState['wallStartAt']) => void;
  setImportQuestions: (q: EditorUiState['importQuestions']) => void;
  setQuestionTarget: (id: string | null, also?: string[]) => void;
  setHoverWallId: (id: string | null) => void;
  setImportStages: (run: EditorUiState['importStages']) => void;
  /** The reader's walls and openings, grey under the rooms stage until the rooms are answered. */
  importPreview: ImportPreview | null;
  setImportPreview: (preview: ImportPreview | null) => void;
  setWallLengthEditId: (id: string | null, face?: 'front' | 'back' | null) => void;
  setObjectGhost: (g: EditorUiState['objectGhost']) => void;
  setTextEditId: (id: string | null) => void;
  setElevationRequest: (r: EditorUiState['elevationRequest']) => void;
  /** "Exportera som ritning" / "Rumsblad": the sheet on paper, open over the plan. */
  drawingSheet: { kind: 'plan' | 'floor' | 'electrical' | 'room' | 'worktop'; roomId?: string } | null;
  setDrawingSheet: (s: EditorUiState['drawingSheet']) => void;
  /** "Spara som mall" on a selection: the shapes it saves, while its dialog is open. */
  saveTemplateIds: string[] | null;
  setSaveTemplateIds: (ids: string[] | null) => void;
  setPendingWallImport: (p: EditorUiState['pendingWallImport']) => void;
  /** The object, wall or opening under the pointer in select: a hairline outline before the click. */
  hoverShapeId: string | null;
  setHoverShapeId: (id: string | null) => void;
  /** What a legend row under the pointer is about (rooms, walls, symbols): lit as hairlines, nothing changed. */
  litShapeIds: string[];
  setLitShapeIds: (ids: string[]) => void;
  /** The room tool's inside face while drawing: the outline the typed measure is about. */
  draftFace: Point[] | null;
  setDraftFace: (face: Point[] | null) => void;
  /** Bumped by the O key: the toolbar opens the object palette. */
  paletteRequest: number;
  requestPalette: () => void;
  /** "3D" on a room's menu: the 3D view turns the camera to this room (read by 3d/). */
  focusRoomId: string | null;
  setFocusRoomId: (id: string | null) => void;
  /** "Gå runt" on a room's menu: the 3D view starts walking inside this room (read by 3d/). */
  walkRoomId: string | null;
  setWalkRoomId: (id: string | null) => void;
  /** "Visa bara möbeln" (2 dec): 3D shows only this möbel (groupId); its place in the plan never changes. */
  isolatedGroupId: string | null;
  setIsolatedGroupId: (id: string | null) => void;
  /**
   * "Visa bara rummet" (17 dec): every view shows one room and what is in it. `known` is what existed when it was
   * turned on: whatever is made afterwards stays in sight, wherever it ends up (editor/roomFocus.ts).
   */
  roomFocus: { roomId: string; known: ReadonlySet<string> } | null;
  setRoomFocus: (focus: { roomId: string; known: ReadonlySet<string> } | null) => void;
}

const RECENT_MENU_KEY = 'rf-menu-recent';
function readRecentMenuRows(): Record<string, string[]> {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(RECENT_MENU_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (Array.isArray(v)) out[k] = v.filter((x): x is string => typeof x === 'string').slice(0, 2);
    }
    return out;
  } catch {
    return {};
  }
}

export const useEditorUiStore = create<EditorUiState>((set, get) => ({
  draftPoints: [],
  draftCursor: null,
  draftLabel: null,
  dimensionInput: '',
  snapGlyphs: [],
  snapGuides: [],
  marquee: null,
  paletteDragging: false,
  placeMetadata: null,
  canUndo: false,
  canRedo: false,
  dirtyCounter: 0,
  dirtyUrgent: false,
  saveState: 'saved',
  namingShapeId: null,
  objectDetailsId: null,
  linkingSwitchId: null,
  linkingLightId: null,
  linkingCircuit: null,
  wallFace: null,
  setWallFace: (f) => set({ wallFace: f }),
  recentMenuRows: readRecentMenuRows(),
  rememberMenuRow: (kind, id) =>
    set((s) => {
      const list = [id, ...(s.recentMenuRows[kind] ?? []).filter((x) => x !== id)].slice(0, 2);
      const recentMenuRows = { ...s.recentMenuRows, [kind]: list };
      try {
        localStorage.setItem(RECENT_MENU_KEY, JSON.stringify(recentMenuRows));
      } catch {
        // Private mode or a full store: Senast lasts this visit only.
      }
      return { recentMenuRows };
    }),
  wallDetailsId: null,
  wallDetailsSide: null, wallDetailsRoomId: null,
  wallDetailsCorner: null,
  roomPanelId: null,
  taskPanelId: null,
  taskPanelFromRoomId: null,
  openingDetailsId: null,
  multiDetailsOpen: false,
  worktopDetailsIds: null,
  builtinPart: null,
  builtinLines: null,
  roomPanelZoneId: null,
  roomPanelRow: null,
  gestureActive: false,
  shortcutsOpen: false,
  planTakeoffOpen: false,
  openingGhost: null,
  measurements: [],
  calibration: null,
  traceLayerId: null,
  wallStartAt: null,
  importQuestions: null,
  questionTarget: null,
  questionAlso: [],
  hoverWallId: null,
  importStages: null,
  importPreview: null,
  wallLengthEditId: null,
  wallLengthEditFace: null,
  objectSizeEditId: null,
  setObjectSizeEditId: (id) => set({ objectSizeEditId: id }),
  textEditId: null,
  objectGhost: null,
  elevationRequest: null,
  wallViewLooking: null,
  showCeiling3d: false,
  mode3d: 'orbit',
  walkMouseLook: false,
  saveNow: null,
  drawingSheet: null,
  saveTemplateIds: null,
  pendingWallImport: null,
  hoverShapeId: null,
  litShapeIds: [],
  draftFace: null,
  paletteRequest: 0,
  focusRoomId: null,
  walkRoomId: null,
  isolatedGroupId: null,
  roomFocus: null,

  setDraft: (points, cursor, label) =>
    set({ draftPoints: points, draftCursor: cursor, draftLabel: label }),
  clearDraft: () =>
    set({ draftPoints: [], draftCursor: null, draftLabel: null, dimensionInput: '' }),
  setDimensionInput: (v) => set({ dimensionInput: v }),
  setSnapFeedback: (glyphs, guides) => set({ snapGlyphs: glyphs, snapGuides: guides }),
  setMarquee: (m) => set({ marquee: m }),
  setPaletteDragging: (on) => set({ paletteDragging: on }),
  setPlaceMetadata: (v) => set({ placeMetadata: v }),
  setHistoryFlags: (canUndo, canRedo) => set({ canUndo, canRedo }),
  markDirty: (urgent = false) =>
    set((s) => ({ dirtyCounter: s.dirtyCounter + 1, dirtyUrgent: urgent })),
  setSaveState: (saveState) => set({ saveState }),
  setNamingShapeId: (id) => set({ namingShapeId: id }),
  // One details panel at a time: opening one closes the others.
  setObjectDetailsId: (id) =>
    set((s) => (id ? { objectDetailsId: id, wallDetailsId: null, roomPanelId: null, openingDetailsId: null, worktopDetailsIds: null, linkingSwitchId: s.linkingSwitchId === id ? id : null, linkingLightId: s.linkingLightId === id ? id : null, linkingCircuit: s.linkingCircuit?.panelId === id ? s.linkingCircuit : null } : { objectDetailsId: null, wallDetailsId: s.wallDetailsId, linkingSwitchId: null, linkingLightId: null, linkingCircuit: null })),
  objectDetailsRow: null,
  openObjectRow: (id, row, corner) => {
    get().setObjectDetailsId(id);
    set({ objectDetailsRow: { id, row, corner, at: Date.now() } });
  },
  setLinkingSwitchId: (id) => set({ linkingSwitchId: id, linkingLightId: null, linkingCircuit: null }),
  setLinkingLightId: (id) => set({ linkingLightId: id, linkingSwitchId: null, linkingCircuit: null }),
  setLinkingCircuit: (c) => set({ linkingCircuit: c, linkingSwitchId: null, linkingLightId: null }),
  setWallDetailsId: (id, side = null, roomId = null) =>
    set((s) =>
      id
        ? { wallDetailsId: id, wallDetailsSide: side, wallDetailsRoomId: roomId, wallDetailsCorner: null, objectDetailsId: null, roomPanelId: null, openingDetailsId: null, worktopDetailsIds: null }
        : { wallDetailsId: null, wallDetailsSide: null, wallDetailsRoomId: null, wallDetailsCorner: null, objectDetailsId: s.objectDetailsId }
    ),
  openWallCorner: (id, end) =>
    set({ wallDetailsId: id, wallDetailsSide: null, wallDetailsRoomId: null, wallDetailsCorner: { end, at: Date.now() }, objectDetailsId: null, roomPanelId: null, openingDetailsId: null, worktopDetailsIds: null }),
  setTaskPanelId: (id, fromRoomId = null) =>
    set(
      id
        ? { taskPanelId: id, taskPanelFromRoomId: fromRoomId, objectDetailsId: null, wallDetailsId: null, roomPanelId: null, roomPanelZoneId: null, openingDetailsId: null, worktopDetailsIds: null, multiDetailsOpen: false }
        : { taskPanelId: null, taskPanelFromRoomId: null }
    ),
  setRoomPanelId: (id, zoneId = null, row = null) =>
    set(
      id
        ? { roomPanelId: id, roomPanelZoneId: zoneId, roomPanelRow: { row, at: Date.now() }, objectDetailsId: null, wallDetailsId: null, openingDetailsId: null, worktopDetailsIds: null }
        : { roomPanelId: null, roomPanelZoneId: null, roomPanelRow: null }
    ),
  setMultiDetailsOpen: (open) =>
    set(
      open
        ? { multiDetailsOpen: true, objectDetailsId: null, wallDetailsId: null, wallDetailsSide: null, wallDetailsRoomId: null, roomPanelId: null, roomPanelZoneId: null, openingDetailsId: null, worktopDetailsIds: null }
        : { multiDetailsOpen: false }
    ),
  setBuiltinPart: (builtinPart) => set({ builtinPart, ...(builtinPart ? { builtinLines: null } : {}) }),
  setBuiltinLines: (builtinLines) => set({ builtinLines, ...(builtinLines ? { builtinPart: null } : {}) }),
  setWorktopDetailsIds: (ids) =>
    set(
      ids?.length
        ? { worktopDetailsIds: ids, objectDetailsId: null, wallDetailsId: null, wallDetailsSide: null, wallDetailsRoomId: null, roomPanelId: null, roomPanelZoneId: null, openingDetailsId: null, multiDetailsOpen: false }
        : { worktopDetailsIds: null }
    ),
  setOpeningDetailsId: (id) =>
    set(id ? { openingDetailsId: id, objectDetailsId: null, wallDetailsId: null, roomPanelId: null, roomPanelZoneId: null, worktopDetailsIds: null } : { openingDetailsId: null }),
  setGestureActive: (active) => set({ gestureActive: active }),
  setShortcutsOpen: (open) => set({ shortcutsOpen: open }),
  setWallViewLooking: (looking) => set({ wallViewLooking: looking }),
  setShowCeiling3d: (on) => set({ showCeiling3d: on }),
  setMode3d: (mode) => set({ mode3d: mode }),
  setWalkMouseLook: (on) => set({ walkMouseLook: on }),
  setSaveNow: (save) => set({ saveNow: save }),
  setPlanTakeoffOpen: (open) => set({ planTakeoffOpen: open }),
  setOpeningGhost: (g) => set({ openingGhost: g }),
  setMeasurements: (m) => set({ measurements: m }),
  setCalibration: (c) => set({ calibration: c }),
  setTraceLayerId: (id) => set({ traceLayerId: id }),
  setWallStartAt: (at) => set({ wallStartAt: at }),
  setImportQuestions: (q) => set({ importQuestions: q, questionTarget: null, questionAlso: [] }),
  setQuestionTarget: (id, also = []) => set({ questionTarget: id, questionAlso: also }),
  setHoverWallId: (id) => set((st) => (st.hoverWallId === id ? st : { hoverWallId: id })),
  setImportStages: (run) => set({ importStages: run }),
  setImportPreview: (preview) => set({ importPreview: preview }),
  setWallLengthEditId: (id, face = null) => set({ wallLengthEditId: id, wallLengthEditFace: id ? face : null }),
  setObjectGhost: (g) => set({ objectGhost: g }),
  setTextEditId: (id) => set({ textEditId: id }),
  // Opening a wall view closes the plan's side panels: they end up hidden
  // behind it, and an invisible panel still took the first Escape (Carl
  // 2026-10-11: Esc did nothing in the wall view).
  setPendingWallImport: (p) => set({ pendingWallImport: p }),
  setHoverShapeId: (id) => set((st) => (st.hoverShapeId === id ? st : { hoverShapeId: id })),
  setLitShapeIds: (ids) => set((st) => (st.litShapeIds.length === 0 && ids.length === 0 ? st : { litShapeIds: ids })),
  setDraftFace: (face) => set({ draftFace: face }),
  requestPalette: () => set((st) => ({ paletteRequest: st.paletteRequest + 1 })),
  setFocusRoomId: (id) => set({ focusRoomId: id }),
  setWalkRoomId: (id) => set({ walkRoomId: id }),
  setIsolatedGroupId: (id) => set({ isolatedGroupId: id }),
  setRoomFocus: (roomFocus) => set({ roomFocus }),
  setDrawingSheet: (s) => set({ drawingSheet: s }),
  setSaveTemplateIds: (ids) => set({ saveTemplateIds: ids }),
  setElevationRequest: (r) =>
    set(
      r
        ? { elevationRequest: r, wallDetailsId: null, wallDetailsSide: null, wallDetailsRoomId: null, objectDetailsId: null, roomPanelId: null, roomPanelZoneId: null, openingDetailsId: null, worktopDetailsIds: null }
        : { elevationRequest: r }
    ),
}));

// The clicked face belongs to the click that chose the wall (kodgranskning 9 dec): once the wall is no longer
// selected, the face goes too, so a wall chosen later some other way (layers, search, marquee) has no face.
useFloorMapStore.subscribe((state, prev) => {
  // The library search's form (halvpelare) lasts while its card is in hand; put down, it is forgotten, so the next
  // Pelare from Senaste objekt or the toolbar is a plain one (kodgranskning 9 dec).
  if (prev.pendingObjectId && !state.pendingObjectId && useEditorUiStore.getState().placeMetadata) useEditorUiStore.getState().setPlaceMetadata(null);
  if (state.selectedShapeIds === prev.selectedShapeIds) return;
  const face = useEditorUiStore.getState().wallFace;
  if (face && !state.selectedShapeIds.includes(face.wallId)) useEditorUiStore.getState().setWallFace(null);
});
