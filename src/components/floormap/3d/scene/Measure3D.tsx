/**
 * Mät (T) in 3D (beslut linjalen 10 dec, steg 2; Carl 11 dec: "mäta-knappen tar mig ur 3D"). Click two points and the
 * distance stands between them; the measures stay while the tool is in hand and go when it is put down. A point holds to
 * a thing's corner or the middle of an edge, or a wall's end or middle at the floor or the top (utils/measureSnap);
 * Cmd measures freely on the surface under the pointer, Shift keeps the measure one way (across, along or up).
 * Esc as in every drawing tool: a started measure first, then the measures, then the tool. Draws nothing in the plan.
 */
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { Html, Line } from '@react-three/drei';
import type { FloorMapShape } from '../../types';
import type { SceneObject } from '../utils/sceneObjects';
import { modelHit } from '../controls/CameraControls';
import { sceneGesture, swallowClick, CLICK_SLOP_PX } from './clickSlop';
import { alongOneWay, distanceMM, measurePoints, nearestPoint } from '../utils/measureSnap';
import type { P3 } from '../utils/boxSelect';

const INK = '#2563eb';
const Z_RANGE = [15, 5];

interface Props {
  objects: SceneObject[];
  walls: FloorMapShape[];
  portal: React.MutableRefObject<HTMLElement>;
  onDone: () => void;
}

interface Aim {
  at: P3;
  held: boolean;
}

export function Measure3D({ objects, walls, portal, onDone }: Props) {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const [aim, setAim] = useState<Aim | null>(null);
  const [start, setStart] = useState<P3 | null>(null);
  const [laid, setLaid] = useState<{ from: P3; to: P3 }[]>([]);
  const state = useRef({ start, laid, aim });
  state.current = { start, laid, aim };
  const points = useRef<P3[]>([]);
  points.current = measurePoints(objects, walls);

  useEffect(() => {
    const el = gl.domElement;
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const project = (p: P3) => {
      const r = el.getBoundingClientRect();
      const v = new THREE.Vector3(p.x, p.y, p.z);
      const behind = v.clone().applyMatrix4(camera.matrixWorldInverse).z >= 0;
      v.project(camera);
      return { x: ((v.x + 1) / 2) * r.width, y: ((1 - v.y) / 2) * r.height, behind };
    };
    // A point behind a thing (a cabinet's back corner seen through its front) is not held to.
    const probe = new THREE.Raycaster();
    const seen = (p: P3) => {
      const to = new THREE.Vector3(p.x, p.y, p.z);
      const dir = to.clone().sub(camera.position);
      const far = dir.length();
      probe.set(camera.position, dir.normalize());
      const hit = modelHit(probe, scene);
      return !hit || hit.distance >= far - 5;
    };
    const aimAt = (e: PointerEvent): Aim | null => {
      const r = el.getBoundingClientRect();
      const px = { x: e.clientX - r.left, y: e.clientY - r.top };
      const free = e.metaKey || e.ctrlKey;
      const held = free ? null : nearestPoint(points.current, px, project, seen);
      let at: P3 | null = held;
      if (!at) {
        ndc.set((px.x / r.width) * 2 - 1, -(px.y / r.height) * 2 + 1);
        raycaster.setFromCamera(ndc, camera);
        const hit = modelHit(raycaster, scene)?.point ?? raycaster.ray.intersectPlane(floor, new THREE.Vector3());
        at = hit ? { x: hit.x, y: hit.y, z: hit.z } : null;
      }
      if (!at) return null;
      const s = state.current.start;
      if (s && e.shiftKey) at = alongOneWay(s, at);
      return { at, held: !!held };
    };
    const onMove = (e: PointerEvent) => setAim(aimAt(e));
    let down: { x: number; y: number } | null = null;
    // Only a press on the scene itself (not the rail or a row over it) sets a point.
    const onDown = (e: PointerEvent) => {
      down = e.button === 0 && e.target === el ? { x: e.clientX, y: e.clientY } : null;
    };
    // A click, not a turn of the camera.
    const onUp = (e: PointerEvent) => {
      if (e.button !== 0 || !down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > CLICK_SLOP_PX) return;
      down = null;
      const a = aimAt(e);
      if (!a) return;
      swallowClick();
      const s = state.current.start;
      if (!s) {
        setStart(a.at);
        return;
      }
      if (distanceMM(s, a.at) >= 1) setLaid((l) => [...l, { from: s, to: a.at }]);
      setStart(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA'].includes(target.tagName)) return;
      e.stopPropagation();
      if (state.current.start) setStart(null);
      else if (state.current.laid.length) setLaid([]);
      else onDone();
    };
    sceneGesture.placing = true;
    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('keydown', onKey, true);
    el.style.cursor = 'crosshair';
    return () => {
      sceneGesture.placing = false;
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('pointerup', onUp, true);
      window.removeEventListener('keydown', onKey, true);
      el.style.cursor = '';
    };
  }, [camera, gl, scene, onDone]);

  const live = start && aim ? { from: start, to: aim.at } : null;
  return (
    <>
      {aim && (
        <Html position={[aim.at.x, aim.at.y, aim.at.z]} portal={portal} zIndexRange={Z_RANGE} pointerEvents="none">
          <div
            data-testid="3d-measure-target"
            className={`pointer-events-none h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border ${aim.held ? 'border-white bg-blue-600' : 'border-blue-600 bg-white'}`}
          />
        </Html>
      )}
      {[...laid, ...(live ? [live] : [])].map((m, i) => (
        <group key={i}>
          <Line points={[[m.from.x, m.from.y, m.from.z], [m.to.x, m.to.y, m.to.z]]} color={INK} lineWidth={2} depthTest={false} raycast={() => null} />
          <Html position={[(m.from.x + m.to.x) / 2, (m.from.y + m.to.y) / 2, (m.from.z + m.to.z) / 2]} portal={portal} zIndexRange={Z_RANGE} pointerEvents="none">
            <div data-testid="3d-measure-length" className="pointer-events-none -translate-x-1/2 -translate-y-1/2 whitespace-nowrap bg-white/90 px-1 text-[11px] leading-4 tabular-nums text-blue-600">
              {distanceMM(m.from, m.to).toLocaleString('sv-SE')} mm
            </div>
          </Html>
        </group>
      ))}
    </>
  );
}
