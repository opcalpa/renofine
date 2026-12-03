/**
 * A door, window or opening about to be set into a wall in 3D (dom 3 dec § 1.1): it stands in the wall under the
 * pointer, outlined in the selection blue, with the free wall to each end beside it. A click sets it there.
 */
import { Html, Line } from '@react-three/drei';
import type { FloorMapShape } from '../../types';
import { getWallGeometry } from '../utils/geometryBuilder';
import type { OpeningGhost } from '../utils/openingGhost';

const INK = '#2563eb';
const Z_RANGE = [15, 5];
const mm = (v: number) => Math.round(v).toLocaleString('sv-SE');

export function OpeningPlace3D({ wall, ghost, portal }: { wall: FloorMapShape; ghost: OpeningGhost; portal: React.MutableRefObject<HTMLElement> }) {
  const { length, thickness, centerX, centerZ, angle } = getWallGeometry(wall);
  const x0 = ghost.startMM - length / 2;
  const x1 = x0 + ghost.widthMM;
  const y0 = ghost.bottomMM;
  const y1 = ghost.bottomMM + ghost.heightMM;
  const z = thickness / 2 + 2;
  const outline = (side: number): [number, number, number][] => [
    [x0, y0, side * z],
    [x1, y0, side * z],
    [x1, y1, side * z],
    [x0, y1, side * z],
    [x0, y0, side * z],
  ];
  return (
    <group position={[centerX, 0, centerZ]} rotation={[0, -angle, 0]}>
      <mesh position={[(x0 + x1) / 2, (y0 + y1) / 2, 0]} renderOrder={2}>
        <boxGeometry args={[ghost.widthMM, ghost.heightMM, thickness + 6]} />
        <meshBasicMaterial color={INK} transparent opacity={0.18} depthWrite={false} />
      </mesh>
      <Line points={outline(1)} color={INK} lineWidth={1.5} />
      <Line points={outline(-1)} color={INK} lineWidth={1.5} />
      <Html position={[(x0 + x1) / 2, y1 + 120, 0]} portal={portal} zIndexRange={Z_RANGE} pointerEvents="none" center>
        <div data-testid="3d-opening-place-gaps" className="whitespace-nowrap rounded bg-white/95 px-1.5 py-0.5 text-[11px] tabular-nums text-gray-700 shadow">
          ← {mm(ghost.leftMM)} · {mm(ghost.widthMM)} · {mm(ghost.rightMM)} →
        </div>
      </Html>
    </group>
  );
}
