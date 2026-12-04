/**
 * The wall tool in 3D (omdömesmodellen 3 dec, Carl: kör): a wall is drawn on the floor, with the home's directions.
 *
 * - It starts on a wall's face, end or corner when the pointer is near one, otherwise on the 50 mm grid.
 * - The direction locks along or square to the nearest wall; the length steps by 50 mm, or is typed (Enter).
 * - The wall it will be stands dashed before the click, with its length beside it.
 * - The new wall gets the room's height and stands selected; the next wall starts at its end, as on the plan, until
 *   Esc (dom 3 dec § 1.4). Started from a free end's "+", the walls take that wall's thickness.
 *
 * Esc lets go of a typed number, then keeps the walls drawn and goes back to Markera; a start nobody drew from yet is
 * let go first (Esc gör en sak i alla ritverktyg). Walls are kept in plan units;
 * the scene is in mm, so points go to the command times pixelsPerMm.
 */

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { Html, Line } from '@react-three/drei';
import type { FloorMapShape } from '../../types';
import { useFloorMapStore } from '../../store';
import { useEditorUiStore } from '../../editor/state/uiStore';
import { execute } from '../../editor/core/commands';
import { worldPerMm } from '../../editor/core/units';
import { getAdminDefaults } from '../../canvas/constants';
import { sceneGesture, swallowClick } from './clickSlop';
import { endAt, startAt, wallLines, type P, type Start } from '../utils/wallDraw';

/** Shorter than this is no wall, mm. */
const MIN_WALL_MM = 100;
const INK = '#2563eb';
const Z_RANGE = [15, 5];

interface Props {
  walls: FloorMapShape[];
  /** Height of the room the wall is drawn in (the plan's ceiling), mm. */
  heightMM: number;
  portal: React.MutableRefObject<HTMLElement>;
  /** The tool is done: Esc with nothing started, or a wall drawn. */
  onDone: () => void;
}

export function WallDraw3D({ walls, heightMM, portal, onDone }: Props) {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const [pointer, setPointer] = useState<P | null>(null);
  // From a free end's "+": the wall starts there, in its directions and thickness (the plan's wallStartAt).
  const [from] = useState(() => {
    const at = useEditorUiStore.getState().wallStartAt;
    if (!at) return null;
    useEditorUiStore.getState().setWallStartAt(null);
    const ppm = worldPerMm();
    const p = { x: at.x / ppm, z: at.y / ppm };
    return { start: startAt(p, wallLines(walls)), thicknessMM: at.thicknessMM };
  });
  const [start, setStart] = useState<Start | null>(from?.start ?? null);
  const drawn = useRef(0);
  const [typed, setTyped] = useState('');
  const state = useRef({ start, typed, pointer });
  state.current = { start, typed, pointer };
  const lineSet = useRef(wallLines(walls));
  lineSet.current = wallLines(walls);

  useEffect(() => {
    const el = gl.domElement;
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hit = new THREE.Vector3();
    const floorAt = (e: PointerEvent): P | null => {
      const r = el.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const h = raycaster.ray.intersectPlane(floor, hit);
      return h ? { x: h.x, z: h.z } : null;
    };
    const draw = (a: P, b: P) => {
      const ppm = worldPerMm();
      const before = new Set(useFloorMapStore.getState().shapes.map((s) => s.id));
      execute('wall.draw', {
        points: [{ x: a.x * ppm, y: a.z * ppm }, { x: b.x * ppm, y: b.z * ppm }],
        thicknessMM: from?.thicknessMM ?? getAdminDefaults().wallThicknessMM,
        heightMM,
      });
      const made = useFloorMapStore.getState().shapes.find((s) => s.type === 'wall' && !before.has(s.id));
      if (made) useFloorMapStore.getState().setSelectedShapeIds([made.id]);
      drawn.current++;
      // The next wall starts where this one ended, along it or square to it.
      const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const u = { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
      setStart({ at: b, dirs: [u, { x: -u.z, z: u.x }] });
      setTyped('');
    };
    const onMove = (e: PointerEvent) => setPointer(floorAt(e));
    let down: { x: number; y: number } | null = null;
    // Only a press on the scene itself (not the rail, a menu or a grip over it) starts or ends a wall.
    const onDown = (e: PointerEvent) => {
      down = e.button === 0 && e.target === el ? { x: e.clientX, y: e.clientY } : null;
    };
    // A click (not a turn of the camera) sets the start, the next one the end.
    const onUp = (e: PointerEvent) => {
      if (e.button !== 0 || !down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4) return;
      down = null;
      const p = floorAt(e);
      if (!p) return;
      const s = state.current.start;
      // The click is the tool's: it selects nothing under it.
      swallowClick();
      if (!s) {
        setStart(startAt(p, lineSet.current));
        setTyped('');
        return;
      }
      const typedMM = state.current.typed ? parseInt(state.current.typed, 10) : null;
      const { end, length } = endAt(s, p, typedMM);
      if (length >= MIN_WALL_MM) draw(s.at, end);
    };
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA'].includes(target.tagName)) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        // A typed number first, then the started wall, then the tool.
        if (state.current.typed) setTyped('');
        else if (state.current.start && !drawn.current && !from) setStart(null);
        else onDone();
        return;
      }
      const s = state.current.start;
      if (!s) return;
      if (/^[0-9]$/.test(e.key)) {
        e.stopPropagation();
        setTyped((v) => (v + e.key).slice(0, 5));
      } else if (e.key === 'Backspace') {
        e.stopPropagation();
        setTyped((v) => v.slice(0, -1));
      } else if (e.key === 'Enter' && state.current.typed && state.current.pointer) {
        e.stopPropagation();
        const { end, length } = endAt(s, state.current.pointer, parseInt(state.current.typed, 10));
        if (length >= MIN_WALL_MM) draw(s.at, end);
      }
    };
    sceneGesture.placing = true;
    // The camera's controls capture the pointer on press, so the release and the moves are heard on the window.
    // Heard first (capture on the window): the camera's controls stop the events they handle.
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
  }, [camera, gl, heightMM, onDone, from]);

  const typedMM = typed ? parseInt(typed, 10) : null;
  const target = pointer ? startAt(pointer, lineSet.current).at : null;
  const run = start && pointer ? endAt(start, pointer, typedMM) : null;
  const y = 2;
  const box = (a: P, b: P): [number, number, number][] => [
    [a.x, 0, a.z], [b.x, 0, b.z], [b.x, heightMM, b.z], [a.x, heightMM, a.z], [a.x, 0, a.z],
  ];
  return (
    <>
      {!start && target && (
        <Html position={[target.x, y, target.z]} portal={portal} zIndexRange={Z_RANGE} pointerEvents="none">
          <div data-testid="3d-wall-draw-target" className="pointer-events-none h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white bg-blue-600" />
        </Html>
      )}
      {start && run && (
        <>
          <Line points={[[start.at.x, y, start.at.z], [run.end.x, y, run.end.z]]} color={INK} lineWidth={2} depthTest={false} raycast={() => null} />
          <Line points={box(start.at, run.end)} color={INK} lineWidth={1} dashed dashSize={80} gapSize={60} depthTest={false} raycast={() => null} />
          <Html position={[(start.at.x + run.end.x) / 2, y, (start.at.z + run.end.z) / 2]} portal={portal} zIndexRange={Z_RANGE} pointerEvents="none">
            <div data-testid="3d-wall-draw-length" className="pointer-events-none -translate-x-1/2 translate-y-2 whitespace-nowrap bg-white/90 px-1 text-[11px] leading-4 tabular-nums text-blue-600">
              {typed ? `${typed} ↵` : run.length.toLocaleString('sv-SE')}
            </div>
          </Html>
        </>
      )}
    </>
  );
}
