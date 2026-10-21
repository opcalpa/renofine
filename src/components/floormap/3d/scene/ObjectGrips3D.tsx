/**
 * The one selected object's name and grips in 3D, drawn as the wall view
 * draws its own: small flat squares of a constant screen size, white with a
 * hairline of ink, only on the selected object and never on hover. While a
 * grip is dragged its measure reads beside it ("600 mm").
 *
 * The squares are DOM over the canvas (drei Html in a portal outside the
 * canvas's own element), so a press on one never reaches the camera or the
 * object under it.
 */

import { useCallback, useState } from 'react';
import { Html } from '@react-three/drei';
import type { SceneObject } from '../utils/sceneObjects';
import { gripLabel, gripPoints, type GripEdge } from '../utils/objectGrips';
import { useObjectResize } from '../hooks/useObjectResize';

interface Props {
  object: SceneObject;
  /** Stands against a wall: its back stays there, and if it hangs above the floor it gets a grip under it. */
  onWall: boolean;
  name: string;
  /** Read-only or several selected: the name only, no grips. */
  showGrips: boolean;
  ceilingMM: number;
  portal: React.MutableRefObject<HTMLElement>;
  /** "över golvet", after the underside grip's measure. */
  aboveFloor: string;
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

export function ObjectGrips3D({ object, onWall, name, showGrips, ceilingMM, portal, aboveFloor }: Props) {
  const startResize = useObjectResize();
  const [active, setActive] = useState<{ edge: GripEdge; mm: number } | null>(null);
  const readout = useCallback((edge: GripEdge | null, mm: number) => setActive(edge ? { edge, mm } : null), []);
  const grips = gripPoints(object, onWall);

  return (
    <>
      <Html
        position={[object.centerX, object.bottom + object.height, object.centerY]}
        portal={portal}
        zIndexRange={Z_RANGE}
        pointerEvents="none"
      >
        <div
          data-testid="3d-selection-name"
          className="pointer-events-none -translate-x-1/2 -translate-y-[calc(100%+12px)] whitespace-nowrap bg-white/85 px-1 text-[11px] leading-4 text-blue-600"
        >
          {name}
        </div>
      </Html>
      {showGrips &&
        grips.map((g) => (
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
                {gripLabel(g.edge, active.mm, aboveFloor)}
              </div>
            )}
          </Html>
        ))}
    </>
  );
}
