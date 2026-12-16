/**
 * Where the 3D camera stands and looks: what it opens on (where it stood last, the plan's view, a room or a wall
 * asked for), where walking starts, and which walls are cut down because they stand in the way. It also keeps the
 * camera when 3D closes and tells the plan's tools where it looks.
 */
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { useFloorMapStore } from '../../store';
import type { FloorMapShape, PolygonCoordinates } from '../../types';
import { registerLookAt } from '../../editor/viewJump';
import { keepCamera, keptCamera, onScreenPart, planOnScreenMM } from '../controls/cameraMemory';
import { useCutaway } from './useCutaway';
import { registerViewDir } from '../utils/nudge3d';
import { withBendPartners } from '../utils/cutaway';
import { wallFacingView, wallsBetween } from '../utils/wallView';
import { DEFAULT_WALL_HEIGHT_MM, largestRoom, walkRoomOf, walkStartView, WALK_MIN_SIGHT_MM } from '../utils/sceneModel';
import type { SceneObject } from '../utils/sceneObjects';
import type { SceneModel } from './useSceneModel';

export interface SceneCameraInput {
  planId: string | null;
  fitRequest: number;
  mode: 'orbit' | 'walk';
  isolated: string | null;
  walls: FloorMapShape[];
  rooms: FloorMapShape[];
  objects: SceneObject[];
  /** The windows' middles, mm: walk mode faces the end of the room that has one. */
  windows?: { x: number; y: number }[];
  bounds: SceneModel['bounds'];
  corners: SceneModel['corners'];
  focusRoomId: string | null;
  walkRoomId: string | null;
  focusWallId: string | null;
}

export function useSceneCamera({ planId, fitRequest, mode, isolated, walls, rooms, objects, windows = [], bounds, corners, focusRoomId, walkRoomId, focusWallId }: SceneCameraInput) {
  const focusRoom = focusRoomId ? rooms.find((r) => r.id === focusRoomId) : undefined;
  // Opening 3D (cameraMemory): where it stood last, else what the plan showed. Read once; "Återställ vy" frames it all.
  const opening = useMemo(() => {
    const st = useFloorMapStore.getState();
    return { planId, selected: st.selectedShapeIds, plan: st.viewState, ppm: st.scaleSettings.pixelsPerMm || 0.1, fit: fitRequest, isolated: !!isolated };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- what the plan showed when 3D opened
  }, []);
  // Another drawing opened since: what the plan showed then says nothing about it.
  const samePlan = !opening.planId || opening.planId === planId;
  const fromOpening = samePlan && !opening.isolated && fitRequest === opening.fit;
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
  // Read once per switch into walk mode.
  const walkStart = useMemo(() => {
    const things = objects.map((o) => ({ id: o.id, x: o.centerX, y: o.centerY }));
    const target = { x: targetRef.current.x, y: targetRef.current.z };
    // A room asked for (the link's, the menu's, the selection's) is kept; otherwise the first room, and when it has no
    // free sight of three metres the largest room instead (dom 15 dec § 2.4).
    const asked = walkRoom ?? walkRoomOf(useFloorMapStore.getState().selectedShapeIds, rooms, things, false);
    const room = asked ?? walkRoomOf([], rooms, things);
    let v = walkStartView(target, room ? [room] : rooms, windows, objects);
    const big = !asked && v && v.sight < WALK_MIN_SIGHT_MM ? largestRoom(rooms) : null;
    if (big && big.id !== room?.id) {
      const w = walkStartView(target, [big], windows, objects);
      if (w && w.sight > (v?.sight ?? 0)) v = w;
    }
    return v ? { x: v.at.x, z: v.at.y, facing: { x: v.facing.x, z: v.facing.y } } : { x: targetRef.current.x, z: targetRef.current.z };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read once per switch into walk mode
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
  return { focusRoom, focusWall, walkRoom, framed, keptView, wallView, walkStart, targetRef, cut };
}

/** A room polygon's box on the floor (mm). */
function roomBox(room: FloorMapShape): { minX: number; maxX: number; minZ: number; maxZ: number } {
  const pts = (room.coordinates as PolygonCoordinates).points;
  const xs = pts.map((p) => p.x), zs = pts.map((p) => p.y);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
}
