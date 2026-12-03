/**
 * A selected wall's top in 3D (omdömesmodellen 3 dec, Carl: kör): the wall is shaped where you see it.
 *
 * - The grip in the middle of the top is the height: dragged in steps of 50 mm, it catches the height of the walls
 *   it meets; the readout says the height while it moves.
 * - A grip in each top corner: dragged down, the top slopes to that end. A click on it goes in to the corner, and
 *   its round dot pulls the radius.
 * - The row at the click is about what was clicked: the wall (Höjd, typed with a double-click) or the corner
 *   (Spetsigt · Rundat · Lutande).
 *
 * The grips are DOM over the canvas (drei Html in the overlay), as the objects' grips are, so a press never turns
 * the camera. One drag is one undo step.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { Html, Line } from '@react-three/drei';
import { useTranslation } from 'react-i18next';
import type { FloorMapShape, LineCoordinates } from '../../types';
import { execute } from '../../editor/core/commands';
import { useFloorMapStore } from '../../store';
import { roomsBesideWall, type WallSideKey } from '../../editor/geometry/wallSides';
import { wallLengthReadout, wallLengthText } from '../../editor/geometry/wallLengthReadout';
import { beginGesture, endGesture } from '../../editor/core/executor';
import { getWallGeometry } from '../utils/geometryBuilder';
import { heightAlong, heightText, topEdge, wallTopOf, type WallEnd, type WallTop } from '../../editor/geometry/wallTop';
import { sceneGesture, swallowClick } from './clickSlop';

/** Heights step by this, mm (Cmd/Ctrl: free). */
export const WALL_TOP_STEP_MM = 50;
/** A height this close to a neighbouring wall's goes to it. */
const CATCH_MM = 60;
/** Ends this close count as meeting, mm. */
const MEETS_MM = 200;
/** A corner made round from the row starts at this radius, mm. */
const DEFAULT_RADIUS_MM = 400;

const Z_RANGE = [15, 5];
const HOVER_INK = '#2563eb';
type Grip = 'height' | WallEnd | 'radius';

interface Props {
  wall: FloorMapShape;
  /** All walls of the scene, for the heights the grip catches. */
  walls: FloorMapShape[];
  portal: React.MutableRefObject<HTMLElement>;
}

/** The heights of the walls that meet this one at an end. */
function neighbourHeights(wall: FloorMapShape, walls: FloorMapShape[]): number[] {
  const c = wall.coordinates as LineCoordinates;
  const ends = [{ x: c.x1, y: c.y1 }, { x: c.x2, y: c.y2 }];
  const out = new Set<number>();
  for (const w of walls) {
    if (w.id === wall.id) continue;
    const d = w.coordinates as LineCoordinates;
    if (typeof d?.x1 !== 'number') continue;
    const near = [{ x: d.x1, y: d.y1 }, { x: d.x2, y: d.y2 }].some((p) => ends.some((e) => Math.hypot(p.x - e.x, p.y - e.y) < MEETS_MM));
    if (near) out.add(w.heightMM ?? 2400);
  }
  return [...out];
}

function stepHeight(raw: number, free: boolean, catchAt: number[]): number {
  if (free) return Math.round(raw);
  const caught = catchAt.find((h) => Math.abs(raw - h) <= CATCH_MM);
  return caught ?? Math.round(raw / WALL_TOP_STEP_MM) * WALL_TOP_STEP_MM;
}

const fmt = (mm: number) => Math.round(mm).toLocaleString('sv-SE');

export function WallTopGrips3D({ wall, walls, portal }: Props) {
  const { t } = useTranslation();
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const [corner, setCorner] = useState<WallEnd | null>(null);
  const [active, setActive] = useState<{ grip: Grip; mm: number } | null>(null);
  useEffect(() => {
    setCorner(null);
  }, [wall.id]);

  const shapes = useFloorMapStore((s) => s.shapes);
  const inside = useFloorMapStore((s) => s.projectSettings.dimensionReference) === 'inside';
  const length3d = useMemo(() => {
    const stored = shapes.find((s) => s.id === wall.id);
    if (!stored) return null;
    const readout = wallLengthReadout(shapes, stored, inside ? 'inside' : 'centre', null);
    if (!readout) return null;
    const beside = roomsBesideWall(stored, shapes, stored.planId ?? null);
    const face: WallSideKey | null = inside ? (beside.front ? 'front' : beside.back ? 'back' : null) : null;
    const mm = readout.kind === 'twoRooms' ? readout.sides[0].mm : readout.mm;
    return { mm, face, title: wallLengthText(readout, t) };
  }, [shapes, wall.id, inside, t]);

  const g = getWallGeometry(wall);
  const top = wallTopOf(wall);
  const length = g?.length ?? 0;
  const edge = topEdge(top, length);
  const world = useCallback(
    (along: number, y: number): [number, number, number] => {
      if (!g) return [0, y, 0];
      const lx = along - g.length / 2;
      return [g.centerX + lx * Math.cos(g.angle), y, g.centerZ + lx * Math.sin(g.angle)];
    },
    [g]
  );

  /** Where the round dot of a corner sits: on the arc's middle, or just inside a sharp corner. */
  const radiusDot = (end: WallEnd): [number, number] => {
    const r = end === 'start' ? top.startRadius : top.endRadius;
    const h = end === 'start' ? top.start : top.end;
    const x = end === 'start' ? 0 : length;
    const inward = end === 'start' ? 1 : -1;
    const k = r > 0 ? r * (1 - Math.SQRT1_2) : 80;
    const along = x + inward * k;
    return [along, Math.min(h - k, heightAlong(edge, along) - k * 0.2)];
  };

  const start = (grip: Grip, e: React.PointerEvent) => {
    if (!g) return;
    e.preventDefault();
    e.stopPropagation();
    const end: WallEnd | null = grip === 'start' || grip === 'end' ? grip : grip === 'radius' ? corner : null;
    const at = new THREE.Vector3(
      ...(grip === 'height' ? world(length / 2, heightAlong(edge, length / 2)) : grip === 'radius' && end ? world(...radiusDot(end)) : world(end === 'start' ? 0 : length, end === 'start' ? top.start : top.end))
    );
    const toCamera = new THREE.Vector3().subVectors(camera.position, at).setY(0);
    if (toCamera.lengthSq() < 1) toCamera.set(0, 0, 1);
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(toCamera.normalize(), at);
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const hit = new THREE.Vector3();
    const yAt = (ev: PointerEvent) => {
      const rect = gl.domElement.getBoundingClientRect();
      ndc.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      return raycaster.ray.intersectPlane(plane, hit)?.y ?? null;
    };
    const first = yAt(e.nativeEvent);
    if (first === null) return;
    const grab = at.y - first;
    const from: WallTop = { ...top };
    const catchAt = neighbourHeights(wall, walls);
    const pointerId = e.pointerId;
    let moved = false;
    sceneGesture.objectDragging = true;

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const y = yAt(ev);
      if (y === null) return;
      const raw = y + grab;
      if (!moved && Math.abs(raw - at.y) < 10) return;
      if (!moved) {
        moved = true;
        beginGesture(grip === 'radius' ? 'Runda hörnet' : grip === 'height' ? 'Ändra vägghöjd' : 'Luta överkanten');
      }
      const free = ev.metaKey || ev.ctrlKey;
      if (grip === 'height') {
        const h = Math.max(100, stepHeight(raw, free, catchAt));
        execute('wall.setHeight', { ids: [wall.id], heightMM: h });
        setActive({ grip, mm: h });
      } else if (grip === 'radius' && end) {
        const h = end === 'start' ? from.start : from.end;
        const r = Math.max(0, stepHeight((h - raw) / (1 - Math.SQRT1_2), free, []));
        execute('wall.setTop', { id: wall.id, top: end === 'start' ? { startRadius: r } : { endRadius: r } });
        setActive({ grip, mm: r });
      } else if (end) {
        const h = Math.max(100, stepHeight(raw, free, catchAt));
        execute('wall.setTop', { id: wall.id, top: end === 'start' ? { start: h } : { end: h } });
        setActive({ grip, mm: h });
      }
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
      } else if (end && grip !== 'radius') {
        // A click on a corner goes in to it: the row offers its shapes.
        setCorner((c) => (c === end ? null : end));
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  if (!g) return null;

  const shapeCorner = (end: WallEnd, kind: 'sharp' | 'round' | 'slope') => {
    const other = end === 'start' ? top.end : top.start;
    const high = Math.max(top.start, top.end);
    const radiusKey = end === 'start' ? 'startRadius' : 'endRadius';
    const heightKey = end === 'start' ? 'start' : 'end';
    const next: Partial<WallTop> =
      kind === 'sharp'
        ? { [radiusKey]: 0, [heightKey]: high }
        : kind === 'round'
          ? { [radiusKey]: Math.min(DEFAULT_RADIUS_MM, high / 2, length / 2), [heightKey]: high }
          : { [radiusKey]: 0, [heightKey]: Math.max(100, Math.round(other / 2 / WALL_TOP_STEP_MM) * WALL_TOP_STEP_MM) };
    execute('wall.setTop', { id: wall.id, top: next, label: t('floormap.wallTop.undoCorner', 'Väggens hörn') });
  };
  const cornerKind = (end: WallEnd): 'sharp' | 'round' | 'slope' => {
    const r = end === 'start' ? top.startRadius : top.endRadius;
    const h = end === 'start' ? top.start : top.end;
    return r > 0 ? 'round' : h < Math.max(top.start, top.end) - 1 ? 'slope' : 'sharp';
  };

  const square = 'pointer-events-auto flex h-4 w-4 -translate-x-1/2 -translate-y-1/2 touch-none items-center justify-center';
  const heightAtMid = heightAlong(edge, length / 2);
  const readout = (grip: Grip) =>
    active?.grip === grip && (
      <div data-testid="3d-grip-readout" className="pointer-events-none absolute left-2.5 top-[-22px] whitespace-nowrap bg-white/85 px-1 text-[11px] leading-4 tabular-nums text-gray-900">
        {grip === 'radius' ? `r ${fmt(active.mm)}` : `h ${fmt(active.mm)}`}
      </div>
    );
  const words: Record<'sharp' | 'round' | 'slope', string> = {
    sharp: t('floormap.wallTop.sharp', 'Spetsigt'),
    round: t('floormap.wallTop.round', 'Rundat'),
    slope: t('floormap.wallTop.slope', 'Lutande'),
  };

  return (
    <>
      <Html position={world(length / 2, heightAtMid)} portal={portal} zIndexRange={Z_RANGE}>
        <div
          data-testid="3d-wall-grip-height"
          title={t('floormap.wallTop.heightGrip', 'Dra för att ändra höjden')}
          className={square}
          style={{ cursor: 'ns-resize' }}
          onPointerDown={(e) => start('height', e)}
        >
          <span className="block h-2.5 w-2.5 border border-gray-900 bg-white" />
        </div>
        {readout('height')}
      </Html>
      {(['start', 'end'] as const).map((end) => (
        <Html key={end} position={world(end === 'start' ? 0 : length, end === 'start' ? top.start : top.end)} portal={portal} zIndexRange={Z_RANGE}>
          <div
            data-testid={`3d-wall-grip-${end}`}
            title={t('floormap.wallTop.cornerGrip', 'Dra ner för att luta överkanten, klicka för hörnets form')}
            className={square}
            style={{ cursor: 'ns-resize' }}
            onPointerDown={(e) => start(end, e)}
          >
            <span className={`block h-2 w-2 border border-gray-900 ${corner === end ? 'bg-gray-900' : 'bg-white'}`} />
          </div>
          {readout(end)}
        </Html>
      ))}
      {corner && (
        <Html position={world(...radiusDot(corner))} portal={portal} zIndexRange={Z_RANGE}>
          <div
            data-testid="3d-wall-grip-radius"
            title={t('floormap.wallTop.radiusGrip', 'Dra för att runda hörnet')}
            className={square}
            style={{ cursor: 'nesw-resize' }}
            onPointerDown={(e) => start('radius', e)}
          >
            <span className="block h-2.5 w-2.5 rounded-full border border-gray-900 bg-white" />
          </div>
          {readout('radius')}
        </Html>
      )}
      {/* The row at the click: the wall, or the corner gone in to. */}
      <Html position={world(length / 2, 0)} portal={portal} zIndexRange={Z_RANGE}>
        <div
          data-testid="3d-wall-row"
          className="pointer-events-auto flex -translate-x-1/2 translate-y-3 items-center gap-0.5 whitespace-nowrap rounded-lg border border-gray-200 bg-white p-1 text-[13px] text-gray-700 shadow-lg"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {corner ? (
            <>
              <span className="px-2 text-[11px] text-gray-500">{t('floormap.wallTop.corner', 'Hörnet')}</span>
              {(['sharp', 'round', 'slope'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  data-testid={`3d-wall-corner-${k}`}
                  className={`rounded-md px-2.5 py-1 ${cornerKind(corner) === k ? 'bg-gray-900 text-white' : 'hover:bg-gray-100'}`}
                  onClick={() => shapeCorner(corner, k)}
                >
                  {words[k]}
                </button>
              ))}
              {cornerKind(corner) === 'round' && (
                <RowMeasure
                  testId="3d-wall-radius"
                  label={t('floormap.wallTop.radius', 'Radie')}
                  mm={corner === 'start' ? top.startRadius : top.endRadius}
                  title={t('floormap.wallTop.typeMeasure', 'Dubbelklicka för att skriva måttet')}
                  onCommit={(mm) => execute('wall.setTop', { id: wall.id, top: corner === 'start' ? { startRadius: mm } : { endRadius: mm } })}
                />
              )}
            </>
          ) : (
            <>
              <span className="px-2 text-[11px] text-gray-500">{t('floormap.wallTop.wall', 'Vägg')}</span>
              {length3d && (
                <RowMeasure
                  testId="3d-wall-length"
                  label={t('wallLengthButton.label', 'Längd')}
                  mm={length3d.mm}
                  title={length3d.title}
                  onCommit={(mm) => execute('wall.typeLength', { id: wall.id, lengthMM: mm, ...(length3d.face ? { face: length3d.face } : {}) })}
                />
              )}
              <RowMeasure
                testId="3d-wall-thickness"
                label={t('wallDetails.thickness', 'Tjocklek')}
                mm={wall.thicknessMM ?? 150}
                title={t('floormap.wallTop.typeMeasure', 'Dubbelklicka för att skriva måttet')}
                onCommit={(mm) => mm >= 20 && execute('wall.setThickness', { ids: [wall.id], thicknessMM: mm })}
              />
              <RowMeasure
                testId="3d-wall-height"
                label={t('objectDetails.height', 'Höjd')}
                mm={Math.max(top.start, top.end)}
                title={t('floormap.wallTop.typeMeasure', 'Dubbelklicka för att skriva måttet')}
                onCommit={(mm) => mm >= 100 && execute('wall.setHeight', { ids: [wall.id], heightMM: mm })}
              />
            </>
          )}
        </div>
      </Html>
    </>
  );
}

/** Hover over a wall's top: the top lit as a hairline with its height. Hover never changes anything. */
export function WallTopHover({ wall, portal }: { wall: FloorMapShape; portal: React.MutableRefObject<HTMLElement> }) {
  const g = getWallGeometry(wall);
  if (!g) return null;
  const top = wallTopOf(wall);
  const edge = topEdge(top, g.length);
  const at = (along: number, y: number, z: number): [number, number, number] => {
    const lx = along - g.length / 2;
    // Local +z is the plan's normal side: (−sin, cos) of the wall's angle in scene x/z.
    return [g.centerX + lx * Math.cos(g.angle) - z * Math.sin(g.angle), y + 2, g.centerZ + lx * Math.sin(g.angle) + z * Math.cos(g.angle)];
  };
  const half = g.thickness / 2 + 1;
  return (
    <>
      {[half, -half].map((z) => (
        <Line key={z} points={edge.map(([a, y]) => at(a, y, z))} color={HOVER_INK} lineWidth={1.5} raycast={() => null} />
      ))}
      <Html position={at(g.length / 2, heightAlong(edge, g.length / 2), 0)} portal={portal} zIndexRange={Z_RANGE} pointerEvents="none">
        <div data-testid="3d-wall-hover" className="pointer-events-none -translate-x-1/2 -translate-y-[calc(100%+8px)] whitespace-nowrap bg-white/85 px-1 text-[11px] leading-4 tabular-nums text-blue-600">
          {heightText(top)}
        </div>
      </Html>
    </>
  );
}

/** A measure in the row: "Höjd 1 200", typed after a double-click (Enter keeps it, Esc lets go). */
function RowMeasure({ label, mm, title, testId, onCommit }: { label: string; mm: number; title: string; testId: string; onCommit: (mm: number) => void }) {
  const [typing, setTyping] = useState(false);
  if (typing) {
    return (
      <span className="flex items-center gap-1 px-1">
        <span className="text-gray-500">{label}</span>
        <input
          data-testid={`${testId}-input`}
          autoFocus
          defaultValue={Math.round(mm)}
          inputMode="numeric"
          onFocus={(e) => e.currentTarget.select()}
          className="w-16 rounded-md border border-gray-300 px-1.5 py-0.5 text-right tabular-nums"
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Escape') setTyping(false);
            if (e.key === 'Enter') {
              const v = parseInt(e.currentTarget.value, 10);
              if (Number.isFinite(v) && v >= 0 && v !== Math.round(mm)) onCommit(v);
              setTyping(false);
            }
          }}
          onBlur={() => setTyping(false)}
        />
      </span>
    );
  }
  return (
    <button type="button" data-testid={testId} title={title} className="rounded-md px-2 py-1 tabular-nums hover:bg-gray-100" onDoubleClick={() => setTyping(true)}>
      <span className="text-gray-500">{label}</span> {fmt(mm)}
    </button>
  );
}
