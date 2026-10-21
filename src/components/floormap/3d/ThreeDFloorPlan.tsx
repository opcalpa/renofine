/**
 * ThreeDFloorPlan - Main 3D canvas component
 *
 * Renders the floor plan in 3D using React Three Fiber.
 * Syncs with the Zustand store for bidirectional editing.
 */

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useThree } from '@react-three/fiber';
import { Environment, Grid, PerspectiveCamera } from '@react-three/drei';
import { useTranslation } from 'react-i18next';
import { ArrowLeftRight, Footprints, Maximize2, Orbit } from 'lucide-react';
import { useFloorMapStore } from '../store';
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
import { useInvertDrag } from './hooks/useInvertDrag';
import { buildWallRenderData, DEFAULT_WALL_HEIGHT_MM, getSceneBounds, resolveOpenings, walkStartPoint } from './utils/sceneModel';

interface ThreeDFloorPlanProps {
  projectId: string;
}

// Placeholder until CameraControls frames the plan; a stable reference so
// re-renders never move the camera back.
const INITIAL_CAMERA_POSITION: [number, number, number] = [0, 10000, 10000];

// Loading fallback component
function LoadingFallback() {
  return (
    <mesh>
      <boxGeometry args={[500, 500, 500]} />
      <meshBasicMaterial color="#cccccc" wireframe />
    </mesh>
  );
}

/** The grid lies well under the floors (y = 1) and reaches this far past the plan, mm. */
const GRID_Y = -25;
const GRID_MARGIN = 8000;

// Scene content component - separated to use hooks inside Canvas
type ViewMode = 'orbit' | 'walk';

function SceneContent({ planId, fitRequest, mode }: { planId: string | null; fitRequest: number; mode: ViewMode }) {
  const { walls, rooms, openings, objects } = useSceneShapes(planId);
  const { selectedShapeId, selectShape } = useSelectionSync();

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
  // Where the orbit camera looks; walk mode stands you there.
  const targetRef = useRef(new THREE.Vector3());
  // eslint-disable-next-line react-hooks/exhaustive-deps -- read once per switch into walk mode
  const walkStart = useMemo(() => {
    const p = walkStartPoint({ x: targetRef.current.x, y: targetRef.current.z }, rooms);
    return p ? { x: p.x, z: p.y } : { x: targetRef.current.x, z: targetRef.current.z };
  }, [mode]);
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
      selected: () => useFloorMapStore.getState().selectedShapeId,
      /** Where an object's top centre is on the canvas, px. */
      screenOf: (id: string) => {
        const o = objects.find((x) => x.id === id);
        if (!o) return null;
        const v = new THREE.Vector3(o.centerX, o.bottom + o.height, o.centerY).project(camera);
        return { x: ((v.x + 1) / 2) * size.width, y: ((1 - v.y) / 2) * size.height };
      },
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
        <WalkControls start={walkStart} />
      ) : (
        <CameraControls bounds={bounds} fitKey={`${planId}:${fitRequest}`} targetRef={targetRef} />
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
    </>
  );
}

export function ThreeDFloorPlan({ projectId }: ThreeDFloorPlanProps) {
  const { t } = useTranslation();
  const currentPlanId = useFloorMapStore((state) => state.currentPlanId);
  const [fitRequest, setFitRequest] = useState(0);
  const [mode, setMode] = useState<ViewMode>('orbit');
  const invertDrag = useInvertDrag((s) => s.inverted);
  const toggleInvertDrag = useInvertDrag((s) => s.toggle);

  return (
    <div className="w-full h-full bg-gradient-to-b from-sky-100 to-sky-50">
      <Canvas
        shadows
        gl={{
          antialias: true,
          preserveDrawingBuffer: true,
          powerPreference: 'high-performance',
        }}
        onPointerMissed={() => {
          // Deselect on background click
          useFloorMapStore.getState().setSelectedShapeId(null);
        }}
      >
        <Suspense fallback={<LoadingFallback />}>
          <SceneContent planId={currentPlanId} fitRequest={fitRequest} mode={mode} />
        </Suspense>
      </Canvas>

      <SurfaceInspector3D />

      {/* 3D View toolbar overlay */}
      <div className="absolute top-4 left-4 bg-white/90 backdrop-blur-sm rounded-lg shadow-lg p-2 flex items-center gap-2 text-sm text-muted-foreground">
        <span className="font-medium">{t('floormap.3dView')}</span>
        <span className="text-xs opacity-70 hidden md:inline">
          {mode === 'walk' ? t('floormap.3dWalkHelp') : t('floormap.3dViewHelp')}
        </span>
        <button
          type="button"
          data-testid="3d-mode-toggle"
          onClick={() => setMode((m) => (m === 'walk' ? 'orbit' : 'walk'))}
          className="ml-1 inline-flex items-center gap-1 rounded-md border border-border bg-white px-2 py-1 text-xs font-medium text-foreground hover:bg-muted"
        >
          {mode === 'walk' ? <Orbit className="h-3.5 w-3.5" /> : <Footprints className="h-3.5 w-3.5" />}
          {mode === 'walk' ? t('floormap.3dOrbit') : t('floormap.3dWalk')}
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('orbit');
            setFitRequest((n) => n + 1);
          }}
          className="ml-1 inline-flex items-center gap-1 rounded-md border border-border bg-white px-2 py-1 text-xs font-medium text-foreground hover:bg-muted"
        >
          <Maximize2 className="h-3.5 w-3.5" />
          {t('floormap.3dResetView')}
        </button>
        <button
          type="button"
          data-testid="3d-invert-drag"
          aria-pressed={invertDrag}
          title={t('floormap.3dInvertDragHint')}
          onClick={toggleInvertDrag}
          className={`ml-1 inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium hover:bg-muted ${
            invertDrag ? 'border-foreground/40 bg-muted text-foreground' : 'border-border bg-white text-foreground'
          }`}
        >
          <ArrowLeftRight className="h-3.5 w-3.5" />
          {t('floormap.3dInvertDrag')}
        </button>
      </div>
    </div>
  );
}

export default ThreeDFloorPlan;
