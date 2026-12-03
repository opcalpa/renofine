/**
 * ThreeDFloorPlan - Main 3D canvas component
 *
 * Renders the floor plan in 3D using React Three Fiber.
 * Syncs with the Zustand store for bidirectional editing.
 */

import { sceneShapes, showRoomAgain } from './isolate';
import { IsolationBar } from './IsolationBar';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useThree } from '@react-three/fiber';
import { Environment, Grid, PerspectiveCamera } from '@react-three/drei';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import { useFloorMapStore } from '../store';
import type { FloorMapShape, PolygonCoordinates } from '../types';
import { useEditorUiStore } from '../editor/state/uiStore';
import { WallMesh, FloorMesh, ObjectMesh, OpeningMesh } from './scene';
import { Daylight } from './scene/Daylight';
import { Ceiling3D } from './scene/Ceiling3D';
import { Skirting3D } from './scene/Skirting3D';
import { EndPanelMeshes } from './scene/EndPanelMesh';
import { WorktopMesh } from './scene/WorktopMesh';
import { sceneWorktops } from './utils/sceneWorktops';
import { CameraControls, GRID_NAME } from './controls/CameraControls';
import { WalkControls } from './controls/WalkControls';
import { keepCamera, keptCamera, onScreenPart, planOnScreenMM } from './controls/cameraMemory';
import { SurfaceInspector3D, useWallFace3D } from './SurfaceInspector3D';
import { useSceneShapes, useSelectionSync } from './hooks/useSceneSync';
import { useCutaway } from './hooks/useCutaway';
import { useObjectDrag } from './hooks/useObjectDrag';
import { PlaceObject3D, placeAt, type FloorPick } from './scene/PlaceObject3D';
import { shownObjectName } from '../editor/objects/objectName';
import { clickSwallowed, sceneGesture } from './scene/clickSlop';
import { ThreeDToolbar } from './ThreeDToolbar';
import { EditorToolbar } from '../editor/EditorToolbar';
import { registerLookAt, roomInView3d } from '../editor/viewJump';
import { arrowDirection, currentViewDir, nudgeStepMM, registerViewDir } from './utils/nudge3d';
import { mmToWorld } from '../editor/core/units';
import { furnitureSolids } from '../objectLibrary/grammar/furnitureRules';
import { redo, undo } from '../editor/core/executor';
import { execute } from '../editor/core/commands';
import { deleteWithUndo } from '../editor/core/deleteWithUndo';
import { copySelection, cutSelection, pasteClipboard } from '../editor/core/clipboard';
import { getObjectDef, isUnifiedObjectShape, liesOnFloor, objectPlacement } from '../editor/objects/objectModel';
import { isSizedObject } from '../editor/objects/objectSize';
import { useArrangeShortcuts } from '../editor/ArrangeMenu';
import { ObjectGrips3D } from './scene/ObjectGrips3D';
import { WallTopGrips3D, WallTopHover } from './scene/WallTopGrips3D';
import { OpeningGrips3D } from './scene/OpeningGrips3D';
import { useOpeningMove } from './hooks/useOpeningMove';
import { WallDraw3D } from './scene/WallDraw3D';
import { OpeningPlace3D } from './scene/OpeningPlace3D';
import { openingGhost, type OpeningKind } from './utils/openingGhost';
import { planWalls } from './utils/openingFace';
import { planCeilingMM } from '../editor/geometry/wallHeight';
import { ShelfGaps3D } from './scene/ShelfGaps3D';
import { gripPoints, turnPoint } from './utils/objectGrips';
import { ObjectMenu3D } from './ObjectMenu3D';
import { WallMenu3D, type WallMenuAt } from './WallMenu3D';
import { WallFootLine } from './scene/WallFootLine';
import { getWallGraph } from '../editor/geometry/wallGraph';
import { bendCornersInMm, wallBends, type WallBend } from './utils/wallBends';
import { withBendPartners } from './utils/cutaway';
import { wallFacingView, wallsBetween } from './utils/wallView';
import { fadedFloor, look3d } from './utils/phase3d';
import { usePlanPhasing } from '../editor/phaseState';
import { InstructionProjector, Instructions3DOverlay, type Anchor3d } from '../editor/instructions/Instructions3D';
import { instructionLabel, useInstructionsShown } from '../editor/instructions/InstructionCallouts';
import { isHiddenOnPlan } from '../editor/planLayers';
import { shapeBounds } from '../editor/geometry/bounds';
import { hostWallId, shownPhase, type Phase } from '../editor/phase';
import { worktopPhase } from '../elevation/worktops';
import { buildWallRenderData, DEFAULT_WALL_HEIGHT_MM, getSceneBounds, resolveOpenings, walkRoomOf, walkStartPoint } from './utils/sceneModel';
import { keepClear } from '../editor/objects/objectClearance';
import { SnapFaces3D } from './scene/SnapFaces3D';
import { isStairSpec, stairLayout, stairRail, stairSolids } from '../objectLibrary/grammar/stairRules';

interface ThreeDFloorPlanProps {
  projectId: string;
  /** Read-only or a phone: look, never change (the phone reviews, the computer draws). */
  isReadOnly?: boolean;
  /** In a frame (the landing page's scene): a quieter toolbar, see ThreeDToolbar. */
  bare?: boolean;
}

// Placeholder until CameraControls frames the plan; a stable reference so
// re-renders never move the camera back.
const INITIAL_CAMERA_POSITION: [number, number, number] = [0, 10000, 10000];

/** The grid lies well under the floors (y = 1) and reaches this far past the plan, mm. */
const GRID_Y = -25;
const GRID_MARGIN = 8000;

// Scene content component - separated to use hooks inside Canvas
type ViewMode = 'orbit' | 'walk';

interface SceneContentProps {
  planId: string | null;
  /** The wall tool in hand in 3D (beslut 3 dec): a wall is drawn on the floor. */
  drawingWall?: boolean;
  onWallDrawn?: () => void;
  /** Dörr, Fönster or Öppning in hand in 3D (dom 3 dec § 1.1): a click on a wall sets one there. */
  placingOpening?: OpeningKind | null;
  onOpeningPlaced?: () => void;
  fitRequest: number;
  mode: ViewMode;
  readOnly: boolean;
  placingId: string | null;
  onPlaced: (shapeId: string | null) => void;
  pickRef: { current: FloorPick | null };
  /** Frame this room instead of the whole plan (the room's menu: "3D"). */
  focusRoomId: string | null;
  /** Walk mode starts in the middle of this room (the room's menu: "Gå runt"). */
  walkRoomId: string | null;
  /** Vägg → 3D: the wall you were looking at; the camera stands in front of it, in `focusRoomId`. */
  focusWallId: string | null;
  /** The DOM layer over the canvas the selection's name and grips are drawn in. */
  overlay: React.MutableRefObject<HTMLElement>;
  /** A right-click on an object: open the menu here. */
  onMenu: (x: number, y: number) => void;
  /** A right-click on a wall: its face's menu. */
  onWallMenu: (menu: WallMenuAt) => void;
  /** "Visa tak" in orbit; walking round the ceilings are always there. */
  showCeiling: boolean;
  /** In a frame: the plain wheel scrolls the page; pinch and ctrl/cmd + wheel zoom. */
  wheelScrollsPage?: boolean;
}

/** A click on one of several selected waits this long for a second click before it selects only that one. */
const COLLAPSE_DELAY_MS = 300;
/** A second click on a wall within this, ms, is a double-click: it puts the selection back. */
const DOUBLE_CLICK_MS = 500;

function SceneContent({ planId, drawingWall = false, onWallDrawn, placingOpening = null, onOpeningPlaced, fitRequest, mode, readOnly, placingId, onPlaced, pickRef, focusRoomId, walkRoomId, focusWallId, overlay, onMenu, onWallMenu, showCeiling, wheelScrollsPage }: SceneContentProps) {
  const { t } = useTranslation();
  const { walls, rooms, openings, objects } = useSceneShapes(planId);
  const isolated = useEditorUiStore((s) => s.isolatedGroupId);
  const { selectedShapeId, selectShape } = useSelectionSync();
  const selectedIds = useFloorMapStore((s) => s.selectedShapeIds);
  const startDrag = useObjectDrag(readOnly);
  const moveOpening = useOpeningMove(readOnly);
  /** The wall whose top the pointer is over (hover shows the top with its height). */
  const [topHover, setTopHover] = useState<string | null>(null);
  /** Where the door or window in hand would land: the wall under the pointer and the spot along it. */
  const [openingAt, setOpeningAt] = useState<{ wallId: string; side: 'front' | 'back'; t: number; free: boolean } | null>(null);
  useEffect(() => {
    if (!placingOpening) setOpeningAt(null);
  }, [placingOpening]);
  // The scene's walls are copies in mm; the opening is measured and stored on the plan's own wall.
  const planWall = (id: string) => useFloorMapStore.getState().shapes.find((s) => s.id === id && s.type === 'wall');
  const placeOpening = (sceneWall: FloorMapShape, side: 'front' | 'back', t: number, free: boolean) => {
    const wall = planWall(sceneWall.id);
    if (!placingOpening || !wall) return;
    const ghost = openingGhost(wall, placingOpening, t, free, { side, walls: planWalls(wall) });
    if (!ghost) return;
    const placed = execute('opening.add', {
      wallId: wall.id,
      t: ghost.t,
      kind: placingOpening,
      ...(placingOpening === 'niche' ? { nicheSide: side } : {}),
    });
    if (placed) useFloorMapStore.getState().setSelectedShapeIds([placed.id]);
    setOpeningAt(null);
    onOpeningPlaced?.();
  };
  /** What was selected before a wall's click, so the double-click that follows can put it back. */
  const wallClick = useRef<{ before: string[]; at: number } | null>(null);
  const collapse = useRef<number | null>(null);
  const cancelCollapse = () => {
    if (collapse.current !== null) window.clearTimeout(collapse.current);
    collapse.current = null;
  };
  useEffect(() => cancelCollapse, []);

  /** Shift adds or takes away; a plain click on one of several selects only it, unless a double-click follows. */
  const clickObject = useCallback((id: string, adding: boolean) => {
    useEditorUiStore.getState().setWorktopDetailsIds(null);
    cancelCollapse();
    const store = useFloorMapStore.getState();
    const ids = store.selectedShapeIds;
    if (adding) {
      store.setSelectedShapeIds(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
      return;
    }
    if (ids.length > 1 && ids.includes(id)) {
      collapse.current = window.setTimeout(() => useFloorMapStore.getState().setSelectedShapeId(id), COLLAPSE_DELAY_MS);
      return;
    }
    // A part of a möbel selects the whole möbel, as in the plan; a second click goes in to the part.
    const groupId = store.shapes.find((s) => s.id === id)?.groupId;
    if (groupId) {
      store.setSelectedShapeIds(store.shapes.filter((s) => s.groupId === groupId).map((s) => s.id));
      return;
    }
    store.setSelectedShapeId(id);
  }, []);
  const openObject = useCallback((id: string) => {
    cancelCollapse();
    const store = useFloorMapStore.getState();
    const ids = store.selectedShapeIds;
    const several = ids.length > 1 && ids.includes(id);
    if (several && store.shapes.filter((s) => ids.includes(s.id)).every(isSizedObject)) {
      useEditorUiStore.getState().setMultiDetailsOpen(true);
      return;
    }
    store.setSelectedShapeId(id);
    useEditorUiStore.getState().setObjectDetailsId(id);
  }, []);
  const menuOnObject = useCallback((id: string, x: number, y: number) => {
    cancelCollapse();
    const store = useFloorMapStore.getState();
    if (!store.selectedShapeIds.includes(id)) store.setSelectedShapeId(id);
    onMenu(x, y);
  }, [onMenu]);

  const selectedWall = selectedIds.length === 1 ? walls.find((w) => w.id === selectedIds[0]) ?? null : null;
  const hoveredWall = topHover ? walls.find((w) => w.id === topHover) ?? null : null;
  // The one selected object gets its name and, when it may change, its grips.
  const shapes = useFloorMapStore((s) => s.shapes);
  // Instruktioner (Visning): each object's written note, anchored at its middle.
  const instructionsShown = useInstructionsShown();
  const hiddenCategories = useFloorMapStore((s) => s.projectSettings.hiddenObjectCategories);
  const anchors3d = useMemo<Anchor3d[]>(() => {
    if (!instructionsShown) return [];
    const byId = new Map(shapes.map((s) => [s.id, s]));
    const onObjects = objects.flatMap((o) => {
      const shape = byId.get(o.id);
      const text = shape?.notes?.trim();
      return shape && text && !isHiddenOnPlan(shape, hiddenCategories ?? []) ? [{ shapeId: o.id, text, label: instructionLabel(shape, t), at: [o.centerX, o.bottom + o.height / 2, o.centerY] as [number, number, number] }] : [];
    });
    // A room's note sits on its floor, a wall's halfway up its middle (the scene's shapes are in mm).
    const onRooms = rooms.flatMap((r) => {
      const text = r.notes?.trim();
      const b = text ? shapeBounds(r) : null;
      return b && text ? [{ shapeId: r.id, text, label: instructionLabel(r, t), at: [(b.minX + b.maxX) / 2, 0, (b.minY + b.maxY) / 2] as [number, number, number] }] : [];
    });
    const onWalls = walls.flatMap((w) => {
      const text = w.notes?.trim();
      const c = w.coordinates as { x1?: number; y1?: number; x2?: number; y2?: number };
      if (!text || c.x1 === undefined || c.y1 === undefined || c.x2 === undefined || c.y2 === undefined) return [];
      return [{ shapeId: w.id, text, label: instructionLabel(w, t), at: [(c.x1 + c.x2) / 2, (w.heightMM || DEFAULT_WALL_HEIGHT_MM) / 2, (c.y1 + c.y2) / 2] as [number, number, number] }];
    });
    return [...onRooms, ...onWalls, ...onObjects];
  }, [instructionsShown, objects, rooms, walls, shapes, t, hiddenCategories]);
  const single = selectedIds.length === 1 ? objects.find((o) => o.id === selectedIds[0]) : undefined;
  const singleShape = single ? shapes.find((s) => s.id === single.id) : undefined;
  // What lies on the floor (a rug) has nothing to lift.
  const liftless = useMemo(() => new Set(shapes.filter((s) => selectedIds.includes(s.id) && liesOnFloor(s)).map((s) => s.id)), [shapes, selectedIds]);
  const singleDef = singleShape ? getObjectDef(singleShape) : undefined;
  const singleName = shownObjectName(singleShape?.name, singleDef, t);
  const gripWords = useMemo(
    () => ({
      width: t('floormap.3dGrip.width', 'Bredd'),
      depth: t('floormap.3dGrip.depth', 'Djup'),
      height: t('floormap.3dGrip.height', 'Höjd'),
      aboveFloor: t('floormap.3dGrip.aboveFloor', 'över golvet'),
      lift: t('floormap.3dGrip.lift', 'Dra för att lyfta eller sänka. Landar på det som står under.'),
      turn: t('floormap.3dGrip.turn', 'Dra runt för att vrida. Fäster vid var 45°, Shift = steg om 15°.'),
      typeSize: t('floormap.3dGrip.typeSize', 'Dubbelklicka för att skriva in exakta mått'),
    }),
    [t]
  );

  const resolvedOpenings = useMemo(() => resolveOpenings(openings, walls), [openings, walls]);
  const selectedOpening = selectedIds.length === 1 ? resolvedOpenings.find((o) => o.id === selectedIds[0]) ?? null : null;
  // Fasning, as the plan draws it: what stays grey, what is torn out a ghost (a door or a cabinet goes with its wall).
  const phasing = usePlanPhasing();
  const phases = useMemo(() => {
    const byId = new Map(shapes.map((s) => [s.id, s]));
    const out = new Map<string, Phase>();
    if (!phasing) return out;
    for (const s of shapes) out.set(s.id, shownPhase(s, true, byId.get(hostWallId(s) ?? '')));
    return out;
  }, [shapes, phasing]);
  const phaseOf = (id: string): Phase => phases.get(id) ?? 'existing';
  // A torn-out run gets its own worktop, torn out with it; the run that stays keeps its own.
  const worktops = useMemo(() => {
    if (!phasing) return sceneWorktops(objects);
    const torn = (o: (typeof objects)[number]) => phases.get(o.id) === 'demolish';
    return [...sceneWorktops(objects.filter((o) => !torn(o))), ...sceneWorktops(objects.filter(torn))];
  }, [objects, phasing, phases]);
  const worktopIds = useEditorUiStore((s) => s.worktopDetailsIds);
  // Rounded corners come from the plan's wall graph (the same bend the plan draws), in mm.
  const pixelsPerMm = useFloorMapStore((s) => s.scaleSettings.pixelsPerMm);
  // Keyed by value: dragging an object hands a new shapes array, but leaves the bends (and the walls) alone.
  const cornersKey = useMemo(
    () => JSON.stringify(bendCornersInMm(getWallGraph(shapes, planId), pixelsPerMm || 0.1)),
    [shapes, planId, pixelsPerMm]
  );
  const corners = useMemo(() => JSON.parse(cornersKey) as ReturnType<typeof bendCornersInMm>, [cornersKey]);
  const bends = useMemo(() => {
    if (!corners.length) return new Map<string, WallBend[]>();
    const lines = walls.flatMap((w) => {
      const c = w.coordinates as { x1?: number; y1?: number; x2?: number; y2?: number };
      return typeof c?.x1 === 'number' ? [{ id: w.id, x1: c.x1, y1: c.y1!, x2: c.x2!, y2: c.y2!, thickness: w.thicknessMM || 150 }] : [];
    });
    return wallBends(lines, corners);
  }, [corners, walls]);
  const wallRenderData = useMemo(
    () => buildWallRenderData(walls, rooms, resolvedOpenings, bends),
    [walls, rooms, resolvedOpenings, bends]
  );

  const bounds = useMemo(
    () => getSceneBounds(walls, rooms, objects.map((o) => ({ x: o.centerX, y: o.centerY }))),
    [walls, rooms, objects]
  );
  const focusRoom = focusRoomId ? rooms.find((r) => r.id === focusRoomId) : undefined;
  // Opening 3D (cameraMemory): where it stood last, else what the plan showed. Read once; "Återställ vy" frames it all.
  const opening = useMemo(() => {
    const st = useFloorMapStore.getState();
    return { selected: st.selectedShapeIds, plan: st.viewState, ppm: st.scaleSettings.pixelsPerMm || 0.1, fit: fitRequest, isolated: !!isolated };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- what the plan showed when 3D opened
  }, []);
  const fromOpening = !opening.isolated && fitRequest === opening.fit;
  const keptView = useMemo(
    () => (fromOpening ? keptCamera(planId, opening.selected, opening.plan) : null),
    [fromOpening, planId, opening],
  );
  const startBox = useMemo(() => {
    if (!fromOpening || keptView || !bounds) return null;
    const things = objects.map((o) => ({ id: o.id, x: o.centerX, y: o.centerY }));
    const room = walkRoomOf(opening.selected, rooms, things);
    return room ? roomBox(room) : onScreenPart(bounds, planOnScreenMM(opening.plan, opening.ppm));
  }, [fromOpening, keptView, bounds, objects, rooms, opening]);
  // Framed on a room: its own box on the floor, the plan's wall height.
  const framed = focusRoom && bounds ? { ...bounds, ...roomBox(focusRoom) } : startBox && bounds ? { ...bounds, ...startBox } : bounds;
  const walkRoom = walkRoomId ? rooms.find((r) => r.id === walkRoomId) : undefined;
  // Vägg → 3D: stand in the room in front of that wall. Read once per request (the key below), not per resize.
  const focusWall = focusWallId ? walls.find((w) => w.id === focusWallId) : undefined;
  const cameraAspect = useThree((st) => st.size.width / Math.max(1, st.size.height));
  const wallView = useMemo(() => {
    const c = focusWall?.coordinates as { x1?: number; y1?: number; x2?: number; y2?: number } | undefined;
    const pts = (focusRoom?.coordinates as PolygonCoordinates | undefined)?.points;
    if (!focusWall || !pts || typeof c?.x1 !== 'number') return null;
    return wallFacingView(
      { x1: c.x1, y1: c.y1!, x2: c.x2!, y2: c.y2!, thickness: focusWall.thicknessMM || 150, height: focusWall.heightMM || DEFAULT_WALL_HEIGHT_MM },
      pts,
      50,
      cameraAspect
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per wall asked for
  }, [focusWall?.id, focusRoom?.id]);
  // Where the orbit camera looks; walk mode stands you there (or in the room asked for).
  const targetRef = useRef(new THREE.Vector3());
  // Where the camera looks, for a plan tool that takes you to the plan: it opens there.
  useEffect(() => {
    registerLookAt(() => ({ x: targetRef.current.x, y: targetRef.current.z }));
    return () => registerLookAt(null);
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- read once per switch into walk mode
  const walkStart = useMemo(() => {
    const things = objects.map((o) => ({ id: o.id, x: o.centerX, y: o.centerY }));
    const room = walkRoom ?? walkRoomOf(useFloorMapStore.getState().selectedShapeIds, rooms, things);
    const p = walkStartPoint({ x: targetRef.current.x, y: targetRef.current.z }, room ? [room] : rooms);
    return p ? { x: p.x, z: p.y } : { x: targetRef.current.x, z: targetRef.current.z };
  }, [mode, walkRoom?.id]);
  // Walls between the orbit camera and its target are drawn cut down.
  const sightCut = useCutaway(walls, rooms, targetRef, mode === 'orbit');
  // Vägg → 3D from behind a shallow room's far wall: what stands between the camera and the wall is cut down.
  const viewCut = useMemo(() => {
    if (!wallView || !focusWall || mode !== 'orbit') return [];
    const lines = walls.flatMap((w) => {
      const c = w.coordinates as { x1?: number; y1?: number; x2?: number; y2?: number };
      return typeof c?.x1 === 'number' ? [{ id: w.id, x1: c.x1, y1: c.y1!, x2: c.x2!, y2: c.y2! }] : [];
    });
    return wallsBetween(wallView.from, wallView.at, lines, focusWall.id);
  }, [wallView, focusWall, walls, mode]);
  const cut = useMemo(
    () => withBendPartners(viewCut.length ? new Set([...sightCut, ...viewCut]) : sightCut, corners),
    [sightCut, viewCut, corners]
  );

  // Dev-only: what the scene drew, for e2e (a screenshot cannot say which wall is cut).
  const camera = useThree((st) => st.camera);
  // Leaving 3D: keep where the orbit camera stood, so coming back with nothing new picked stands you there again.
  const modeRef = useRef(mode);
  modeRef.current = mode;
  useEffect(
    () => () => {
      if (!planId || modeRef.current !== 'orbit') return;
      const st = useFloorMapStore.getState();
      const at = targetRef.current;
      keepCamera(planId, { from: [camera.position.x, camera.position.y, camera.position.z], at: [at.x, at.y, at.z] }, st.selectedShapeIds, st.viewState);
    },
    [camera, planId],
  );
  // Which way the camera looks on the floor, for the arrow keys' nudge.
  useEffect(() => {
    const dir = new THREE.Vector3();
    registerViewDir(() => {
      camera.getWorldDirection(dir);
      return { x: dir.x, z: dir.z };
    });
    return () => registerViewDir(null);
  }, [camera]);
  const size = useThree((st) => st.size);
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const w = window as unknown as { __rf3dScene?: unknown };
    w.__rf3dScene = {
      /** Walls drawn as bodies: none in the möbelvy, where the walls kept are lines on the floor. */
      wallBodies: () => (isolated ? 0 : walls.length),
      counts: () => ({ walls: walls.length, rooms: rooms.length, openings: resolvedOpenings.length, objects: objects.length, worktops: worktops.length }),
      worktops: () => worktops.map((w) => ({ ids: w.ids, length: Math.round(w.length), depth: Math.round(w.depth), thickness: w.thickness, bottom: w.bottom, color: w.color })),
      /** Fasning as 3D draws it: each wall's, opening's and object's look ('plain' | 'muted' | 'demolish'). */
      looks: () => Object.fromEntries([...walls, ...objects, ...resolvedOpenings].map((s) => [s.id, look3d(phasing, phases.get(s.id) ?? 'existing')])),
      cut: () => [...cut],
      /** Rounded corners as drawn: each wall's half of a bend and how many points its face arc has. */
      bends: () => [...wallRenderData].flatMap(([id, d]) => (d.bends ?? []).map((b) => ({ wallId: id, end: b.end, points: b.front.length, along: Math.round(b.along) }))),
      camera: () => camera.position.toArray(),
      /** Where the orbit camera looks (mm). */
      target: () => targetRef.current.toArray(),
      selected: () => useFloorMapStore.getState().selectedShapeId,
      /** A wall's height and shaped top as stored (the plan's debug hook is gone while 3D shows). */
      /** A stored shape's type and metadata (an opening's height and Till taket). */
      shape: (id: string) => {
        const s = useFloorMapStore.getState().shapes.find((x) => x.id === id);
        return s ? { id: s.id, type: s.type, positionOnWall: s.positionOnWall, metadata: s.metadata } : null;
      },
      /** The openings as stored: kind and wall (the plan's debug hook is gone while 3D shows). */
      openings: () =>
        useFloorMapStore.getState().shapes.filter((s) => s.type === 'opening').map((s) => ({ id: s.id, type: s.type, openingKind: s.openingKind, parentWallId: s.parentWallId })),
      wallTop: (id: string) => {
        const w = useFloorMapStore.getState().shapes.find((s) => s.id === id);
        return w ? { heightMM: w.heightMM, wallTop: w.wallTop } : null;
      },
      /** Vägg → 3D: the wall the camera was stood in front of. */
      focusWall: () => focusWallId,
      selectedIds: () => useFloorMapStore.getState().selectedShapeIds,
      /** Which möbel (groupId) each object belongs to, null when loose. */
      /** The colours wall faces carry of their own (not the room's), as stored. */
      wallFaceColours: () =>
        useFloorMapStore.getState().shapes.filter((s) => s.type === 'wall').flatMap((w) => Object.values(w.sides ?? {}).map((f) => f?.color ?? null).filter(Boolean)),
      groupOf: (id: string) => useFloorMapStore.getState().shapes.find((s) => s.id === id)?.groupId ?? null,
      /** An object's colour and material as stored. */
      lookOf: (id: string) => {
        const s = useFloorMapStore.getState().shapes.find((x) => x.id === id);
        return s ? { color: s.color ?? null, material: (s.metadata?.material as string | undefined) ?? null } : null;
      },
      /** Where an object's grips are in the scene (mm), whether or not they are shown. */
      gripsOf: (id: string) => {
        const o = objects.find((x) => x.id === id);
        return o ? gripPoints(o, !!o.wallId) : null;
      },
      /** An object's turn on the plan as the scene drew it, degrees. */
      rotationOf: (id: string) => objects.find((x) => x.id === id)?.rotationDeg ?? null,
      /** Where an object's turn grip stands (mm). */
      turnOf: (id: string) => {
        const o = objects.find((x) => x.id === id);
        return o ? turnPoint(o) : null;
      },
      /** An object's size as the scene drew it, mm. */
      sizeOf: (id: string) => {
        const o = objects.find((x) => x.id === id);
        return o ? { width: Math.round(o.width), depth: Math.round(o.depth), height: Math.round(o.height), bottom: Math.round(o.bottom), x: Math.round(o.centerX), z: Math.round(o.centerY), ceiling: o.ceilingMM === undefined ? null : Math.round(o.ceilingMM) } : null;
      },
      /** A stair as ObjectMesh builds it: its blocks, whether one is the landing, and its rail's points. */
      stairOf: (id: string) => {
        const o = objects.find((x) => x.id === id);
        if (!o?.spec || !isStairSpec(o.spec)) return null;
        const layout = stairLayout(o.spec, { w: o.width, d: o.depth }, o.height, o.grammarCtx?.turn);
        return { form: o.spec.form, blocks: stairSolids(o.spec, { w: o.width, d: o.depth }, o.height, o.grammarCtx?.turn).length, landing: !!layout.landing, rail: stairRail(o.spec, { w: o.width, d: o.depth }, o.height, o.grammarCtx?.turn)?.length ?? 0 };
      },
      /** Where an object's top centre is on the canvas, px. */
      screenOf: (id: string) => {
        const o = objects.find((x) => x.id === id);
        if (!o) return null;
        const v = new THREE.Vector3(o.centerX, o.bottom + o.height, o.centerY).project(camera);
        return { x: ((v.x + 1) / 2) * size.width, y: ((1 - v.y) / 2) * size.height };
      },
      /** Where a scene point (mm; y up) is on the canvas, px. */
      screenAt: (x: number, y: number, z: number) => {
        const v = new THREE.Vector3(x, y, z).project(camera);
        return { x: ((v.x + 1) / 2) * size.width, y: ((1 - v.y) / 2) * size.height };
      },
      /** Objects as the scene drew them: centre (mm) and the wall they stand on. */
      objects: () => objects.map((o) => ({ id: o.id, x: Math.round(o.centerX), z: Math.round(o.centerY), wallId: o.wallId ?? null })),
      /** Where the middle of an object's front (the face toward the room) is on the canvas, px. */
      frontOf: (id: string) => {
        const o = objects.find((x) => x.id === id);
        if (!o) return null;
        const th = (-o.rotationDeg * Math.PI) / 180;
        // A figure (sofa, table) is open in places: aim at its biggest block's front, never at air.
        const blocks = o.spec && !(o.plinthMM ?? 0) && !(o.legsMM ?? 0) ? furnitureSolids(o.spec, { w: o.width, d: o.depth, h: o.height }, o.grammarCtx?.round) : null;
        const big = blocks?.reduce((a, b) => (b.w * b.d * b.h > a.w * a.d * a.h ? b : a));
        const r = big ? big.y + big.d - o.depth / 2 + 5 : o.depth / 2 + 5;
        const side = big ? big.x + big.w / 2 - o.width / 2 : 0;
        const up = big ? big.z + big.h / 2 : o.height / 2;
        const v = new THREE.Vector3(o.centerX + Math.sin(th) * r + Math.cos(th) * side, o.bottom + up, o.centerY + Math.cos(th) * r - Math.sin(th) * side).project(camera);
        return { x: ((v.x + 1) / 2) * size.width, y: ((1 - v.y) / 2) * size.height };
      },
    };
    return () => { delete w.__rf3dScene; };
  }, [walls, rooms, resolvedOpenings, objects, worktops, cut, camera, size, wallRenderData, focusWallId, phasing, phases, isolated]);

  // A finite sheet just past the plan. drei's infiniteGrid scales its plane by
  // (1 + fadeDistance) — kilometres of triangle in mm units — and the depth it
  // interpolates across them is too coarse to stay under a floor 25 mm above:
  // the lines flickered through every floor as the camera moved.
  const gridCenter = bounds
    ? [(bounds.minX + bounds.maxX) / 2, GRID_Y, (bounds.minZ + bounds.maxZ) / 2] as [number, number, number]
    : [0, GRID_Y, 0] as [number, number, number];
  const gridSize = bounds
    ? Math.max(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ) + 2 * GRID_MARGIN
    : 20000;

  return (
    <>
      <InstructionProjector anchors={anchors3d} />
      <PerspectiveCamera
        makeDefault
        position={INITIAL_CAMERA_POSITION}
        fov={50}
        // mm units: near 10 left too little depth precision at plan distance
        // and the grid bled through floors and walls
        near={100}
        far={100000}
      />
      {mode === 'walk' ? (
        <WalkControls key={walkRoom?.id ?? 'walk'} start={walkStart} />
      ) : (
        <CameraControls
          bounds={framed}
          fitKey={`${planId}:${fitRequest}:${focusRoom?.id ?? ''}:${wallView ? focusWall?.id : ''}`}
          targetRef={targetRef}
          view={wallView ?? (focusRoom ? null : keptView)}
          wheelScrollsPage={wheelScrollsPage}
        />
      )}

      {/* Daylight through the windows, ceilings that close the rooms */}
      <Daylight bounds={bounds} />
      <Ceiling3D rooms={rooms} look={mode === 'walk' ? 'shown' : showCeiling ? 'fromAbove' : 'hidden'} fallbackHeightMM={bounds?.maxY ?? DEFAULT_WALL_HEIGHT_MM} />
      <Skirting3D planId={planId} />

      {/* Environment for reflections */}
      <Environment preset="apartment" environmentIntensity={0.5} />

      {/* Grid helper */}
      <Grid
        name={GRID_NAME}
        position={gridCenter}
        args={[gridSize, gridSize]}
        cellSize={500}
        cellThickness={0.5}
        cellColor="#cccccc"
        sectionSize={5000}
        sectionThickness={1}
        sectionColor="#999999"
        fadeDistance={gridSize * 4}
        fadeStrength={1}
        followCamera={false}
      />

      {/* Möbelvyn: the wall its parts hang on is a line on the floor, not a body (beslut 2 dec kväll). */}
      {isolated && walls.map((wall) => <WallFootLine key={wall.id} wall={wall} />)}

      {/* Render walls */}
      {!isolated && walls.map((wall) => (
        <WallMesh
          key={wall.id}
          wall={wall}
          renderData={wallRenderData.get(wall.id)}
          isSelected={selectedIds.includes(wall.id)}
          cut={cut.has(wall.id)}
          demolish={phaseOf(wall.id) === 'demolish'}
          onTopHover={readOnly || mode !== 'orbit' ? undefined : (over) => setTopHover((h) => (over ? wall.id : h === wall.id ? null : h))}
          onFaceMove={placingOpening && !readOnly ? (side, t, free) => setOpeningAt({ wallId: wall.id, side, t, free }) : undefined}
          onFaceOut={placingOpening ? () => setOpeningAt((a) => (a?.wallId === wall.id ? null : a)) : undefined}
          onClick={(side, t, adding) => {
            if (placingOpening && !readOnly) {
              placeOpening(wall, side, openingAt?.wallId === wall.id ? openingAt.t : t, openingAt?.free ?? false);
              return;
            }
            if (adding) {
              clickObject(wall.id, true);
              return;
            }
            useWallFace3D.getState().set({ wallId: wall.id, side });
            // A double-click's second click keeps what the first one found selected.
            const now = performance.now();
            const prior = wallClick.current;
            const before = prior && now - prior.at < DOUBLE_CLICK_MS ? prior.before : useFloorMapStore.getState().selectedShapeIds;
            wallClick.current = { before, at: now };
            selectShape(wall.id);
          }}
          // A double-click centres the view there (CameraControls) and leaves the selection as it was before its
          // first click: looking closer is not picking the wall (våg 4). Kept over "dubbelklick = Väggdetaljer"
          // (2 dec): two of three references centre the view on a double-click (docs/forvantningslistan-referenser.md);
          // Väggdetaljer is in the wall's menu.
          onDoubleClick={() => {
            const prior = wallClick.current;
            if (prior && performance.now() - prior.at < DOUBLE_CLICK_MS) useFloorMapStore.getState().setSelectedShapeIds(prior.before);
            wallClick.current = null;
          }}
          onContextMenu={readOnly ? undefined : (side, at, point, x, y) => {
            cancelCollapse();
            // Not selected: a selected wall is drawn in the selection's blue, and the colour being tried must show.
            useFloorMapStore.getState().setSelectedShapeIds([]);
            onWallMenu({ wallId: wall.id, side, t: at, at: point, x, y });
          }}
        />
      ))}

      {/* Render floors */}
      {rooms.map((room) => (
        <FloorMesh
          key={room.id}
          room={phasing ? fadedFloor(room) : room}
          isSelected={room.id === selectedShapeId}
          onClick={() => selectShape(room.id)}
          // Walking, a double-click walks there; in orbit it opens Golvdetaljer, as on the plan.
          onDoubleClick={mode === 'walk' ? undefined : () => {
            selectShape(room.id);
            useEditorUiStore.getState().setRoomPanelId(room.id);
          }}
        />
      ))}

      {/* Render doors and windows */}
      {resolvedOpenings.filter((o) => !(o.wallId && cut.has(o.wallId))).map((opening) => (
        <OpeningMesh
          key={opening.id}
          opening={opening}
          isSelected={selectedIds.includes(opening.id)}
          demolish={phaseOf(opening.id) === 'demolish'}
          onPointerDown={mode === 'orbit' ? (e) => moveOpening(e, opening) : undefined}
          onClick={(adding) => (adding ? clickObject(opening.id, true) : selectShape(opening.id))}
          onDoubleClick={() => {
            selectShape(opening.id);
            useEditorUiStore.getState().setOpeningDetailsId(opening.id);
          }}
        />
      ))}

      {/* Render objects */}
      {objects.map((obj) => (
        <ObjectMesh
          key={obj.id}
          object={obj}
          ceilingMM={bounds?.maxY ?? DEFAULT_WALL_HEIGHT_MM}
          isSelected={selectedIds.includes(obj.id)}
          look={look3d(phasing, phaseOf(obj.id))}
          ceilingHidden={mode !== 'walk' && !showCeiling}
          onPointerDown={(e) => startDrag(e, obj.id)}
          onClick={(adding) => clickObject(obj.id, adding)}
          onDoubleClick={() => openObject(obj.id)}
          onContextMenu={readOnly ? undefined : (x, y) => menuOnObject(obj.id, x, y)}
        />
      ))}

      {single && singleShape && (
        <ObjectGrips3D
          key={single.id}
          object={single}
          onWall={!!singleShape.wallRelative?.wallId}
          name={singleName}
          grips={!readOnly && !placingId && isSizedObject(singleShape) && single.spec?.kind !== 'light' ? 'all' : 'none'}
          ceilingMM={bounds?.maxY ?? DEFAULT_WALL_HEIGHT_MM}
          portal={overlay}
          words={gripWords}
          lift={!liesOnFloor(singleShape)}
          turn={!!getObjectDef(singleShape)?.wallBehavior.canRotate}
          sized={isSizedObject(singleShape)}
        />
      )}
      {/* A shelf in its compartment: the openings over and under it, face to face (Carl 1 dec). */}
      {single && singleShape && !readOnly && !placingId && (
        <ShelfGaps3D object={single} portal={overlay} title={t('floormap.3dGrip.typeGap', 'Fritt mått till nästa yta. Dubbelklicka för att skriva in det.')} />
      )}
      {/* Several selected: ONE lift arrow lifts them all (one grip per action, beslut 2 dec kväll), on the top of the lot. */}
      {!single && !readOnly && !placingId && selectedIds.length > 1 && (() => {
        const o = liftCarrier(objects.filter((x) => selectedIds.includes(x.id) && x.spec?.kind !== 'light' && !x.footprint && !liftless.has(x.id)));
        return o ? (
          <ObjectGrips3D
            key={o.id}
            object={o}
            onWall={!!o.wallId}
            name=""
            grips="lift"
            ceilingMM={bounds?.maxY ?? DEFAULT_WALL_HEIGHT_MM}
            portal={overlay}
            words={gripWords}
          />
        ) : null;
      })()}

      {/* A selected wall is shaped where you see it: height, sloping or rounded top (beslut 3 dec). */}
      {drawingWall && onWallDrawn && !readOnly && mode === 'orbit' && (
        <WallDraw3D
          walls={walls}
          heightMM={planCeilingMM(shapes, planId, DEFAULT_WALL_HEIGHT_MM)}
          portal={overlay}
          onDone={onWallDrawn}
        />
      )}
      {placingOpening && openingAt && (() => {
        const wall = walls.find((w) => w.id === openingAt.wallId);
        const stored = wall ? planWall(wall.id) : undefined;
        const ghost = stored ? openingGhost(stored, placingOpening, openingAt.t, openingAt.free, { side: openingAt.side, walls: planWalls(stored) }) : null;
        return wall && ghost ? <OpeningPlace3D wall={wall} ghost={ghost} portal={overlay} /> : null;
      })()}
      {selectedOpening && !drawingWall && !readOnly && !placingId && mode === 'orbit' && !isolated && (
        <OpeningGrips3D key={selectedOpening.id} resolved={selectedOpening} portal={overlay} />
      )}
      {selectedWall && !drawingWall && !readOnly && !placingId && mode === 'orbit' && !isolated && (
        <WallTopGrips3D key={selectedWall.id} wall={selectedWall} walls={walls} portal={overlay} />
      )}
      {hoveredWall && hoveredWall.id !== selectedWall?.id && !isolated && <WallTopHover wall={hoveredWall} portal={overlay} />}

      <SnapFaces3D />
      {/* Täcksidor on the free ends of the kitchen runs, as the wall view draws them */}
      <EndPanelMeshes objects={objects} planId={planId} />

      {/* One worktop over each run of base units; a click opens Bänkskivedetaljer */}
      {worktops.map((w) => (
        <WorktopMesh
          key={w.ids.join('|')}
          worktop={w}
          isSelected={!!worktopIds && w.groupIds.some((id) => worktopIds.includes(id))}
          look={look3d(phasing, worktopPhase(w.ids.map(phaseOf)))}
          onClick={() => {
            selectShape(null);
            useEditorUiStore.getState().setWorktopDetailsIds(w.groupIds);
          }}
        />
      ))}

      {!readOnly && <PlaceObject3D definitionId={placingId} onPlaced={onPlaced} pickRef={pickRef} focusRoomId={focusRoomId} />}
    </>
  );
}

/** A room polygon's box on the floor (mm). */
/** The one that carries the lift arrow for several: the highest top, then the nearest the middle of them all. */
function liftCarrier<T extends { centerX: number; centerY: number; height: number; bottom: number }>(things: T[]): T | null {
  if (!things.length) return null;
  const mx = things.reduce((a, o) => a + o.centerX, 0) / things.length;
  const my = things.reduce((a, o) => a + o.centerY, 0) / things.length;
  const top = Math.max(...things.map((o) => o.bottom + o.height));
  const high = things.filter((o) => o.bottom + o.height >= top - 1);
  return high.reduce((best, o) => (Math.hypot(o.centerX - mx, o.centerY - my) < Math.hypot(best.centerX - mx, best.centerY - my) ? o : best));
}

function roomBox(room: FloorMapShape): { minX: number; maxX: number; minZ: number; maxZ: number } {
  const pts = (room.coordinates as PolygonCoordinates).points;
  const xs = pts.map((p) => p.x), zs = pts.map((p) => p.y);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
}

/** Mounted with the scene: once everything in it has loaded and drawn twice, the scene is up. */
function SceneReady({ onReady }: { onReady: () => void }) {
  useEffect(() => {
    let second = 0;
    const first = requestAnimationFrame(() => { second = requestAnimationFrame(onReady); });
    return () => { cancelAnimationFrame(first); cancelAnimationFrame(second); };
  }, [onReady]);
  return null;
}

export function ThreeDFloorPlan({ projectId, isReadOnly = false, bare = false }: ThreeDFloorPlanProps) {
  const { t } = useTranslation();
  const currentPlanId = useFloorMapStore((state) => state.currentPlanId);
  const [fitRequest, setFitRequest] = useState(0);
  const [mode, setMode] = useState<ViewMode>('orbit');
  const [ready, setReady] = useState(false);
  const [placingId, setPlacingId] = useState<string | null>(null);
  const [drawingWall, setDrawingWall] = useState(false);
  const wallDrawn = useCallback(() => setDrawingWall(false), []);
  const [placingOpening, setPlacingOpening] = useState<OpeningKind | null>(null);
  const openingPlaced = useCallback(() => setPlacingOpening(null), []);
  // What is in hand, read by the keys without re-binding them on every change.
  const tools = useRef({ placingId: null as string | null, placingOpening: null as OpeningKind | null, drawingWall: false });
  // Set from the Visa menu in the top bar (or the bare scene's own button): one place per setting.
  const showCeiling = useEditorUiStore((s) => s.showCeiling3d);
  // The room menu's requests, taken once: the store is cleared, so the next 3D opens as usual.
  const focusRequest = useEditorUiStore((s) => s.focusRoomId);
  const walkRequest = useEditorUiStore((s) => s.walkRoomId);
  const [focusRoomId, setFocusRoomId] = useState<string | null>(null);
  const [walkRoomId, setWalkRoomId] = useState<string | null>(null);
  const [focusWallId, setFocusWallId] = useState<string | null>(null);
  useEffect(() => {
    if (!focusRequest) return;
    setMode('orbit');
    setWalkRoomId(null);
    setFocusRoomId(focusRequest);
    // From the wall view, the wall you looked at is the one marked: the camera faces it.
    const { shapes, selectedShapeIds } = useFloorMapStore.getState();
    const marked = selectedShapeIds.length === 1 ? shapes.find((s) => s.id === selectedShapeIds[0]) : undefined;
    setFocusWallId(marked?.type === 'wall' ? marked.id : null);
    // ...and is not painted selection blue: you came to see its paint, tiles and cabinets.
    if (marked?.type === 'wall') useFloorMapStore.getState().setSelectedShapeIds([]);
    useEditorUiStore.getState().setFocusRoomId(null);
  }, [focusRequest]);
  useEffect(() => {
    if (!walkRequest) return;
    setWalkRoomId(walkRequest);
    setMode('walk');
    useEditorUiStore.getState().setWalkRoomId(null);
  }, [walkRequest]);
  const pickRef = useRef<FloorPick | null>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [wallMenu, setWallMenu] = useState<WallMenuAt | null>(null);
  const onMenu = useCallback((x: number, y: number) => {
    setWallMenu(null);
    setMenu({ x, y });
  }, []);
  const onWallMenu = useCallback((m: WallMenuAt) => {
    setMenu(null);
    setWallMenu(m);
  }, []);
  const closeMenu = useCallback(() => setMenu(null), []);
  const closeWallMenu = useCallback(() => setWallMenu(null), []);
  useArrangeShortcuts(!isReadOnly);
  const onReady = useCallback(() => setReady(true), []);
  // The möbel shown alone belongs to this visit to 3D: the plan and the next 3D show everything.
  useEffect(() => showRoomAgain, []);
  const onPlaced = useCallback(() => setPlacingId(null), []);
  tools.current = { placingId, placingOpening, drawingWall };

  // The plan's keys for the history and the clipboard, and Esc to put the object back on the shelf.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)) return;
      // Esc lets go of one thing at a time (dom 3 dec § 1.2, rättad samma natt): what is being placed or drawn, then
      // the möbel shown alone, last the selection. The möbel view comes before the selection because its bar says
      // "Visa rummet igen (Esc)" and the möbel is nearly always selected there: one press must keep that promise,
      // and the selection stays so Esc and back is a blink (dom 2 dec). The wall tool takes its own Esc.
      if (e.key === 'Escape') {
        const held = tools.current;
        if (held.drawingWall) return;
        if (held.placingId || held.placingOpening || sceneGesture.placing) {
          setPlacingId(null);
          setPlacingOpening(null);
          return;
        }
        if (useEditorUiStore.getState().isolatedGroupId) {
          showRoomAgain();
          return;
        }
        useFloorMapStore.getState().clearSelection();
        return;
      }
      // Arrows nudge the selection, along the floor as the camera sees it; walking keeps them for its steps.
      if (!isReadOnly && mode === 'orbit' && e.key.startsWith('Arrow') && !e.metaKey && !e.ctrlKey) {
        const { shapes, selectedShapeIds } = useFloorMapStore.getState();
        const ids = shapes.filter((s) => selectedShapeIds.includes(s.id) && isUnifiedObjectShape(s) && !s.locked).map((s) => s.id);
        const view = currentViewDir();
        const d = view ? arrowDirection(e.key, view) : null;
        if (!ids.length || !d) return;
        e.preventDefault();
        const step = mmToWorld(nudgeStepMM(e));
        let dx = d.x * step;
        let dy = d.y * step;
        // One thing on its own stops against what it meets, as a drag does (Carl 1 dec: "krocka ... åt vilket håll").
        const one = ids.length === 1 ? shapes.find((s) => s.id === ids[0]) : undefined;
        if (one && !one.wallRelative?.wallId) {
          const from = objectPlacement(one).center;
          const to = keepClear(one, { x: from.x + dx, y: from.y + dy }, sceneShapes(shapes));
          dx = to.x - from.x;
          dy = to.y - from.y;
        }
        if (Math.hypot(dx, dy) < 1e-6) return;
        execute('shape.move', { ids, dx, dy });
        return;
      }
      // Delete takes what is selected, as on the plan: objects, doors and windows, walls (dom 3 dec § 1.2). A room is
      // not deleted from 3D: a click on its floor is about the floor.
      if (!isReadOnly && (e.key === 'Delete' || e.key === 'Backspace') && !e.metaKey && !e.ctrlKey) {
        const { shapes, selectedShapeIds, clearSelection } = useFloorMapStore.getState();
        const ids = shapes
          .filter((s) => selectedShapeIds.includes(s.id) && !s.locked && (isUnifiedObjectShape(s) || s.type === 'opening' || s.type === 'wall'))
          .map((s) => s.id);
        if (!ids.length) return;
        e.preventDefault();
        deleteWithUndo(ids);
        clearSelection();
        return;
      }
      // The plan's letters, in orbit only (walking keeps its keys): R turns an object 90°, F flips a door,
      // O opens the library, D puts a door in hand.
      if (!isReadOnly && mode === 'orbit' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const letter = e.key.toLowerCase();
        const store = useFloorMapStore.getState();
        const one = store.selectedShapeIds.length === 1 ? store.shapes.find((s) => s.id === store.selectedShapeIds[0]) : undefined;
        if (letter === 'r' && one && isUnifiedObjectShape(one) && !one.locked) {
          e.preventDefault();
          execute('object.rotate', { id: one.id, degrees: 90 });
          return;
        }
        if (letter === 'f' && one?.type === 'opening' && !one.locked) {
          e.preventDefault();
          execute('opening.flip', { id: one.id });
          return;
        }
        if (letter === 'o') {
          e.preventDefault();
          useEditorUiStore.getState().requestPalette();
          return;
        }
        if (letter === 'd') {
          e.preventDefault();
          // A door goes in a wall of the room: the möbel shown alone lets the room back first (review 3 dec, fynd 5).
          showRoomAgain();
          setPlacingId(null);
          setDrawingWall(false);
          setPlacingOpening('door');
          return;
        }
      }
      // ⌘A selects everything the view shows: walls, doors and windows, objects (in the möbel view, the möbel).
      if (!isReadOnly && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'a') {
        const { shapes, currentPlanId, setSelectedShapeIds } = useFloorMapStore.getState();
        const isolatedId = useEditorUiStore.getState().isolatedGroupId;
        const ids = sceneShapes(shapes)
          .filter((s) => (!currentPlanId || !s.planId || s.planId === currentPlanId) && !s.locked)
          .filter((s) => (isolatedId ? s.groupId === isolatedId : isUnifiedObjectShape(s) || s.type === 'opening' || s.type === 'wall'))
          .map((s) => s.id);
        e.preventDefault();
        setSelectedShapeIds(ids);
        return;
      }
      if (isReadOnly || !(e.metaKey || e.ctrlKey)) return;
      const key = e.key.toLowerCase();
      if (key === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (key === 'y') {
        e.preventDefault();
        redo();
      } else if (key === 'c' || key === 'x' || key === 'v' || key === 'd') {
        // The plan's clipboard in 3D too (Carl 30 nov: copy shelves to make legs): the same commands, the same places.
        const ids = useFloorMapStore.getState().selectedShapeIds;
        const done =
          key === 'c' ? copySelection() > 0
          : key === 'x' ? cutSelection() > 0
          : key === 'v' ? pasteClipboard().length > 0
          : ids.length > 0 && (execute('selection.duplicate', { ids }), true);
        if (done) e.preventDefault();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isReadOnly, mode]);

  return (
    <div
      className="w-full h-full bg-gradient-to-b from-sky-100 to-sky-50"
      onDragOver={(e) => {
        if (isReadOnly || !e.dataTransfer.types.includes('application/x-renofine-object')) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }}
      onDrop={(e) => {
        const id = e.dataTransfer.getData('application/x-renofine-object');
        if (isReadOnly || !id) return;
        e.preventDefault();
        useEditorUiStore.getState().setPaletteDragging(false);
        const world = pickRef.current?.(e.clientX, e.clientY, id);
        if (world) placeAt(id, world);
        setPlacingId(null);
      }}
    >
      <Canvas
        shadows
        gl={{
          antialias: true,
          preserveDrawingBuffer: true,
          powerPreference: 'high-performance',
        }}
        onPointerMissed={() => {
          // A click on the sky deselects; the click ending a drag or a placement does not.
          if (!clickSwallowed()) useFloorMapStore.getState().setSelectedShapeId(null);
        }}
      >
        <Suspense fallback={null}>
          <SceneContent
            planId={currentPlanId}
            drawingWall={drawingWall}
            onWallDrawn={wallDrawn}
            placingOpening={placingOpening}
            onOpeningPlaced={openingPlaced}
            fitRequest={fitRequest}
            mode={mode}
            readOnly={isReadOnly}
            placingId={placingId}
            onPlaced={onPlaced}
            pickRef={pickRef}
            focusRoomId={focusRoomId}
            walkRoomId={walkRoomId}
            focusWallId={focusWallId}
            overlay={overlayRef as React.MutableRefObject<HTMLElement>}
            onMenu={onMenu}
            onWallMenu={onWallMenu}
            showCeiling={showCeiling}
            wheelScrollsPage={bare}
          />
          <SceneReady onReady={onReady} />
        </Suspense>
      </Canvas>

      {/* The selection's name and grips, over the canvas but outside its events. */}
      <div ref={overlayRef} className="pointer-events-none absolute inset-0 overflow-hidden" />
      <Instructions3DOverlay />
      {menu && !isReadOnly && <ObjectMenu3D x={menu.x} y={menu.y} onClose={closeMenu} />}
      {wallMenu && !isReadOnly && <WallMenu3D menu={wallMenu} onClose={closeWallMenu} />}
      <IsolationBar />

      {!ready && (
        <div data-testid="3d-loading" className="absolute inset-0 flex items-center justify-center bg-gradient-to-b from-sky-100 to-sky-50">
          <div className="text-center">
            <Loader2 className="w-12 h-12 mx-auto mb-4 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">{t('floormap.3dBuilding')}</p>
          </div>
        </div>
      )}

      <SurfaceInspector3D planId={currentPlanId} />
      {placingOpening && (
        <div data-testid="3d-opening-place-hint" className="pointer-events-none absolute bottom-6 left-1/2 z-30 -translate-x-1/2 rounded-lg bg-gray-900/85 px-3 py-1.5 text-[12px] text-white">
          {t('floormap.openingPlace3d.hint', 'Klicka på en vägg där den ska sitta. Den hamnar i steg om 50 mm, Cmd för fritt. Esc avslutar.')}
        </div>
      )}
      {drawingWall && (
        <div data-testid="3d-wall-draw-hint" className="pointer-events-none absolute bottom-6 left-1/2 z-30 -translate-x-1/2 rounded-lg bg-gray-900/85 px-3 py-1.5 text-[12px] text-white">
          {t('floormap.wallDraw3d.hint', 'Klicka där väggen börjar och där den slutar, på en vägg eller på golvet. Skriv en längd och tryck Enter för exakt mått. Esc avslutar.')}
        </div>
      )}

      {/* The plan's rail, here too (vyn är en vinkel): Objekt places in 3D, Vägg and Rum take you to the plan. */}
      {!isReadOnly && !bare && (
        <EditorToolbar
          projectId={projectId}
          here={{
            from: () => ({ view: '3d', roomId: roomInView3d() }),
            selectActive: !placingId && !drawingWall && !placingOpening,
            onSelect: () => {
              setPlacingId(null);
              setDrawingWall(false);
              setPlacingOpening(null);
            },
            openings: {
              items: [
                { key: 'door', label: t('floormap.tools.door', 'Dörr') },
                { key: 'window', label: t('floormap.tools.window', 'Fönster') },
                { key: 'sliding', label: t('floormap.tools.slidingDoor', 'Skjutdörr') },
                { key: 'passage', label: t('floormap.tools.passage', 'Öppning') },
                { key: 'niche', label: t('floormap.tools.niche', 'Nisch') },
              ],
              active: placingOpening,
              onPick: (key) => {
                // Walls and doors belong to the room: drawn while a möbel is shown alone they were saved but hidden.
                showRoomAgain();
                setPlacingId(null);
                setDrawingWall(false);
                setMode('orbit');
                setPlacingOpening(key as OpeningKind);
              },
            },
            objects: {
              active: !!placingId,
              selectedId: placingId ?? undefined,
              viewMode: 'floorplan',
              onPick: (def) => {
                setDrawingWall(false);
                setPlacingOpening(null);
                setPlacingId(def.id);
              },
            },
            wall: {
              active: drawingWall,
              onToggle: () => {
                if (!drawingWall) showRoomAgain();
                setPlacingId(null);
                setPlacingOpening(null);
                setMode('orbit');
                setDrawingWall((on) => !on);
              },
            },
          }}
        />
      )}

      <ThreeDToolbar
        mode={mode}
        onToggleMode={() => {
          setWalkRoomId(null);
          setMode((m) => (m === 'walk' ? 'orbit' : 'walk'));
        }}
        onResetView={() => {
          setFocusRoomId(null);
          setFocusWallId(null);
          setWalkRoomId(null);
          setMode('orbit');
          setFitRequest((n) => n + 1);
        }}
        readOnly={isReadOnly}
        placingId={placingId}
        onPlace={setPlacingId}
        showCeiling={showCeiling}
        onToggleCeiling={() => useEditorUiStore.getState().setShowCeiling3d(!useEditorUiStore.getState().showCeiling3d)}
        bare={bare}
      />
    </div>
  );
}

export default ThreeDFloorPlan;
