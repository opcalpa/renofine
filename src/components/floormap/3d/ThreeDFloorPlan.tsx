/**
 * ThreeDFloorPlan - Main 3D canvas component
 *
 * Renders the floor plan in 3D using React Three Fiber.
 * Syncs with the Zustand store for bidirectional editing.
 */

import { Suspense, useMemo, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { Environment, Grid, PerspectiveCamera } from '@react-three/drei';
import { useTranslation } from 'react-i18next';
import { Maximize2 } from 'lucide-react';
import { useFloorMapStore } from '../store';
import { WallMesh, FloorMesh, ObjectMesh, OpeningMesh } from './scene';
import { CameraControls } from './controls/CameraControls';
import { useSceneShapes, useSelectionSync } from './hooks/useSceneSync';
import { buildWallRenderData, getSceneBounds, resolveOpenings } from './utils/sceneModel';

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

// Scene content component - separated to use hooks inside Canvas
function SceneContent({ planId, fitRequest }: { planId: string | null; fitRequest: number }) {
  const { walls, rooms, openings, objects } = useSceneShapes(planId);
  const { selectedShapeId, selectShape } = useSelectionSync();

  const resolvedOpenings = useMemo(() => resolveOpenings(openings, walls), [openings, walls]);
  const wallRenderData = useMemo(
    () => buildWallRenderData(walls, rooms, resolvedOpenings),
    [walls, rooms, resolvedOpenings]
  );

  const bounds = useMemo(
    () => getSceneBounds(walls, rooms, objects.map((o) => ({ x: o.centerX, y: o.centerY }))),
    [walls, rooms, objects]
  );
  const gridCenter = bounds
    ? [(bounds.minX + bounds.maxX) / 2, -5, (bounds.minZ + bounds.maxZ) / 2] as [number, number, number]
    : [0, -5, 0] as [number, number, number];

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
      <CameraControls bounds={bounds} fitKey={`${planId}:${fitRequest}`} />

      {/* Lighting */}
      <ambientLight intensity={0.5} />
      <directionalLight
        position={[5000, 10000, 5000]}
        intensity={1}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-far={50000}
        shadow-camera-left={-10000}
        shadow-camera-right={10000}
        shadow-camera-top={10000}
        shadow-camera-bottom={-10000}
      />
      <hemisphereLight
        color="#ffffff"
        groundColor="#444444"
        intensity={0.3}
      />

      {/* Environment for reflections */}
      <Environment preset="apartment" />

      {/* Grid helper */}
      <Grid
        position={gridCenter}
        args={[50000, 50000]}
        cellSize={500}
        cellThickness={0.5}
        cellColor="#cccccc"
        sectionSize={5000}
        sectionThickness={1}
        sectionColor="#999999"
        fadeDistance={30000}
        fadeStrength={1}
        followCamera={false}
        infiniteGrid={true}
      />

      {/* Render walls */}
      {walls.map((wall) => (
        <WallMesh
          key={wall.id}
          wall={wall}
          renderData={wallRenderData.get(wall.id)}
          isSelected={wall.id === selectedShapeId}
          onClick={() => selectShape(wall.id)}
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
      {resolvedOpenings.map((opening) => (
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
          isSelected={obj.id === selectedShapeId}
          onClick={() => selectShape(obj.id)}
        />
      ))}
    </>
  );
}

export function ThreeDFloorPlan({ projectId }: ThreeDFloorPlanProps) {
  const { t } = useTranslation();
  const currentPlanId = useFloorMapStore((state) => state.currentPlanId);
  const [fitRequest, setFitRequest] = useState(0);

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
          <SceneContent planId={currentPlanId} fitRequest={fitRequest} />
        </Suspense>
      </Canvas>

      {/* 3D View toolbar overlay */}
      <div className="absolute top-4 left-4 bg-white/90 backdrop-blur-sm rounded-lg shadow-lg p-2 flex items-center gap-2 text-sm text-muted-foreground">
        <span className="font-medium">{t('floormap.3dView')}</span>
        <span className="text-xs opacity-70 hidden md:inline">{t('floormap.3dViewHelp')}</span>
        <button
          type="button"
          onClick={() => setFitRequest((n) => n + 1)}
          className="ml-1 inline-flex items-center gap-1 rounded-md border border-border bg-white px-2 py-1 text-xs font-medium text-foreground hover:bg-muted"
        >
          <Maximize2 className="h-3.5 w-3.5" />
          {t('floormap.3dResetView')}
        </button>
      </div>
    </div>
  );
}

export default ThreeDFloorPlan;
