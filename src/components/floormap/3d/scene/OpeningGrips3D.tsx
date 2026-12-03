/**
 * A selected opening in 3D (dom 3 dec, Carl: kör): made wider, taller or up to the ceiling where you see it.
 *
 * - A grip on each side: the other side stays (Shift: the middle stays), widths in steps of 50 mm (Cmd/Ctrl: free),
 *   never past the wall's end. The same rule as the plan's end grips.
 * - A grip on the top: heights in steps of 50; near the wall's top it catches there and the opening goes "Till
 *   taket", a relation that follows the wall. Dragged down again, the lintel comes back.
 * - A window's bottom grip moves the sill with the top standing still.
 * - The row at the click: the opening's name (Innerfönster when it sits between two rooms), Bredd, Höjd and, on a
 *   window, Underkant, each typed after a double-click.
 * - The gaps to the wall's ends stand beside it, as the plan's guides do; a double-click types one and the opening
 *   slides to it. The opening itself is dragged along the wall (useOpeningMove).
 *
 * DOM over the canvas, as the wall's grips are. One drag is one undo step.
 */

import { useState } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { Html, Line } from '@react-three/drei';
import { useTranslation } from 'react-i18next';
import type { FloorMapShape } from '../../types';
import { execute } from '../../editor/core/commands';
import { beginGesture, endGesture } from '../../editor/core/executor';
import { worldPerMm } from '../../editor/core/units';
import { useFloorMapStore } from '../../store';
import { goesToCeiling, hasSill, openingCeilingMM, openingHeights } from '../../editor/geometry/openingGeometry';
import { openingGaps, resizeOpeningFromEnd, slideOpeningTo } from '../../editor/geometry/openingResize';
import { faceSeenBy } from '../utils/openingFace';
import { openingLabel } from '../../editor/layersTree/homeTree';
import type { ResolvedOpening } from '../utils/sceneModel';
import { sceneGesture, swallowClick } from './clickSlop';
import { RowMeasure } from './RowMeasure3D';

const STEP_MM = 50;
/** A top this close to the wall's top goes to it, mm. */
const CEILING_CATCH_MM = 60;
const Z_RANGE = [15, 5];
type Grip = 'start' | 'end' | 'top' | 'sill';

const fmt = (mm: number) => Math.round(mm).toLocaleString('sv-SE');

interface Props {
  /** The opening as the scene draws it, mm. */
  resolved: ResolvedOpening;
  portal: React.MutableRefObject<HTMLElement>;
}

export function OpeningGrips3D({ resolved, portal }: Props) {
  const { t } = useTranslation();
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const shapes = useFloorMapStore((s) => s.shapes);
  const [active, setActive] = useState<{ grip: Grip; text: string } | null>(null);

  const opening = shapes.find((s) => s.id === resolved.id);
  const wall = opening?.parentWallId ? shapes.find((s) => s.id === opening.parentWallId) : undefined;
  if (!opening || !wall) return null;

  const { start: a, end: b, bottom, top } = resolved;
  const width = Math.hypot(b.x - a.x, b.y - a.y);
  if (width <= 0) return null;
  const u = { x: (b.x - a.x) / width, z: (b.y - a.y) / width };
  const at = (along: number, y: number): [number, number, number] => [a.x + u.x * along, y, a.y + u.z * along];
  const sill = hasSill(opening.openingKind);
  const toCeiling = goesToCeiling(opening);
  const heights = openingHeights(opening);

  const fresh = (): { opening: FloorMapShape; wall: FloorMapShape } | null => {
    const all = useFloorMapStore.getState().shapes;
    const o = all.find((s) => s.id === resolved.id);
    const w = o?.parentWallId ? all.find((s) => s.id === o.parentWallId) : undefined;
    return o && w ? { opening: o, wall: w } : null;
  };

  const startDrag = (grip: Grip, e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    // The wall's own plane: sides move along it, top and sill up and down it.
    const anchor = new THREE.Vector3(...at(width / 2, (bottom + top) / 2));
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(-u.z, 0, u.x), anchor);
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const hit = new THREE.Vector3();
    const hitAt = (ev: PointerEvent) => {
      const rect = gl.domElement.getBoundingClientRect();
      ndc.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      return raycaster.ray.intersectPlane(plane, hit)?.clone() ?? null;
    };
    const first = hitAt(e.nativeEvent);
    if (!first) return;
    const gripY = grip === 'top' ? top : grip === 'sill' ? bottom : first.y;
    const grab = gripY - first.y;
    const fixedTop = top;
    const pointerId = e.pointerId;
    let moved = false;
    sceneGesture.objectDragging = true;

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const p = hitAt(ev);
      const now = fresh();
      if (!p || !now) return;
      if (!moved && p.distanceTo(first) < 10) return;
      if (!moved) {
        moved = true;
        beginGesture(grip === 'start' || grip === 'end' ? 'Ändra öppningsbredd' : 'Ändra öppningshöjd');
      }
      const free = ev.metaKey || ev.ctrlKey;
      const step = (mm: number) => (free ? Math.round(mm) : Math.round(mm / STEP_MM) * STEP_MM);
      if (grip === 'start' || grip === 'end') {
        const ppm = worldPerMm();
        const next = resizeOpeningFromEnd(now.opening, now.wall, grip, { x: p.x * ppm, y: p.z * ppm }, { centred: ev.shiftKey, free });
        if (!next) return;
        if (next.widthMM !== now.opening.metadata?.widthMM || Math.abs(next.positionOnWall - (now.opening.positionOnWall ?? 0.5)) > 1e-6) {
          execute('shape.update', { id: now.opening.id, updates: { positionOnWall: next.positionOnWall, metadata: { ...now.opening.metadata, widthMM: next.widthMM } } });
        }
        setActive({ grip, text: `b ${fmt(next.widthMM)}` });
      } else if (grip === 'top') {
        const ceiling = openingCeilingMM(now.opening, now.wall);
        const sillNow = openingHeights(now.opening).sillMM;
        const y = p.y + grab;
        const reach = !free && ceiling - y <= CEILING_CATCH_MM;
        const heightMM = reach ? ceiling - sillNow : Math.max(200, step(y) - sillNow);
        execute('opening.setHeight', { id: now.opening.id, heightMM, toCeiling: reach || heightMM >= ceiling - sillNow });
        setActive({ grip, text: reach ? t('floormap.opening3d.toCeiling', 'Till taket') : `h ${fmt(heightMM)}` });
      } else {
        const sillMM = Math.max(0, Math.min(step(p.y + grab), fixedTop - 200));
        if (goesToCeiling(now.opening)) execute('opening.setHeight', { id: now.opening.id, sillMM });
        else execute('opening.setHeight', { id: now.opening.id, sillMM, heightMM: fixedTop - sillMM });
        setActive({ grip, text: `${t('floormap.opening3d.sill', 'Underkant')} ${fmt(sillMM)}` });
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
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const square = 'pointer-events-auto flex h-4 w-4 -translate-x-1/2 -translate-y-1/2 touch-none items-center justify-center';
  const grip = (g: Grip, pos: [number, number, number], cursor: string, title: string) => (
    <Html key={g} position={pos} portal={portal} zIndexRange={Z_RANGE}>
      <div data-testid={`3d-opening-grip-${g}`} title={title} className={square} style={{ cursor }} onPointerDown={(e) => startDrag(g, e)}>
        <span className="block h-2.5 w-2.5 border border-gray-900 bg-white" />
      </div>
      {active?.grip === g && (
        <div data-testid="3d-grip-readout" className="pointer-events-none absolute left-2.5 top-[-22px] whitespace-nowrap bg-white/85 px-1 text-[11px] leading-4 tabular-nums text-gray-900">
          {active.text}
        </div>
      )}
    </Html>
  );
  const mid = (bottom + top) / 2;
  // Read on the face you look at, from its inside corner (dom 3 dec § 2.4).
  const face = faceSeenBy(wall, camera);
  const gaps = openingGaps(opening, wall, face);
  const slideTo = (startGapMM: number) => {
    const now = fresh();
    const t = now ? slideOpeningTo(now.opening, now.wall, startGapMM, true, face) : null;
    if (now && t !== null) execute('shape.update', { id: now.opening.id, updates: { positionOnWall: t } });
  };
  // The gap lines run at the opening's middle height, from the wall's end to its side.
  const gapLine = (from: number, to: number): [number, number, number][] => [at(from, mid), at(to, mid)];
  const typeTitle = t('floormap.wallTop.typeMeasure', 'Dubbelklicka för att skriva måttet');
  const widthMM = Math.round(width);

  return (
    <>
      {grip('start', at(0, mid), 'ew-resize', t('floormap.opening3d.sideGrip', 'Dra för att ändra bredden'))}
      {grip('end', at(width, mid), 'ew-resize', t('floormap.opening3d.sideGrip', 'Dra för att ändra bredden'))}
      {grip('top', at(width / 2, top), 'ns-resize', t('floormap.opening3d.topGrip', 'Dra för att ändra höjden, ända upp till taket'))}
      {sill && grip('sill', at(width / 2, bottom), 'ns-resize', t('floormap.opening3d.sillGrip', 'Dra för att flytta underkanten'))}
      {gaps && !active &&
        (
          [
            ['start', -gaps.startMM, 0, gaps.startMM, (mm: number) => slideTo(mm)],
            ['end', width, width + gaps.endMM, gaps.endMM, (mm: number) => slideTo(gaps.lengthMM - gaps.widthMM - mm)],
          ] as const
        ).map(([side, from, to, mm, onCommit]) =>
          mm < 1 ? null : (
            <group key={side}>
              <Line points={gapLine(from, to)} color="#6b7280" lineWidth={1} dashed dashSize={40} gapSize={30} depthTest={false} raycast={() => null} />
              <Html position={at((from + to) / 2, mid)} portal={portal} zIndexRange={Z_RANGE}>
                <div className="pointer-events-auto -translate-x-1/2 -translate-y-1/2 rounded bg-white/90 text-[11px]" onPointerDown={(e) => e.stopPropagation()}>
                  <RowMeasure testId={`3d-opening-gap-${side}`} label="" mm={mm} title={typeTitle} onCommit={onCommit} />
                </div>
              </Html>
            </group>
          )
        )}
      <Html position={at(width / 2, sill ? bottom : 0)} portal={portal} zIndexRange={Z_RANGE}>
        <div
          data-testid="3d-opening-row"
          className="pointer-events-auto flex -translate-x-1/2 translate-y-4 items-center gap-0.5 whitespace-nowrap rounded-lg border border-gray-200 bg-white p-1 text-[13px] text-gray-700 shadow-lg"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <span className="px-2 text-[11px] text-gray-500">{openingLabel(opening, t, shapes)}</span>
          <RowMeasure
            testId="3d-opening-width"
            label={t('objectDetails.width', 'Bredd')}
            mm={widthMM}
            title={typeTitle}
            onCommit={(mm) => execute('opening.setWidth', { id: opening.id, widthMM: mm })}
          />
          <RowMeasure
            testId="3d-opening-height"
            label={t('objectDetails.height', 'Höjd')}
            mm={heights.heightMM}
            text={toCeiling ? t('floormap.opening3d.toCeiling', 'Till taket') : undefined}
            title={typeTitle}
            onCommit={(mm) => execute('opening.setHeight', { id: opening.id, heightMM: mm })}
          />
          {sill && (
            <RowMeasure
              testId="3d-opening-sill"
              label={t('floormap.opening3d.sill', 'Underkant')}
              mm={heights.sillMM}
              title={typeTitle}
              onCommit={(mm) => execute('opening.setHeight', { id: opening.id, sillMM: mm })}
            />
          )}
        </div>
      </Html>
    </>
  );
}
