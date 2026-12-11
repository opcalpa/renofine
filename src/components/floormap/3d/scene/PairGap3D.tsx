/**
 * Two things selected in 3D: the free gap between their facing faces, as a line with its figure (Carl 10 dec: the
 * shelves in his own furniture). A double-click on the figure types it; the one picked last moves. Plan mm on x and z,
 * height on y.
 */
import { useState } from 'react';
import { Html, Line } from '@react-three/drei';
import { useFloorMapStore } from '../../store';
import { applyPairGap, currentPairGap } from '../../editor/objects/applyPairGap';

const BLUE = '#2563eb';
const Z_RANGE = [15, 5];
// The figure stands to the right of its line: the lift arrow sits over the middle of the selection.

export function PairGap3D({ portal, title }: { portal: React.MutableRefObject<HTMLElement>; title: string }) {
  useFloorMapStore((s) => s.shapes);
  useFloorMapStore((s) => s.selectedShapeIds);
  const [typing, setTyping] = useState(false);
  const g = currentPairGap();
  if (!g) return null;
  const p = (q: { x: number; y: number; z: number }): [number, number, number] => [q.x, q.z, q.y];
  const a = p(g.from);
  const b = p(g.to);
  const mid: [number, number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  return (
    <group>
      <Line points={[a, b]} color={BLUE} lineWidth={1} depthTest={false} renderOrder={11} />
      <Html position={mid} portal={portal} zIndexRange={Z_RANGE}>
        {typing ? (
          <input
            autoFocus
            type="number"
            min={0}
            step={1}
            defaultValue={g.mm}
            data-testid="3d-pair-gap-input"
            className="pointer-events-auto ml-2 h-6 w-16 -translate-y-1/2 rounded border bg-white px-1 text-right text-xs tabular-nums shadow focus:outline-none focus:ring-1 focus:ring-primary"
            onPointerDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Escape') setTyping(false);
              if (e.key === 'Enter') {
                const n = parseInt(e.currentTarget.value, 10);
                if (Number.isFinite(n) && n >= 0 && n !== g.mm) applyPairGap(n);
                setTyping(false);
              }
            }}
            onBlur={() => setTyping(false)}
          />
        ) : (
          <div
            data-testid="3d-pair-gap"
            title={title}
            className="pointer-events-auto ml-2 -translate-y-1/2 cursor-text whitespace-nowrap bg-white/85 px-1 text-[11px] leading-4 tabular-nums text-blue-600 hover:underline"
            onPointerDown={(e) => e.stopPropagation()}
            onDoubleClick={(e) => {
              e.stopPropagation();
              setTyping(true);
            }}
          >
            {g.mm}
          </div>
        )}
      </Html>
    </group>
  );
}
