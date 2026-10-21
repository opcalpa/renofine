/**
 * ThreeDFloorPlan - Main 3D canvas component
 *
 * Renders the floor plan in 3D using React Three Fiber.
 * Syncs with the Zustand store for bidirectional editing.
 */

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
import { CeilingMesh } from './scene/CeilingMesh';
import { EndPanelMeshes } from './scene/EndPanelMesh';
import { WorktopMesh } from './scene/WorktopMesh';
import { sceneWorktops } from './utils/sceneWorktops';
import { CameraControls, GRID_NAME } from './controls/CameraControls';
import { WalkControls } from './controls/WalkControls';
import { SurfaceInspector3D } from './SurfaceInspector3D';
import { useSceneShapes, useSelectionSync } from './hooks/useSceneSync';
import { useCutaway } from './hooks/useCutaway';
import { useObjectDrag } from './hooks/useObjectDrag';
import { PlaceObject3D, placeAt, type FloorPick } from './scene/PlaceObject3D';
import { clickSwallowed } from './scene/clickSlop';
import { ThreeDToolbar } from './ThreeDToolbar';
import { redo, undo } from '../editor/core/executor';
import { buildWallRenderData, DEFAULT_WALL_HEIGHT_MM, getSceneBounds, resolveOpenings, walkStartPoint } from './utils/sceneModel';

interface ThreeDFloorPlanProps {
  projectId: string;
  /** Read-only or a phone: look, never change (the phone reviews, the computer draws). */
  isReadOnly?: boolean;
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
}

function SceneContent({ planId, fitRequest, mode, readOnly, placingId, onPlaced, pickRef, focusRoomId, walkRoomId }: SceneContentProps) {
  const { walls, rooms, openings, objects } = useSceneShapes(planId);
  const { selectedShapeId, selectShape } = useSelectionSync();
  const startDrag = useObjectDrag(readOnly);

  const resolvedOpenings = useMemo(() => resolveOpenings(openings, walls), [openings, walls]);
  const worktops = useMemo(() => sceneWorktops(objects), [objects]);
  const worktopIds = useEditorUiStore((s) => s.worktopDetailsIds);
  const wallRenderData = useMemo(
    () => buildWallRenderData(walls, rooms, resolvedOpenings),
    [walls, rooms, resolvedOpenings]
  );

  const bounds = useMemo(
    () => getSceneBounds(walls, rooms, objects.map((o) => ({ x: o.centerX, y: o.centerY }))),
    [walls, rooms, objects]
  );
  const focusRoom = focusRoomId ? rooms.find((r) => r.id === focusRoomId) : undefined;
  // Framed on a room: its own box on the floor, the plan's wall height.
  const framed = focusRoom && bounds ? { ...bounds, ...roomBox(focusRoom) } : bounds;
  const walkRoom = walkRoomId ? rooms.find((r) => r.id === walkRoomId) : undefined;
  // Where the orbit camera looks; walk mode stands you there (or in the room asked for).
  const targetRef = useRef(new THREE.Vector3());
  // eslint-disable-next-line react-hooks/exhaustive-deps -- read once per switch into walk mode
  const walkStart = useMemo(() => {
    const p = walkStartPoint({ x: targetRef.current.x, y: targetRef.current.z }, walkRoom ? [walkRoom] : rooms);
    return p ? { x: p.x, z: p.y } : { x: targetRef.current.x, z: targetRef.current.z };
  }, [mode, walkRoom?.id]);
  // Walls between the orbit camera and its target are drawn cut down.
  const cut = useCutaway(walls, rooms, targetRef, mode === 'orbit');

  // Dev-only: what the scene drew, for e2e (a screenshot cannot say which wall is cut).
  const camera = useThree((st) => st.camera);
  const size = useThree((st) => st.size);
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const w = window as unknown as { __rf3dScene?: unknown };
    w.__rf3dScene = {
      counts: () => ({ walls: walls.length, rooms: rooms.length, openings: resolvedOpenings.length, objects: objects.length, worktops: worktops.length }),
      worktops: () => worktops.map((w) => ({ ids: w.ids, length: Math.round(w.length), depth: Math.round(w.depth), thickness: w.thickness, bottom: w.bottom, color: w.color })),
      cut: () => [...cut],
      camera: () => camera.position.toArray(),
      /** Where the orbit camera looks (mm). */
      target: () => targetRef.current.toArray(),
      selected: () => useFloorMapStore.getState().selectedShapeId,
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
        const r = o.depth / 2 + 5;
        const v = new THREE.Vector3(o.centerX + Math.sin(th) * r, o.bottom + o.height / 2, o.centerY + Math.cos(th) * r).project(camera);
        return { x: ((v.x + 1) / 2) * size.width, y: ((1 - v.y) / 2) * size.height };
      },
    };
    return () => { delete w.__rf3dScene; };
  }, [walls, rooms, resolvedOpenings, objects, worktops, cut, camera, size]);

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
        <CameraControls bounds={framed} fitKey={`${planId}:${fitRequest}:${focusRoom?.id ?? ''}`} targetRef={targetRef} />
      )}

      {/* Daylight through the windows, ceilings that close the rooms */}
      <Daylight bounds={bounds} />
      {rooms.map((room) => (
        <CeilingMesh key={`ceiling-${room.id}`} room={room} heightMM={bounds?.maxY ?? DEFAULT_WALL_HEIGHT_MM} />
      ))}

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

      {/* Render walls */}
      {walls.map((wall) => (
        <WallMesh
          key={wall.id}
          wall={wall}
          renderData={wallRenderData.get(wall.id)}
          isSelected={wall.id === selectedShapeId}
          cut={cut.has(wall.id)}
          onClick={() => selectShape(wall.id)}
          onDoubleClick={() => {
            selectShape(wall.id);
            useEditorUiStore.getState().setWallDetailsId(wall.id);
          }}
        />
      ))}

      {/* Render floors */}
      {rooms.map((room) => (
        <FloorMesh
          key={room.id}
          room={room}
          isSelected={room.id === selectedShapeId}
          onClick={() => selectShape(room.id)}
        />
      ))}

      {/* Render doors and windows */}
      {resolvedOpenings.filter((o) => !(o.wallId && cut.has(o.wallId))).map((opening) => (
        <OpeningMesh
          key={opening.id}
          opening={opening}
          isSelected={opening.id === selectedShapeId}
          onClick={() => selectShape(opening.id)}
        />
      ))}

      {/* Render objects */}
      {objects.map((obj) => (
        <ObjectMesh
          key={obj.id}
          object={obj}
          ceilingMM={bounds?.maxY ?? DEFAULT_WALL_HEIGHT_MM}
          isSelected={obj.id === selectedShapeId}
          onPointerDown={(e) => startDrag(e, obj.id)}
          onClick={() => {
            selectShape(obj.id);
            useEditorUiStore.getState().setWorktopDetailsIds(null);
          }}
          onDoubleClick={() => {
            selectShape(obj.id);
            useEditorUiStore.getState().setObjectDetailsId(obj.id);
          }}
        />
      ))}

      {/* Täcksidor on the free ends of the kitchen runs, as the wall view draws them */}
      <EndPanelMeshes objects={objects} planId={planId} />

      {/* One worktop over each run of base units; a click opens Bänkskivedetaljer */}
      {worktops.map((w) => (
        <WorktopMesh
          key={w.ids.join('|')}
          worktop={w}
          isSelected={!!worktopIds && w.groupIds.some((id) => worktopIds.includes(id))}
          onClick={() => {
            selectShape(null);
            useEditorUiStore.getState().setWorktopDetailsIds(w.groupIds);
          }}
        />
      ))}

      {!readOnly && <PlaceObject3D definitionId={placingId} onPlaced={onPlaced} pickRef={pickRef} />}
    </>
  );
}

/** A room polygon's box on the floor (mm). */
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

export function ThreeDFloorPlan({ isReadOnly = false }: ThreeDFloorPlanProps) {
  const { t } = useTranslation();
  const currentPlanId = useFloorMapStore((state) => state.currentPlanId);
  const [fitRequest, setFitRequest] = useState(0);
  const [mode, setMode] = useState<ViewMode>('orbit');
  const [ready, setReady] = useState(false);
  const [placingId, setPlacingId] = useState<string | null>(null);
  // The room menu's requests, taken once: the store is cleared, so the next 3D opens as usual.
  const focusRequest = useEditorUiStore((s) => s.focusRoomId);
  const walkRequest = useEditorUiStore((s) => s.walkRoomId);
  const [focusRoomId, setFocusRoomId] = useState<string | null>(null);
  const [walkRoomId, setWalkRoomId] = useState<string | null>(null);
  useEffect(() => {
    if (!focusRequest) return;
    setMode('orbit');
    setWalkRoomId(null);
    setFocusRoomId(focusRequest);
    useEditorUiStore.getState().setFocusRoomId(null);
  }, [focusRequest]);
  useEffect(() => {
    if (!walkRequest) return;
    setWalkRoomId(walkRequest);
    setMode('walk');
    useEditorUiStore.getState().setWalkRoomId(null);
  }, [walkRequest]);
  const pickRef = useRef<FloorPick | null>(null);
  const onReady = useCallback(() => setReady(true), []);
  const onPlaced = useCallback(() => setPlacingId(null), []);

  // The plan's keys for the history, and Esc to put the object back on the shelf.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)) return;
      if (e.key === 'Escape') {
        setPlacingId(null);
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
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isReadOnly]);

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
        const world = pickRef.current?.(e.clientX, e.clientY);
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
            fitRequest={fitRequest}
            mode={mode}
            readOnly={isReadOnly}
            placingId={placingId}
            onPlaced={onPlaced}
            pickRef={pickRef}
            focusRoomId={focusRoomId}
            walkRoomId={walkRoomId}
          />
          <SceneReady onReady={onReady} />
        </Suspense>
      </Canvas>

      {!ready && (
        <div data-testid="3d-loading" className="absolute inset-0 flex items-center justify-center bg-gradient-to-b from-sky-100 to-sky-50">
          <div className="text-center">
            <Loader2 className="w-12 h-12 mx-auto mb-4 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">{t('floormap.3dBuilding')}</p>
          </div>
        </div>
      )}

      <SurfaceInspector3D />

      <ThreeDToolbar
        mode={mode}
        onToggleMode={() => {
          setWalkRoomId(null);
          setMode((m) => (m === 'walk' ? 'orbit' : 'walk'));
        }}
        onResetView={() => {
          setFocusRoomId(null);
          setWalkRoomId(null);
          setMode('orbit');
          setFitRequest((n) => n + 1);
        }}
        readOnly={isReadOnly}
        placingId={placingId}
        onPlace={setPlacingId}
      />
    </div>
  );
}

export default ThreeDFloorPlan;
