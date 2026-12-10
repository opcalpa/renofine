/**
 * The one selected object's name and grips in 3D, drawn as the wall view
 * draws its own: small flat squares of a constant screen size, white with a
 * hairline of ink, only on the selected object and never on hover. While a
 * grip is dragged its measure reads beside it ("600 mm").
 *
 * The squares are DOM over the canvas (drei Html in a portal outside the
 * canvas's own element), so a press on one never reaches the camera or the
 * object under it.
 *
 * The lift is an arrow over the middle of the top, a little above it on the
 * screen so it never sits on the depth or height grip (omdömesmodellen 30
 * nov: lifting is a move, not a measure). Several selected: no name and no
 * grips but each one's arrow, and dragging one lifts or lowers them all by as
 * much ("höj alla överskåp lika mycket", blind review 21 okt).
 */

import { useCallback, useState } from 'react';
import { Html } from '@react-three/drei';
import type { SceneObject } from '../utils/sceneObjects';
import { gripLabel, gripPoints, turnPoint, type GripEdge, type GripWords } from '../utils/objectGrips';
import { useObjectResize } from '../hooks/useObjectResize';
import { useObjectTurn } from '../hooks/useObjectTurn';
import { ObjectSizeFields } from '../../editor/ObjectSizeFields';

interface Props {
  object: SceneObject;
  /** Stands against a wall: its back stays there, and if it hangs above the floor it gets a grip under it. */
  onWall: boolean;
  name: string;
  /** 'all': the one selected object's grips; 'lift': one of several, only the grip under it; 'none': read-only. */
  grips: 'all' | 'lift' | 'none';
  ceilingMM: number;
  portal: React.MutableRefObject<HTMLElement>;
  /** What the readout calls each measure. */
  words: GripWords;
  /** False for what lies on the floor (a rug): nothing to lift. */
  lift?: boolean;
  /** A free object turns by a grip behind it on the floor, as in the plan. */
  turn?: boolean;
  /** Your own board or box: its size stands under the name, and a double-click there types the measures. */
  sized?: boolean;
  /** The row at the click, under the name (3D-ronden 8 dec, D1). */
  row?: React.ReactNode;
  /** A click on the name writes a new one (Carl 10 dec: name your own furniture where you see it). */
  onRename?: (name: string) => void;
  renameTitle?: string;
}

const CURSOR: Record<GripEdge, string> = {
  left: 'ew-resize',
  right: 'ew-resize',
  front: 'ns-resize',
  back: 'ns-resize',
  top: 'ns-resize',
  bottom: 'ns-resize',
};

/** Above the grips and the canvas, below the toolbar and the panels. */
const Z_RANGE = [15, 5];

export function ObjectGrips3D({ object, onWall, name, grips: shown, ceilingMM, portal, words, lift = true, turn = false, sized = false, row, onRename, renameTitle }: Props) {
  const startResize = useObjectResize();
  const startTurn = useObjectTurn();
  const [turning, setTurning] = useState<number | null>(null);
  const [typing, setTyping] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [active, setActive] = useState<{ edge: GripEdge; mm: number; stop?: string } | null>(null);
  const readout = useCallback((edge: GripEdge | null, mm: number, stop?: string) => setActive(edge ? { edge, mm, stop } : null), []);
  const grips = gripPoints(object, onWall)
    .filter((g) => shown === 'all' || (shown === 'lift' && g.edge === 'bottom'))
    .filter((g) => lift || g.edge !== 'bottom');
  const arrow = grips.some((g) => g.edge === 'bottom');

  return (
    <>
      {shown !== 'lift' && <Html
        position={[object.centerX, object.bottom + object.height, object.centerY]}
        portal={portal}
        zIndexRange={Z_RANGE}
        pointerEvents="none"
      >
        <div
          data-testid="3d-selection-name"
          className={`pointer-events-none -translate-x-1/2 ${arrow ? '-translate-y-[calc(100%+44px)]' : '-translate-y-[calc(100%+12px)]'} whitespace-nowrap bg-white/85 px-1 text-center text-[11px] leading-4 text-blue-600`}
        >
          {renaming && onRename ? (
            <input
              autoFocus
              defaultValue={name}
              data-testid="3d-selection-name-input"
              className="pointer-events-auto w-40 rounded border border-blue-300 bg-white px-1 text-center text-[11px] text-gray-800 outline-none"
              onFocus={(e) => e.currentTarget.select()}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Enter') e.currentTarget.blur();
                if (e.key === 'Escape') setRenaming(false);
              }}
              onBlur={(e) => {
                const next = e.currentTarget.value.trim();
                if (renaming && next && next !== name) onRename(next);
                setRenaming(false);
              }}
            />
          ) : onRename ? (
            <span
              data-testid="3d-selection-name-edit"
              title={renameTitle}
              className="pointer-events-auto cursor-text border-b border-dashed border-blue-300 hover:border-blue-600"
              onClick={(e) => {
                e.stopPropagation();
                setRenaming(true);
              }}
            >
              {name}
            </span>
          ) : (
            name
          )}
          {sized && shown === 'all' && !typing && (
            <div
              data-testid="3d-selection-size"
              title={words.typeSize}
              className="pointer-events-auto cursor-text tabular-nums text-gray-700 hover:underline"
              onDoubleClick={(e) => {
                e.stopPropagation();
                setTyping(true);
              }}
            >
              {Math.round(object.width)} × {Math.round(object.depth)} × {Math.round(object.height)} mm
            </div>
          )}
          {typing && (
            <div className="pointer-events-auto mt-0.5">
              <ObjectSizeFields id={object.id} onClose={() => setTyping(false)} />
            </div>
          )}
          {!typing && row}
        </div>
      </Html>}
      {grips.map((g) => g.edge === 'bottom' ? (
          <Html key={g.edge} position={g.at} portal={portal} zIndexRange={Z_RANGE}>
            <div
              data-testid="3d-grip-bottom"
              title={words.lift}
              className="pointer-events-auto flex h-6 w-5 -translate-x-1/2 -translate-y-[calc(100%+10px)] touch-none items-center justify-center"
              style={{ cursor: CURSOR.bottom }}
              onPointerDown={(e) => startResize(g.edge, e.nativeEvent, object, ceilingMM, readout)}
            >
              <svg viewBox="0 0 10 20" className="h-5 w-2.5" aria-hidden>
                <path d="M5 1 L5 19 M1.5 5 L5 1 L8.5 5 M1.5 15 L5 19 L8.5 15" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M5 1 L5 19 M1.5 5 L5 1 L8.5 5 M1.5 15 L5 19 L8.5 15" fill="none" stroke="#111827" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            {active?.edge === g.edge && (
              <div
                data-testid="3d-grip-readout"
                className="pointer-events-none absolute left-3 top-[-44px] whitespace-nowrap bg-white/85 px-1 text-[11px] leading-4 tabular-nums text-gray-900"
              >
                {gripLabel(g.edge, active.mm, words)}{active.stop ? ` · ${active.stop}` : ''}
              </div>
            )}
          </Html>
        ) : (
          <Html key={g.edge} position={g.at} portal={portal} zIndexRange={Z_RANGE}>
            <div
              data-testid={`3d-grip-${g.edge}`}
              className="pointer-events-auto flex h-4 w-4 -translate-x-1/2 -translate-y-1/2 touch-none items-center justify-center"
              style={{ cursor: CURSOR[g.edge] }}
              onPointerDown={(e) => startResize(g.edge, e.nativeEvent, object, ceilingMM, readout)}
            >
              <span className="block h-2 w-2 border border-gray-900 bg-white" />
            </div>
            {active?.edge === g.edge && (
              <div
                data-testid="3d-grip-readout"
                className="pointer-events-none absolute left-2.5 top-[-22px] whitespace-nowrap bg-white/85 px-1 text-[11px] leading-4 tabular-nums text-gray-900"
              >
                {gripLabel(g.edge, active.mm, words)}{active.stop ? ` · ${active.stop}` : ''}
              </div>
            )}
          </Html>
        ))}
      {turn && shown === 'all' && !onWall && (
        <Html position={turnPoint(object)} portal={portal} zIndexRange={Z_RANGE}>
          <div
            data-testid="3d-grip-turn"
            title={words.turn}
            className="pointer-events-auto flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 touch-none items-center justify-center rounded-full border border-gray-900 bg-white"
            style={{ cursor: 'grab' }}
            onPointerDown={(e) => startTurn(e.nativeEvent, object, setTurning)}
          >
            <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" aria-hidden>
              <path d="M13 8a5 5 0 1 1-1.6-3.7 M13 2.5v2.8h-2.8" fill="none" stroke="#111827" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          {turning !== null && (
            <div data-testid="3d-grip-readout" className="pointer-events-none absolute left-4 top-[-22px] whitespace-nowrap bg-white/85 px-1 text-[11px] leading-4 tabular-nums text-gray-900">
              {Math.round(turning)}°
            </div>
          )}
        </Html>
      )}
    </>
  );
}
