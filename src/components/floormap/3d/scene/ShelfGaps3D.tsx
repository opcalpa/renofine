/**
 * The openings over and under a selected shelf, measured face to face (Carl 1 dec: "mäta avstånd mellan dessa plan ...
 * från ett ytplan till ett annat och inte råkar placera mm fel med musen"). The program picks the faces: up to the
 * shelf or the gable tops above, down to the shelf or the gable bottoms below. A double-click on a figure types the
 * opening, and the shelf moves to make it so (one undo step). Units mm, y up.
 */
import { sceneShapes } from '../isolate';
import { useState } from 'react';
import { Html, Line } from '@react-three/drei';
import { useFloorMapStore } from '../../store';
import { execute } from '../../editor/core/commands';
import { compartmentOf } from '../../editor/objects/boardSnap';
import { objectSizeUpdates } from '../../editor/objects/objectSize';
import { objectAxes } from '../utils/objectGrips';
import type { SceneObject } from '../utils/sceneObjects';

const BLUE = '#2563eb';
const Z_RANGE = [15, 5];

interface Gap {
  side: 'above' | 'below';
  from: number;
  to: number;
}

export function ShelfGaps3D({ object, portal, title }: { object: SceneObject; portal: React.MutableRefObject<HTMLElement>; title: string }) {
  const shapes = useFloorMapStore((s) => s.shapes);
  const [typing, setTyping] = useState<Gap['side'] | null>(null);
  const shape = shapes.find((s) => s.id === object.id);
  const c = shape ? compartmentOf(shape, shapes) : null;
  if (!shape || !c) return null;

  const bottom = object.bottom;
  const top = object.bottom + object.height;
  const above = Math.min(c.ceiling, ...c.shelves.filter((o) => o.bottom >= top - 1).map((o) => o.bottom));
  const below = Math.max(c.floor, ...c.shelves.filter((o) => o.top <= bottom + 1).map((o) => o.top));
  const gaps: Gap[] = [
    { side: 'above' as const, from: top, to: above },
    { side: 'below' as const, from: below, to: bottom },
  ].filter((g) => g.to - g.from >= 1);

  // On the front edge, in its middle: where it is seen.
  const { z } = objectAxes(object.rotationDeg);
  const fx = object.centerX + z.x * (object.depth / 2);
  const fz = object.centerY + z.z * (object.depth / 2);

  const setGap = (side: Gap['side'], mm: number) => {
    const all = sceneShapes(useFloorMapStore.getState().shapes);
    const current = all.find((s) => s.id === object.id);
    if (!current) return;
    const want = side === 'above' ? above - mm - object.height : below + mm;
    // It moves within its opening: never through the shelf above or below.
    const next = Math.round(Math.min(above - object.height, Math.max(below, want)));
    const updates = objectSizeUpdates(current, { bottom: next }, all);
    if (updates) execute('shape.update', { id: object.id, updates });
  };

  return (
    <>
      {gaps.map((g) => {
        const mm = Math.round(g.to - g.from);
        return (
          <group key={g.side}>
            <Line points={[[fx, g.from, fz], [fx, g.to, fz]]} color={BLUE} lineWidth={1} depthTest={false} renderOrder={11} />
            <Line points={[[fx - 15, g.to, fz], [fx + 15, g.to, fz]]} color={BLUE} lineWidth={1} depthTest={false} renderOrder={11} />
            <Html position={[fx, (g.from + g.to) / 2, fz]} portal={portal} zIndexRange={Z_RANGE}>
              {typing === g.side ? (
                <input
                  autoFocus
                  type="number"
                  min={0}
                  step={1}
                  defaultValue={mm}
                  data-testid={`3d-shelf-gap-input-${g.side}`}
                  className="h-6 w-16 -translate-x-1/2 -translate-y-1/2 rounded border bg-white px-1 text-right text-xs tabular-nums shadow focus:outline-none focus:ring-1 focus:ring-primary"
                  onPointerDown={(e) => e.stopPropagation()}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === 'Escape') setTyping(null);
                    if (e.key === 'Enter') {
                      const n = parseInt(e.currentTarget.value, 10);
                      if (Number.isFinite(n) && n !== mm) setGap(g.side, n);
                      setTyping(null);
                    }
                  }}
                  onBlur={() => setTyping(null)}
                />
              ) : (
                <div
                  data-testid={`3d-shelf-gap-${g.side}`}
                  title={title}
                  className="-translate-x-1/2 -translate-y-1/2 cursor-text whitespace-nowrap bg-white/85 px-1 text-[11px] leading-4 tabular-nums text-blue-600 hover:underline"
                  onPointerDown={(e) => e.stopPropagation()}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    setTyping(g.side);
                  }}
                >
                  {mm}
                </div>
              )}
            </Html>
          </group>
        );
      })}
    </>
  );
}
