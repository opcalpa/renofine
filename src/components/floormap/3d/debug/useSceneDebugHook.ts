/**
 * Dev-only: what the 3D scene drew, for e2e (a screenshot cannot say which wall is cut). What is stored comes from the
 * shared `storeReaders`, the same the plan's handle has; this adds only what the scene itself made of it.
 */
import { useEffect } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import type { FloorMapShape } from '../../types';
import { storeReaders } from '../../editor/debug/storeReaders';
import { execute } from '../../editor/core/commands';
import type { Phase } from '../../editor/phase';
import { furnitureSolids, furnitureSpecWith } from '../../objectLibrary/grammar/furnitureRules';
import { isStairSpec, stairLayout, stairRail, stairSolids } from '../../objectLibrary/grammar/stairRules';
import { gripPoints, turnPoint } from '../utils/objectGrips';
import { look3d } from '../utils/phase3d';
import type { SceneObject } from '../utils/sceneObjects';
import type { ResolvedOpening, WallRenderData } from '../utils/sceneModel';
import type { SceneWorktop } from '../utils/sceneWorktops';

export interface SceneDebugInput {
  walls: FloorMapShape[];
  rooms: FloorMapShape[];
  resolvedOpenings: ResolvedOpening[];
  objects: SceneObject[];
  worktops: SceneWorktop[];
  cut: Set<string>;
  wallRenderData: Map<string, WallRenderData>;
  focusWallId: string | null;
  phasing: boolean;
  phases: Map<string, Phase>;
  isolated: string | null;
  targetRef: { current: THREE.Vector3 };
}

export function useSceneDebugHook({ walls, rooms, resolvedOpenings, objects, worktops, cut, wallRenderData, focusWallId, phasing, phases, isolated, targetRef }: SceneDebugInput): void {
  const camera = useThree((st) => st.camera);
  const size = useThree((st) => st.size);
  const controls = useThree((st) => st.controls);
  const scene = useThree((st) => st.scene);
useEffect(() => {
  if (!import.meta.env.DEV) return;
  const w = window as unknown as { __rf3dScene?: unknown };
  w.__rf3dScene = {
    ...storeReaders,
    /** The plan's commands, as `__rfEditorDebug.execute`: a test changes a thing in place while 3D is open. */
    execute,
    /** Walls drawn as bodies: none in the möbelvy, where the walls kept are lines on the floor. */
    wallBodies: () => (isolated ? 0 : walls.length),
    /** An opening as 3D cuts and draws it: its bottom and top, and the top of an överljus over it. */
    openingOf: (id: string) => {
      const o = resolvedOpenings.find((x) => x.id === id);
      return o ? { bottom: Math.round(o.bottom), top: Math.round(o.top), transomTop: o.transom ? Math.round(o.transom.top) : null } : null;
    },
    counts: () => ({ walls: walls.length, rooms: rooms.length, openings: resolvedOpenings.length, objects: objects.length, worktops: worktops.length }),
    worktops: () => worktops.map((w) => ({ ids: w.ids, length: Math.round(w.length), depth: Math.round(w.depth), thickness: w.thickness, bottom: w.bottom, color: w.color })),
    /** Fasning as 3D draws it: each wall's, opening's and object's look ('plain' | 'muted' | 'demolish'). */
    looks: () => Object.fromEntries([...walls, ...objects, ...resolvedOpenings].map((s) => [s.id, look3d(phasing, phases.get(s.id) ?? 'existing')])),
    cut: () => [...cut],
    /** Rounded corners as drawn: each wall's half of a bend and how many points its face arc has. */
    bends: () => [...wallRenderData].flatMap(([id, d]) => (d.bends ?? []).map((b) => ({ wallId: id, end: b.end, points: b.front.length, along: Math.round(b.along) }))),
    camera: () => camera.position.toArray(),
    /** The way the camera looks (unit vector): Gå turns it, a drag on a selected object must not. */
    cameraDir: () => camera.getWorldDirection(new THREE.Vector3()).toArray(),
    /** Where the orbit camera looks (mm). */
    target: () => targetRef.current.toArray(),
    /** Stand the camera somewhere and look at a point (mm), as a hand in the room would (a mirror seen at eye height). */
    lookFrom: (from: [number, number, number], at: [number, number, number]) => {
      camera.position.set(...from);
      targetRef.current.set(...at);
      const orbit = controls as unknown as { target?: THREE.Vector3; update?: () => void } | null;
      orbit?.target?.set(...at);
      orbit?.update?.();
      camera.lookAt(...at);
      camera.updateMatrixWorld();
    },
    /** Vägg → 3D: the wall the camera was stood in front of. */
    focusWall: () => focusWallId,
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
    /** The space an object's meshes really fill on the screen, mm, scale and all: `sizeOf` is only what was asked for. */
    drawnOf: (id: string) => {
      const box = new THREE.Box3();
      scene.updateMatrixWorld(true);
      scene.traverse((node) => { if (node.userData.objectId === id) box.expandByObject(node); });
      if (box.isEmpty()) return null;
      const s = box.getSize(new THREE.Vector3());
      return { x: Math.round(s.x), y: Math.round(s.y), z: Math.round(s.z) };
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
      const blocks = o.spec && !(o.plinthMM ?? 0) && !(o.legsMM ?? 0) ? furnitureSolids(furnitureSpecWith(o.spec, o.grammarCtx ?? {}), { w: o.width, d: o.depth, h: o.height }, o.grammarCtx?.round, o.grammarCtx?.sofa, o.grammarCtx?.tableBase) : null;
      const big = blocks?.reduce((a, b) => (b.w * b.d * b.h > a.w * a.d * a.h ? b : a));
      const r = big ? big.y + big.d - o.depth / 2 + 5 : o.depth / 2 + 5;
      const side = big ? big.x + big.w / 2 - o.width / 2 : 0;
      const up = big ? big.z + big.h / 2 : o.height / 2;
      const v = new THREE.Vector3(o.centerX + Math.sin(th) * r + Math.cos(th) * side, o.bottom + up, o.centerY + Math.cos(th) * r - Math.sin(th) * side).project(camera);
      return { x: ((v.x + 1) / 2) * size.width, y: ((1 - v.y) / 2) * size.height };
    },
  };
  return () => { delete w.__rf3dScene; };
}, [walls, rooms, resolvedOpenings, objects, worktops, cut, camera, size, wallRenderData, focusWallId, phasing, phases, isolated, targetRef, controls, scene]);
}
