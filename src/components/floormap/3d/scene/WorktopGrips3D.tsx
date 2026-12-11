/**
 * A selected worktop in 3D (dom 3 dec § 2.2): Bredd and Djup are dragged and typed where you see them, though both are
 * counted from the cabinets under it. A drag changes what decides the figure: the left edge the overhang to the left,
 * the right edge to the right, the front edge the overhang at the front. Steps of 50 (Cmd/Ctrl: free), never in under
 * the cabinets. A typed Bredd goes to the free end and the row says where it went.
 *
 * DOM over the canvas, as the opening's grips are. One drag is one undo step.
 *
 * "Dela" (Carl 11 dec): the scissors in the row show where the slab can be cut, at the cabinet ends under it, each
 * as a line across the top; a click cuts there. A joint already made shows "Slå ihop" at its end.
 */

import { useEffect, useState } from 'react';
import { Combine, Scissors } from 'lucide-react';
import { toast } from 'sonner';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { useTranslation } from 'react-i18next';
import { execute } from '../../editor/core/commands';
import { openWorktopDetails } from '../../details/openDetails';
import { copyShapes } from '../../editor/core/clipboard';
import { worktopAsBoard } from '../utils/worktopBoard';
import { useFloorMapStore } from '../../store';
import { beginGesture, endGesture, undo } from '../../editor/core/executor';
import { WORKTOP_OVERHANG_FRONT_MM } from '../../elevation/worktops';
import { worktopAxes, worktopDepthTo, worktopFreeEnds, worktopWidthTo, type Standing, type WallLine } from '../../elevation/worktopMeasures';
import { joinWorktops, pieceAfterJoint, splitWorktopAt, type SceneWorktop } from '../utils/sceneWorktops';
import type { SceneObject } from '../utils/sceneObjects';
import type { FloorMapShape, LineCoordinates } from '../../types';
import { sceneGesture, swallowClick } from './clickSlop';
import { RowMeasure } from './RowMeasure3D';

const STEP_MM = 50;
const Z_RANGE = [15, 5];
type Grip = 'left' | 'right' | 'front';

const fmt = (mm: number) => Math.round(mm).toLocaleString('sv-SE');

interface Props {
  worktop: SceneWorktop;
  /** Every worktop in the scene: the pieces on the other side of a joint. */
  all: SceneWorktop[];
  /** The scene's walls and things standing on the floor, mm: what makes an end free or not. */
  walls: WallLine[];
  standing: Standing[];
  portal: React.MutableRefObject<HTMLElement>;
}

export function WorktopGrips3D({ worktop: w, all, walls, standing, portal }: Props) {
  const { t } = useTranslation();
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const [active, setActive] = useState<{ grip: Grip; text: string } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [cutting, setCutting] = useState(false);

  const { u, n } = worktopAxes(w.rotationDeg);
  const top = w.bottom + w.thickness;
  /** A point on the slab's top: `s` along the run from its middle, `o` out to the front from its middle. */
  const at = (s: number, o: number): [number, number, number] => [w.centerX + u.x * s + n.x * o, top, w.centerY + u.y * s + n.y * o];
  const left = w.spec?.overhangLeftMM ?? 0;
  const right = w.spec?.overhangRightMM ?? 0;
  const front = w.spec?.overhangFrontMM ?? WORKTOP_OVERHANG_FRONT_MM;
  const write = (spec: Parameters<typeof execute<'worktop.setSpec'>>[1]['spec'], label?: string) =>
    execute('worktop.setSpec', { ids: w.groupIds, spec, label });

  // ⌘C on the worktop gives a loose board of the same size, thickness and material (dom 3 dec § 2.3): a key that does
  // nothing is a fault, and what you get can be drawn by hand. The worktop over the cabinets keeps following them.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'c') return;
      const target = e.target as HTMLElement | null;
      if (target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)) return;
      if (useFloorMapStore.getState().selectedShapeIds.length) return;
      e.preventDefault();
      e.stopPropagation();
      copyShapes([worktopAsBoard(w)]);
      toast.success(t('worktop3d.copied', 'Kopierad som lös skiva. Klistra in med ⌘V. Skivan över skåpen följer skåpen.'));
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [w, t]);

  const startDrag = (grip: Grip, e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -top);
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
    // Measured from where the drag began, so the slab growing under the pointer does not feed back.
    const cx = w.centerX, cy = w.centerY;
    const along = (p: THREE.Vector3) => (p.x - cx) * u.x + (p.z - cy) * u.y;
    const out = (p: THREE.Vector3) => (p.x - cx) * n.x + (p.z - cy) * n.y;
    const from = { left, right, front, s: along(first), o: out(first) };
    const pointerId = e.pointerId;
    let moved = false;
    sceneGesture.objectDragging = true;

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const p = hitAt(ev);
      if (!p) return;
      if (!moved && p.distanceTo(first) < 10) return;
      if (!moved) {
        moved = true;
        setNote(null);
        beginGesture(t('worktopDetails.undo', 'Ändra bänkskiva'));
      }
      const free = ev.metaKey || ev.ctrlKey;
      const step = (mm: number) => Math.max(0, free ? Math.round(mm) : Math.round(mm / STEP_MM) * STEP_MM);
      if (grip === 'left') {
        const mm = step(from.left + from.s - along(p));
        write({ overhangLeftMM: mm });
        setActive({ grip, text: t('worktop3d.outLeft', 'Sticker ut {{mm}} åt vänster', { mm: fmt(mm) }) });
      } else if (grip === 'right') {
        const mm = step(from.right + along(p) - from.s);
        write({ overhangRightMM: mm });
        setActive({ grip, text: t('worktop3d.outRight', 'Sticker ut {{mm}} åt höger', { mm: fmt(mm) }) });
      } else {
        const mm = step(from.front + out(p) - from.o);
        write({ overhangFrontMM: mm });
        setActive({ grip, text: t('worktop3d.outFront', 'Överhäng fram {{mm}}', { mm: fmt(mm) }) });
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

  const typeWidth = (mm: number) => {
    const r = worktopWidthTo(w, mm, worktopFreeEnds(w, walls, standing));
    if ('minMM' in r) return setNote(t('worktop3d.minWidth', 'Skivan följer skåpen: {{mm}} är minst. Ta bort ett skåp för en kortare skiva.', { mm: fmt(r.minMM) }));
    if ('blocked' in r) return setNote(t('worktop3d.noFreeEnd', 'Båda ändarna står mot en vägg eller ett högt skåp. Lägg till ett skåp för en längre skiva.'));
    write(r.patch);
    setNote(
      r.side === 'right'
        ? t('worktop3d.outRight', 'Sticker ut {{mm}} åt höger', { mm: fmt(r.outMM) })
        : t('worktop3d.outLeft', 'Sticker ut {{mm}} åt vänster', { mm: fmt(r.outMM) })
    );
  };
  const typeDepth = (mm: number) => {
    const r = worktopDepthTo(w, mm);
    if ('minMM' in r) return setNote(t('worktop3d.minDepth', 'Skivan följer skåpen: {{mm}} är minst.', { mm: fmt(r.minMM) }));
    write(r.patch);
    setNote(t('worktop3d.outFront', 'Överhäng fram {{mm}}', { mm: fmt(r.frontMM) }));
  };

  // The joints at this piece's ends: on its right its own, on its left the one the piece before it ends at.
  const nextPiece = pieceAfterJoint(all, w);
  const prevPiece = all.find((p) => p !== w && pieceAfterJoint(all, p) === w) ?? null;
  const canCut = w.joints.length > 0 || !!nextPiece || !!prevPiece;

  useEffect(() => {
    if (!cutting) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setCutting(false);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [cutting]);

  const cutAt = (fromLeftMM: number) => {
    const split = splitWorktopAt(w, fromLeftMM);
    if (!split) return;
    execute('worktop.split', { ...split, label: t('worktop3d.splitUndo', 'Dela bänkskivan') });
    setCutting(false);
    openWorktopDetails(split.leftIds);
    toast.success(
      t('worktop3d.splitDone', 'Två skivor: {{a}} och {{b}} mm. Klicka på en av dem för att ändra den.', {
        a: fmt(fromLeftMM),
        b: fmt(w.length - fromLeftMM),
      }),
      { action: { label: t('common.undo', 'Ångra'), onClick: () => undo() } }
    );
  };
  const joinWith = (left: SceneWorktop, right: SceneWorktop) => {
    const joined = joinWorktops(left, right);
    if (!joined) return;
    execute('worktop.join', { ...joined, label: t('worktop3d.joinUndo', 'Slå ihop bänkskivan') });
    setCutting(false);
    openWorktopDetails(joined.ids);
    toast.success(t('worktop3d.joinDone', 'En skiva igen: {{mm}} mm', { mm: fmt(left.length + right.length) }), {
      action: { label: t('common.undo', 'Ångra'), onClick: () => undo() },
    });
  };

  const square = 'pointer-events-auto flex h-4 w-4 -translate-x-1/2 -translate-y-1/2 touch-none items-center justify-center';
  const grip = (g: Grip, pos: [number, number, number], title: string) => (
    <Html key={g} position={pos} portal={portal} zIndexRange={Z_RANGE}>
      <div data-testid={`3d-worktop-grip-${g}`} title={title} className={square} style={{ cursor: 'grab' }} onPointerDown={(e) => startDrag(g, e)}>
        <span className="block h-2.5 w-2.5 border border-gray-900 bg-white" />
      </div>
      {active?.grip === g && (
        <div data-testid="3d-grip-readout" className="pointer-events-none absolute left-2.5 top-[-22px] whitespace-nowrap bg-white/85 px-1 text-[11px] leading-4 tabular-nums text-gray-900">
          {active.text}
        </div>
      )}
    </Html>
  );
  const typeTitle = t('floormap.wallTop.typeMeasure', 'Klicka för att skriva måttet');
  const sideTitle = t('worktop3d.sideGrip', 'Dra för att ändra hur långt skivan sticker ut här');

  const yaw = (-w.rotationDeg * Math.PI) / 180;
  const cutLine = (s: number, key: string) => (
    <mesh key={key} position={at(s, 0).map((v, i) => (i === 1 ? v + 1 : v)) as [number, number, number]} rotation={[0, yaw, 0]} renderOrder={5}>
      <boxGeometry args={[6, 2, w.depth]} />
      <meshBasicMaterial color="#2563eb" depthTest={false} transparent opacity={0.9} />
    </mesh>
  );
  const marker = (key: string, s: number, testId: string, title: string, icon: React.ReactNode, onPick: () => void) => (
    <Html key={key} position={at(s, -w.depth / 2)} portal={portal} zIndexRange={Z_RANGE}>
      <button
        type="button"
        data-testid={testId}
        title={title}
        className="pointer-events-auto flex -translate-x-1/2 -translate-y-full items-center gap-1 whitespace-nowrap rounded border border-blue-600 bg-white px-1.5 py-0.5 text-[11px] text-blue-700 shadow-sm hover:bg-blue-50"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          onPick();
        }}
      >
        {icon}
        {title}
      </button>
    </Html>
  );

  return (
    <>
      {cutting && (
        <>
          {w.joints.map((j) => cutLine(j.fromLeftMM - w.length / 2, `cut-${j.afterId}`))}
          {w.joints.map((j) =>
            marker(`cutm-${j.afterId}`, j.fromLeftMM - w.length / 2, `3d-worktop-cut-${j.afterId}`, t('worktop3d.splitHere', 'Dela här'), <Scissors className="h-3 w-3" />, () => cutAt(j.fromLeftMM))
          )}
          {nextPiece &&
            marker('join-right', w.length / 2, '3d-worktop-join-right', t('worktop3d.joinHere', 'Slå ihop här'), <Combine className="h-3 w-3" />, () => joinWith(w, nextPiece))}
          {prevPiece &&
            marker('join-left', -w.length / 2, '3d-worktop-join-left', t('worktop3d.joinHere', 'Slå ihop här'), <Combine className="h-3 w-3" />, () => joinWith(prevPiece, w))}
        </>
      )}
      {grip('left', at(-w.length / 2, 0), sideTitle)}
      {grip('right', at(w.length / 2, 0), sideTitle)}
      {grip('front', at(0, w.depth / 2), t('worktop3d.frontGrip', 'Dra för att ändra överhänget fram'))}
      <Html position={at(0, w.depth / 2)} portal={portal} zIndexRange={Z_RANGE}>
        <div
          data-testid="3d-worktop-row"
          className="pointer-events-auto flex -translate-x-1/2 translate-y-5 flex-col items-center gap-1"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-0.5 whitespace-nowrap rounded-lg border border-gray-200 bg-white p-1 text-[13px] text-gray-700 shadow-lg">
            <span className="px-2 text-[11px] text-gray-500">{t('worktopDetails.worktop', 'Bänkskiva')}</span>
            <RowMeasure testId="3d-worktop-width" label={t('objectDetails.width', 'Bredd')} mm={w.length} title={typeTitle} onCommit={typeWidth} />
            <RowMeasure testId="3d-worktop-depth" label={t('objectDetails.depth', 'Djup')} mm={w.depth} title={typeTitle} onCommit={typeDepth} />
            {canCut && (
              <button
                type="button"
                data-testid="3d-worktop-split"
                aria-pressed={cutting}
                title={t('worktop3d.splitTitle', 'Dela skivan vid en skåpkant, eller slå ihop två skivor')}
                className={`flex items-center gap-1 rounded px-2 py-1 hover:bg-gray-100 ${cutting ? 'bg-blue-50 text-blue-700' : ''}`}
                onClick={() => {
                  setNote(cutting ? null : t('worktop3d.splitHint', 'Klicka på Dela här där skarven ska vara. Esc avbryter.'));
                  setCutting(!cutting);
                }}
              >
                <Scissors className="h-3.5 w-3.5" />
                {t('worktop3d.split', 'Dela')}
              </button>
            )}
          </div>
          {note && (
            <div data-testid="3d-worktop-note" className="max-w-[280px] whitespace-normal rounded bg-white/90 px-2 py-0.5 text-center text-[11px] text-gray-700">
              {note}
            </div>
          )}
        </div>
      </Html>
    </>
  );
}

/**
 * The grips for the worktop selected (Bänkskivedetaljer open). One piece only: an L's overhangs are shared by both
 * pieces and say nothing about which end.
 */
export function SelectedWorktopGrips({ worktops, ids, walls, objects, portal }: {
  worktops: SceneWorktop[];
  ids: string[];
  /** The scene's walls, mm. */
  walls: FloorMapShape[];
  objects: SceneObject[];
  portal: React.MutableRefObject<HTMLElement>;
}) {
  const group = worktops.filter((x) => x.groupIds.some((id) => ids.includes(id)));
  if (group.length !== 1) return null;
  const lines = walls.flatMap((x) => {
    const c = x.coordinates as LineCoordinates;
    return typeof c?.x1 === 'number' ? [{ x1: c.x1, y1: c.y1, x2: c.x2, y2: c.y2, thicknessMM: x.thicknessMM ?? 100 }] : [];
  });
  const standing = objects.map((o) => ({ id: o.id, centerX: o.centerX, centerY: o.centerY, width: o.width, depth: o.depth, rotationDeg: o.rotationDeg, top: o.bottom + o.height }));
  return <WorktopGrips3D key={group[0].groupIds.join('|')} worktop={group[0]} all={worktops} walls={lines} standing={standing} portal={portal} />;
}
