/**
 * The 3D scene inside the canvas: what is drawn, and what a click, a drag or a grip on it does.
 * The shell around it (tools in hand, menus, toolbars) is ThreeDFloorPlan.tsx.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Grid, PerspectiveCamera } from '@react-three/drei';
import { useTranslation } from 'react-i18next';
import { useFloorMapStore } from '../store';
import { openDetailsFor } from '../details/openDetails';
import { useSceneDebugHook } from './debug/useSceneDebugHook';
import { useSceneModel } from './hooks/useSceneModel';
import { useSceneCamera } from './hooks/useSceneCamera';
import { ObjectSelection3D } from './scene/ObjectSelection3D';
import { useSceneClicks } from './hooks/useSceneClicks';
import type { FloorMapShape } from '../types';
import { useEditorUiStore } from '../editor/state/uiStore';
import { WallMesh, FloorMesh, ObjectMesh, OpeningMesh } from './scene';
import { Daylight } from './scene/Daylight';
import { NeutralReflections } from './scene/NeutralReflections';
import { Ceiling3D } from './scene/Ceiling3D';
import { Skirting3D } from './scene/Skirting3D';
import { EndPanelMeshes } from './scene/EndPanelMesh';
import { WorktopMesh } from './scene/WorktopMesh';
import { SelectedWorktopGrips } from './scene/WorktopGrips3D';
import { CameraControls, GRID_NAME } from './controls/CameraControls';
import { WalkControls } from './controls/WalkControls';
import { openingFloors } from './utils/openingFloors';
import { useSceneShapes, useSelectionSync } from './hooks/useSceneSync';
import { useObjectDrag } from './hooks/useObjectDrag';
import { usePointerFloor } from './hooks/usePointerFloor';
import { PlaceObject3D, type FloorPick } from './scene/PlaceObject3D';
import { execute } from '../editor/core/commands';
import { WallTopGrips3D, WallTopHover } from './scene/WallTopGrips3D';
import { OpeningGrips3D } from './scene/OpeningGrips3D';
import { useOpeningMove } from './hooks/useOpeningMove';
import { WallDraw3D } from './scene/WallDraw3D';
import { Measure3D } from './scene/Measure3D';
import { useBoxSelect3D } from './hooks/useBoxSelect3D';
import { OpeningPlace3D } from './scene/OpeningPlace3D';
import { openingGhost, type OpeningKind } from './utils/openingGhost';
import { planWalls } from './utils/openingFace';
import { planCeilingMM } from '../editor/geometry/wallHeight';
import { type WallMenuAt } from './WallMenu3D';
import { useWallFace } from './hooks/useWallFace';
import { getWallGeometry } from './utils/geometryBuilder';
import { faceRoomAt } from './wallFace';
import { WallShift3D } from './scene/WallShift3D';
import { WallFootLine } from './scene/WallFootLine';
import { RoomFocusGhost3D, useRoomFocusSpans } from './scene/RoomFocusGhost3D';
import { OriginalGhost3D } from '../editor/originals/OriginalGhost3D';
import { fadedFloor, look3d } from './utils/phase3d';
import { InstructionProjector, type Anchor3d } from '../editor/instructions/Instructions3D';
import { instructionLabel, useInstructionsShown } from '../editor/instructions/InstructionCallouts';
import { isHiddenOnPlan } from '../editor/planLayers';
import { shapeBounds } from '../editor/geometry/bounds';
import { worktopPhase } from '../elevation/worktops';
import { DEFAULT_WALL_HEIGHT_MM } from './utils/sceneModel';
import { SnapFaces3D } from './scene/SnapFaces3D';
import { showWalkRing, walkTo } from './controls/walkTo';
import { WalkRing } from './controls/WalkRing';

/** A finger has no hover: no ring to show where it would walk. */
const coarsePointer = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;

// Placeholder until CameraControls frames the plan; a stable reference so
// re-renders never move the camera back.
const INITIAL_CAMERA_POSITION: [number, number, number] = [0, 10000, 10000];

/** The grid lies well under the floors (y = 1) and reaches this far past the plan, mm. */
const GRID_Y = -25;
const GRID_MARGIN = 8000;

export type ViewMode = 'orbit' | 'walk';

export interface SceneContentProps {
  planId: string | null;
  /** The wall tool in hand in 3D (beslut 3 dec): a wall is drawn on the floor. */
  drawingWall?: boolean;
  /** Mät (T) is in hand: two clicks lay a measure. */
  measuring?: boolean;
  onMeasured?: () => void;
  onWallDrawn?: () => void;
  /** A free wall end's "+": the wall tool takes over from there. */
  onDrawOn?: () => void;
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


export function SceneContent({ planId, drawingWall = false, measuring = false, onMeasured, onWallDrawn, onDrawOn, placingOpening = null, onOpeningPlaced, fitRequest, mode, readOnly, placingId, onPlaced, pickRef, focusRoomId, walkRoomId, focusWallId, overlay, onMenu, onWallMenu, showCeiling, wheelScrollsPage }: SceneContentProps) {
  const { t } = useTranslation();
  const { walls, rooms, openings, objects } = useSceneShapes(planId);
  const isolated = useEditorUiStore((s) => s.isolatedGroupId);
  const focusSpans = useRoomFocusSpans();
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
  const { cancelCollapse, clickObject, openObject, menuOnObject } = useSceneClicks(onMenu);

  const selectedWall = selectedIds.length === 1 ? walls.find((w) => w.id === selectedIds[0]) ?? null : null;
  const wallFace = useWallFace(selectedWall);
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

  const { resolvedOpenings, phasing, phases, phaseOf, worktops, fixtureTops, corners, wallRenderData, bounds } = useSceneModel(planId, walls, rooms, openings, objects, shapes);
  const floorsInOpenings = useMemo(() => openingFloors(resolvedOpenings, rooms), [resolvedOpenings, rooms]);
  const selectedOpening = selectedIds.length === 1 ? resolvedOpenings.find((o) => o.id === selectedIds[0]) ?? null : null;
  const worktopIds = useEditorUiStore((s) => s.worktopDetailsIds);
  const windowMiddles = useMemo(
    () => resolvedOpenings.filter((o) => o.kind === 'window').map((o) => ({ x: (o.start.x + o.end.x) / 2, y: (o.start.y + o.end.y) / 2 })),
    [resolvedOpenings],
  );
  const { focusRoom, focusWall, walkRoom, framed, keptView, wallView, walkStart, targetRef, cut } = useSceneCamera({ planId, fitRequest, mode, isolated, walls, rooms, objects, windows: windowMiddles, bounds, corners, focusRoomId, walkRoomId, focusWallId });
  // Another drawing opened while walking has no such room: you stay where you stand instead of being moved.
  const walkKey = useRef('walk');
  if (walkRoom) walkKey.current = walkRoom.id;
  else if (!walkRoomId) walkKey.current = 'walk';
  usePointerFloor();
  useBoxSelect3D(!readOnly && mode === 'orbit' && !placingId && !placingOpening && !drawingWall && !measuring, objects, walls);
  useSceneDebugHook({ walls, rooms, resolvedOpenings, objects, worktops, cut, wallRenderData, focusWallId, phasing, phases, isolated, targetRef });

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
        <>
          <WalkControls key={walkKey.current} start={walkStart} />
          <WalkRing />
        </>
      ) : (
        <CameraControls
          bounds={framed}
          fitKey={`${planId}:${fitRequest}:${focusRoom?.id ?? ''}:${wallView ? focusWall?.id : ''}`}
          planId={planId}
          targetRef={targetRef}
          view={wallView ?? (focusRoom ? null : keptView)}
          wheelScrollsPage={wheelScrollsPage}
        />
      )}

      {/* Daylight through the windows, ceilings that close the rooms */}
      <Daylight bounds={bounds} />
      <Ceiling3D rooms={rooms} look={mode === 'walk' ? 'shown' : showCeiling ? 'fromAbove' : 'hidden'} fallbackHeightMM={bounds?.maxY ?? DEFAULT_WALL_HEIGHT_MM} />
      <Skirting3D planId={planId} />

      {/* Reflections from a neutral room; it lights nothing warm (dom 14 dec § 3) */}
      <NeutralReflections />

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
      {/* Visa bara rummet: the rest of the home is a faint line on the floor. */}
      {!isolated && <RoomFocusGhost3D planId={planId} />}

      {/* Render walls */}
      {!isolated && walls.map((wall) => (
        <WallMesh
          key={wall.id}
          wall={wall}
          renderData={wallRenderData.get(wall.id)}
          isSelected={selectedIds.includes(wall.id)}
          face={wallFace && selectedWall?.id === wall.id ? wallFace : null}
          cut={cut.has(wall.id)}
          demolish={phaseOf(wall.id) === 'demolish'}
          span={focusSpans?.get(wall.id)}
          onTopHover={readOnly || mode !== 'orbit' ? undefined : (over) => setTopHover((h) => (over ? wall.id : h === wall.id ? null : h))}
          onFaceMove={placingOpening && !readOnly ? (side, t, free) => setOpeningAt({ wallId: wall.id, side, t, free }) : undefined}
          onFaceOut={placingOpening ? () => setOpeningAt((a) => (a?.wallId === wall.id ? null : a)) : undefined}
          onClick={(side, t, adding) => {
            if (placingOpening && !readOnly) {
              placeOpening(wall, side, openingAt?.wallId === wall.id ? openingAt.t : t, openingAt?.free ?? false);
              return;
            }
            // Shift adds walls to walls; a Shift-click that misses a part lands on the wall behind and changes nothing.
            if (adding) {
              const store = useFloorMapStore.getState();
              if (store.selectedShapeIds.every((id) => store.shapes.find((x) => x.id === id)?.type === 'wall')) clickObject(wall.id, true);
              return;
            }
            selectShape(wall.id);
            useEditorUiStore.getState().setWallFace({ wallId: wall.id, side, t });
          }}
          // Dubbelklick betyder Detaljer, också på en vägg (dom 9 dec D8, rättar 2 dec): Väggdetaljer on the face and the
          // room double-clicked. "Titta närmare" in the menu still moves the view.
          onDoubleClick={(side, t) => {
            const st = useFloorMapStore.getState();
            // The stored wall: the scene's copy is not in the plan's units, and would find no room.
            const stored = st.shapes.find((x) => x.id === wall.id) ?? wall;
            const { roomId, room } = faceRoomAt(stored, side, t, st.shapes, st.currentPlanId);
            openDetailsFor(wall.id, { side, roomId: roomId ?? room?.id ?? null });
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
      {[...rooms.map((room) => ({ key: room.id, roomId: room.id, room })), ...floorsInOpenings].map(({ key, roomId, room }) => (
        <FloorMesh
          key={key}
          room={phasing ? fadedFloor(room) : room}
          isSelected={key === selectedShapeId}
          onClick={(adding) => { if (!adding) selectShape(roomId); }}
          // Walking, a click on the floor walks there (dom 15 dec § 2.1); the floor's row is in 3D and on right-click.
          onWalk={mode === 'walk' ? (x, z) => walkTo(x, z) : undefined}
          onWalkHover={mode === 'walk' && !coarsePointer ? showWalkRing : undefined}
          // In orbit a double-click opens Golvdetaljer, as on the plan.
          onDoubleClick={mode === 'walk' ? undefined : () => {
            selectShape(roomId);
            openDetailsFor(roomId);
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
            openDetailsFor(opening.id);
          }}
          onContextMenu={readOnly ? undefined : (x, y) => menuOnObject(opening.id, x, y)}
        />
      ))}

      {/* Render objects */}
      {objects.map((obj) => (
        <ObjectMesh
          key={obj.id}
          object={obj}
          worktopTopMM={fixtureTops.get(obj.id)}
          ceilingMM={bounds?.maxY ?? DEFAULT_WALL_HEIGHT_MM}
          isSelected={selectedIds.includes(obj.id)}
          look={look3d(phasing, phaseOf(obj.id))}
          ceilingHidden={mode !== 'walk' && !showCeiling}
          onPointerDown={(e) => startDrag(e, obj.id)}
          // In Gå a rug is floor: a tap on it walks there (review 15 dec).
          onClick={(adding, at) => (mode === 'walk' && obj.spec?.kind === 'rug' && !adding && at ? walkTo(at.x, at.z) : clickObject(obj.id, adding))}
          onDoubleClick={() => openObject(obj.id)}
          onContextMenu={readOnly ? undefined : (x, y) => menuOnObject(obj.id, x, y)}
        />
      ))}

      {/* A wall or opening in a copy that differs from its original: the original, dashed (Carl 16 dec). */}
      {!isolated && <OriginalGhost3D />}

      <ObjectSelection3D objects={objects} bounds={bounds} overlay={overlay} readOnly={readOnly} placingId={placingId} mode={mode} onMenu={onMenu} />

      {/* A selected wall is shaped where you see it: height, sloping or rounded top (beslut 3 dec). */}
      {drawingWall && onWallDrawn && !readOnly && mode === 'orbit' && (
        <WallDraw3D
          walls={walls}
          heightMM={planCeilingMM(shapes, planId, DEFAULT_WALL_HEIGHT_MM)}
          portal={overlay}
          onDone={onWallDrawn}
        />
      )}
      {measuring && onMeasured && mode === 'orbit' && (
        <Measure3D objects={objects} walls={walls} portal={overlay} onDone={onMeasured} />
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
        <>
          <WallTopGrips3D
            key={selectedWall.id}
            wall={selectedWall}
            walls={walls}
            portal={overlay}
            onFaceMenu={readOnly || !wallFace ? undefined : (x, y) => {
              // As a right-click on the face: the wall let go, so the colour being tried shows as it is.
              const g = getWallGeometry(selectedWall);
              const at = new THREE.Vector3(g?.centerX ?? 0, 1200, g?.centerZ ?? 0);
              useFloorMapStore.getState().setSelectedShapeIds([]);
              onWallMenu({ wallId: selectedWall.id, side: wallFace.side, t: wallFace.t, at, x, y });
            }}
          />
          {!selectedWall.locked && <WallShift3D key={`shift-${selectedWall.id}`} wall={selectedWall} walls={walls} portal={overlay} onDrawOn={onDrawOn} />}
        </>
      )}
      {hoveredWall && hoveredWall.id !== selectedWall?.id && !isolated && <WallTopHover wall={hoveredWall} portal={overlay} />}
      {worktopIds && !readOnly && !placingId && !drawingWall && mode === 'orbit' && !isolated && (
        <SelectedWorktopGrips worktops={worktops} ids={worktopIds} walls={walls} objects={objects} portal={overlay} />
      )}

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
