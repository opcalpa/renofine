/**
 * Draws what a run of base units shares on the wall in view: the worktop over
 * it, and one plinth under it. The cabinets stay the things you drag; a click
 * on the worktop opens Bänkskivedetaljer for the whole run. The plinth is
 * drawn after the cabinets, over the seams of their own plinth pieces.
 */

import { useMemo } from 'react';
import { Group, Rect } from 'react-konva';
import type { FloorMapShape } from '../types';
import { useEditorUiStore } from '../editor/state/uiStore';
import { wallRelativeToElevation } from '../canvas/utils/wallCoordinates';
import { getUnifiedObjectById } from '../objectLibrary';
import { GrammarShape } from '../objectLibrary/grammar';
import type { Prim } from '../objectLibrary/grammar/types';
import { plinthPrims, worktopColor, worktopOf, worktopRect, worktopRuns, type WallUnit } from './worktops';
import { box } from '../objectLibrary/grammar/prims';
import { slabLookOf } from '../canvas/utils/slabPattern';

interface Props {
  objects: FloorMapShape[];
  wall: FloorMapShape;
  wallX: number;
  wallY: number;
  wallLengthMM: number;
  wallHeightMM: number;
  /** px per mm on the wall view. */
  scale: number;
  zoom: number;
}

function wallUnitsOf(objects: FloorMapShape[], wall: FloorMapShape, wallHeightMM: number, scale = 1, wallX = 0, wallY = 0): WallUnit[] {
  const units: WallUnit[] = [];
  for (const o of objects) {
    const id = o.metadata?.isUnifiedObject ? (o.metadata.unifiedObjectId as string | undefined) : undefined;
    if (!o.wallRelative || !id) continue;
    const pos = wallRelativeToElevation(o.wallRelative, wall, wallHeightMM, 0, scale, wallX, wallY);
    if (!pos) continue;
    const plinth = o.metadata?.plinthMM;
    units.push({
      id: o.id,
      leftMM: (pos.x - wallX) / scale,
      widthMM: pos.width / scale,
      bottomMM: o.wallRelative.elevationBottom ?? 0,
      heightMM: pos.height / scale,
      depthMM: o.wallRelative.depth,
      spec: getUnifiedObjectById(id)?.grammar,
      plinthMM: typeof plinth === 'number' && plinth >= 0 ? plinth : undefined,
      worktop: worktopOf(o.metadata),
    });
  }
  return units;
}

function useWallUnits({ objects, wall, wallX, wallY, wallHeightMM, scale }: Props): WallUnit[] {
  return useMemo(() => wallUnitsOf(objects, wall, wallHeightMM, scale, wallX, wallY), [objects, wall, wallX, wallY, wallHeightMM, scale]);
}

function WallPrims({ prims, wallX, wallY, wallLengthMM, wallHeightMM, scale, zoom, name }: Omit<Props, 'objects' | 'wall'> & { prims: Prim[]; name: string }) {
  if (!prims.length) return null;
  return (
    <GrammarShape
      name={name}
      prims={prims}
      x={wallX}
      y={wallY}
      unitsPerMm={scale}
      screenPxPerMm={scale * zoom}
      w={wallLengthMM}
      h={wallHeightMM}
    />
  );
}

/** Hit band around a thin worktop, in screen pixels: it stays clickable zoomed out. */
const HIT_PX = 8;

export function ElevationWorktops(props: Props & { interactive?: boolean; onPick?: () => void }) {
  const units = useWallUnits(props);
  const runs = useMemo(() => worktopRuns(units), [units]);
  const openIds = useEditorUiStore((s) => s.worktopDetailsIds);
  const { wallX, wallY, wallHeightMM, scale, zoom, interactive, onPick } = props;
  if (!runs.length) return null;
  const pxPerMm = scale * zoom;
  return (
    <Group name="elevation-worktops">
      {runs.map((run) => {
        const r = worktopRect(run, wallHeightMM);
        const splash = run.spec?.splashbackMM ?? 0;
        const look = slabLookOf(run.spec?.material);
        const selected = !!openIds && run.ids.some((id) => openIds.includes(id));
        const pick = () => {
          if (!interactive || !run.ids.length) return;
          onPick?.();
          useEditorUiStore.getState().setWorktopDetailsIds(run.ids);
        };
        return (
          <Group key={run.ids.join('|') || run.leftMM} name="elevation-worktop" x={wallX} y={wallY} scaleX={scale} scaleY={scale}>
            <GrammarShape
              prims={[box(r.w, r.h, { x: r.x, y: r.y })]}
              unitsPerMm={1}
              screenPxPerMm={pxPerMm}
              w={r.w}
              h={Math.max(r.h, 1)}
              color={worktopColor(run.spec)}
            />
            {splash > 0 && (
              // Stänkskiva: the same material up the wall, over the run only (not past its ends).
              <GrammarShape
                prims={[
                  box(run.widthMM, splash, { x: run.leftMM, y: r.y - splash }),
                  ...(look === 'plain' ? [] : [{ t: 'pattern' as const, x: run.leftMM, y: r.y - splash, w: run.widthMM, h: splash, look }]),
                ]}
                seed={run.ids[0]}
                unitsPerMm={1}
                screenPxPerMm={pxPerMm}
                w={run.widthMM}
                h={splash}
                color={worktopColor(run.spec)}
              />
            )}
            {interactive && (
              <Rect
                name="elevation-worktop-hit"
                // The worktop's underside above the floor, mm: what the plinth under the row decides.
                worktopBottomMM={run.bottomMM}
                x={r.x}
                y={r.y}
                width={r.w}
                height={r.h}
                fill="rgba(0,0,0,0.001)"
                stroke={selected ? '#2563eb' : undefined}
                strokeWidth={1.5 / pxPerMm}
                hitStrokeWidth={HIT_PX / pxPerMm}
                strokeHitEnabled
                onMouseDown={(e) => {
                  e.cancelBubble = true;
                }}
                onTouchStart={(e) => {
                  e.cancelBubble = true;
                }}
                onClick={(e) => {
                  e.cancelBubble = true;
                  pick();
                }}
                onTap={(e) => {
                  e.cancelBubble = true;
                  pick();
                }}
                onMouseEnter={(e) => {
                  const c = e.target.getStage()?.container();
                  if (c) c.style.cursor = 'pointer';
                }}
                onMouseLeave={(e) => {
                  const c = e.target.getStage()?.container();
                  if (c) c.style.cursor = '';
                }}
              />
            )}
          </Group>
        );
      })}
    </Group>
  );
}

export function ElevationPlinths(props: Props) {
  const units = useWallUnits(props);
  const prims = useMemo(() => plinthPrims(units, props.wallHeightMM), [units, props.wallHeightMM]);
  return <WallPrims {...props} prims={prims} name="elevation-plinths" />;
}
