/**
 * Flytta en vägg med ett grepp, aldrig med ett drag i väggen (dom 3 dec § 1.5). A selected wall gets one double
 * arrow at its foot, square to the wall, the same grammar as the lift arrow (one grip per action):
 *
 * - Dragged, the wall moves across itself in steps of 50; the walls it meets follow, as on the plan (the same
 *   command). The readout says how far.
 * - The room's inner measure on each side stands at the arrow's ends and is typed after a double-click.
 * - A free end of the wall gets a grip that changes its length, in steps of 50, and the plan's "+" beyond it: draw on
 *   from there (dom 3 dec § 1.4).
 *
 * A drag on the wall's face moves nothing (object-move-too-easy-3d). One drag is one undo step.
 */

import { useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { useTranslation } from 'react-i18next';
import type { FloorMapShape, LineCoordinates } from '../../types';
import { execute } from '../../editor/core/commands';
import { worldPerMm } from '../../editor/core/units';
import { beginGesture, endGesture } from '../../editor/core/executor';
import { looseEnds } from '../../editor/geometry/roomGaps';
import { useFloorMapStore } from '../../store';
import { useEditorUiStore } from '../../editor/state/uiStore';
import { getWallGeometry } from '../utils/geometryBuilder';
import { WALL_SHIFT_STEP_MM, shiftForGap, shiftSteps, wallGaps, wallNormal } from '../utils/wallShift';
import { sceneGesture, swallowClick } from './clickSlop';
import { RowMeasure } from './RowMeasure3D';

const Z_RANGE = [15, 5];
/** Shorter than this a wall is not made by dragging its end, mm. */
const MIN_LENGTH_MM = 100;

const fmt = (mm: number) => Math.round(mm).toLocaleString('sv-SE');

interface Props {
  /** The selected wall, in scene mm. */
  wall: FloorMapShape;
  /** All walls of the scene, scene mm. */
  walls: FloorMapShape[];
  portal: React.MutableRefObject<HTMLElement>;
  /** The "+" at a free end was clicked: the wall tool takes over from there (uiStore.wallStartAt is set). */
  onDrawOn?: () => void;
}

/** The "+" sits this far beyond a free end, mm. */
const PLUS_OUT_MM = 260;

type Drag = { kind: 'shift'; mm: number } | { kind: 'length'; end: 'start' | 'end'; mm: number };

export function WallShift3D({ wall, walls, portal, onDrawOn }: Props) {
  const { t } = useTranslation();
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const shapes = useFloorMapStore((s) => s.shapes);
  const planId = useFloorMapStore((s) => s.currentPlanId);
  const [active, setActive] = useState<Drag | null>(null);
  const arrow = useRef<HTMLSpanElement>(null);

  const g = getWallGeometry(wall);
  const n = wallNormal(wall);
  const gaps = useMemo(() => wallGaps(wall, walls), [wall, walls]);
  const free = useMemo(() => looseEnds(shapes, planId).filter((e) => e.wall.id === wall.id).map((e) => e.end), [shapes, planId, wall.id]);
  const along = g ? g.length / 2 : 0;
  // Which side's measure stands to the right of the arrow on screen, however the camera stands.
  const [plusRight, setPlusRight] = useState(true);
  const plusRightRef = useRef(true);

  const at = (a: number, out: number): [number, number, number] => {
    if (!g || !n) return [0, 0, 0];
    const lx = a - g.length / 2;
    return [g.centerX + lx * Math.cos(g.angle) + n.x * out, 1, g.centerZ + lx * Math.sin(g.angle) + n.y * out];
  };

  // The arrow points across the wall on screen, however the camera stands.
  useFrame(() => {
    if (!arrow.current || !n) return;
    const [x, , z] = at(along, 0);
    const p = new THREE.Vector3(x, 0, z).project(camera);
    const q = new THREE.Vector3(x + n.x * 300, 0, z + n.y * 300).project(camera);
    const rad = Math.atan2(-(q.y - p.y), q.x - p.x);
    arrow.current.style.transform = `rotate(${(rad * 180) / Math.PI}deg)`;
    const right = Math.cos(rad) >= 0;
    if (right !== plusRightRef.current) {
      plusRightRef.current = right;
      setPlusRight(right);
    }
  });

  if (!g || !n) return null;

  const floorAt = (ev: PointerEvent | React.PointerEvent): THREE.Vector3 | null => {
    const rect = gl.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, camera);
    return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
  };

  const shiftBy = (mm: number) => {
    const ppm = worldPerMm();
    execute('shape.move', { ids: [wall.id], dx: n.x * mm * ppm, dy: n.y * mm * ppm });
  };

  const drag = (kind: 'shift' | 'start' | 'end', e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const first = floorAt(e);
    if (!first) return;
    const pointerId = e.pointerId;
    const u = { x: Math.cos(g.angle), y: Math.sin(g.angle) };
    const length0 = g.length;
    let applied = 0;
    let moved = false;
    sceneGesture.objectDragging = true;
    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const p = floorAt(ev);
      if (!p) return;
      const dx = p.x - first.x, dz = p.z - first.z;
      if (kind === 'shift') {
        const step = shiftSteps(dx * n.x + dz * n.y);
        if (step === applied) return;
        if (!moved) {
          moved = true;
          beginGesture(t('floormap.wallShift.undo', 'Flytta väggen'));
        }
        shiftBy(step - applied);
        applied = step;
        setActive({ kind: 'shift', mm: step });
        return;
      }
      // A free end: the wall grows or shrinks there, the other end stays.
      const out = kind === 'end' ? dx * u.x + dz * u.y : -(dx * u.x + dz * u.y);
      const lengthMM = Math.max(MIN_LENGTH_MM, Math.round((length0 + out) / WALL_SHIFT_STEP_MM) * WALL_SHIFT_STEP_MM);
      if (lengthMM === Math.round(length0) + applied) return;
      if (!moved) {
        moved = true;
        beginGesture(t('floormap.wallShift.undoLength', 'Ändra väggens längd'));
      }
      execute('wall.setLength', { id: wall.id, lengthMM, anchor: kind === 'end' ? 'start' : 'end' });
      applied = lengthMM - Math.round(length0);
      setActive({ kind: 'length', end: kind, mm: lengthMM });
    };
    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      sceneGesture.objectDragging = false;
      setActive(null);
      if (moved) {
        endGesture();
        swallowClick();
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const gapLabel = (side: 1 | -1) => {
    const gap = gaps.find((x) => x.side === side);
    if (!gap) return <span className="w-12" />;
    return (
      <span className="rounded-md bg-white/90 text-[11px] text-gray-700 shadow-sm">
        <RowMeasure
          testId={`3d-wall-gap-${side === 1 ? 'a' : 'b'}`}
          label=""
          mm={gap.mm}
          title={t('floormap.wallShift.gapTitle', 'Rummets innermått hit. Dubbelklicka och skriv ett mått, så flyttas väggen.')}
          onCommit={(mm) => {
            const d = shiftForGap(gap, mm);
            if (d) {
              beginGesture(t('floormap.wallShift.undo', 'Flytta väggen'));
              shiftBy(d);
              endGesture();
            }
          }}
        />
      </span>
    );
  };

  return (
    <>
      {/* Under the wall's row at its foot: the inner measure on each side, the arrow between them. */}
      <Html position={at(along, 0)} portal={portal} zIndexRange={Z_RANGE}>
        <div className="pointer-events-auto flex -translate-x-1/2 translate-y-[58px] items-center gap-1.5" onPointerDown={(e) => e.stopPropagation()}>
          {gapLabel(plusRight ? -1 : 1)}
          <div
            data-testid="3d-wall-shift"
            title={t('floormap.wallShift.title', 'Dra för att flytta väggen rakt ut. Väggarna den möter följer med.')}
            className="relative flex h-7 w-7 touch-none items-center justify-center rounded-full border border-gray-900 bg-white"
            style={{ cursor: 'move' }}
            onPointerDown={(e) => drag('shift', e)}
          >
            <span ref={arrow} className="block text-[15px] leading-none text-gray-900">
              ⟷
            </span>
            {active?.kind === 'shift' && (
              <div data-testid="3d-wall-shift-readout" className="pointer-events-none absolute left-7 top-[-20px] whitespace-nowrap bg-white/85 px-1 text-[11px] leading-4 tabular-nums text-gray-900">
                {active.mm > 0 ? '+' : ''}
                {fmt(active.mm)}
              </div>
            )}
          </div>
          {gapLabel(plusRight ? 1 : -1)}
        </div>
      </Html>
      {onDrawOn &&
        free.map((end) => (
          <Html key={`plus-${end}`} position={at(end === 'start' ? -PLUS_OUT_MM : g.length + PLUS_OUT_MM, 0)} portal={portal} zIndexRange={Z_RANGE}>
            <button
              type="button"
              data-testid={`3d-wall-plus-${end}`}
              title={t('floormap.wallPlus.hint', 'Rita vidare härifrån')}
              className="pointer-events-auto flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-blue-600 bg-white text-[13px] leading-none text-blue-600"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => {
                const stored = useFloorMapStore.getState().shapes.find((s) => s.id === wall.id);
                const c = stored?.coordinates as LineCoordinates | undefined;
                if (!stored || !c) return;
                const p = end === 'start' ? { x: c.x1, y: c.y1 } : { x: c.x2, y: c.y2 };
                useEditorUiStore.getState().setWallStartAt({ ...p, thicknessMM: stored.thicknessMM });
                onDrawOn();
              }}
            >
              +
            </button>
          </Html>
        ))}
      {free.map((end) => (
        <Html key={end} position={at(end === 'start' ? 0 : g.length, 0)} portal={portal} zIndexRange={Z_RANGE}>
          <div
            data-testid={`3d-wall-end-${end}`}
            title={t('floormap.wallShift.endTitle', 'Dra för att göra väggen längre eller kortare här')}
            className="pointer-events-auto flex h-4 w-4 -translate-x-1/2 -translate-y-1/2 touch-none items-center justify-center"
            style={{ cursor: 'ew-resize' }}
            onPointerDown={(e) => drag(end, e)}
          >
            <span className="block h-2.5 w-2.5 rounded-full border border-gray-900 bg-white" />
          </div>
          {active?.kind === 'length' && active.end === end && (
            <div data-testid="3d-wall-length-readout" className="pointer-events-none absolute left-2.5 top-[-22px] whitespace-nowrap bg-white/85 px-1 text-[11px] leading-4 tabular-nums text-gray-900">
              {`l ${fmt(active.mm)}`}
            </div>
          )}
        </Html>
      ))}
    </>
  );
}
