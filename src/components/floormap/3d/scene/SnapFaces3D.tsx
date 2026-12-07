/**
 * The face a dragged thing will lie against, lit while the hand is still down (domen 1 dec: "snäppens problem i 3D är
 * att målet är osynligt"): a thin blue pane on the face it snapped to, gone when it is let go. Units mm, y up.
 */
import { DoubleSide } from 'three';
import { Html, Line } from '@react-three/drei';
import { create } from 'zustand';
import type { SnapFace } from '../../editor/objects/objectSnap';
import { worldPerMm } from '../../editor/core/units';

/** What a dragged thing stopped against, said at its top (dom 7 dec rule 5): scene mm, y up. */
export interface StopLabel3D {
  text: string;
  at: [number, number, number];
}

export const useSnapFaces3D = create<{ faces: SnapFace[]; stop: StopLabel3D | null; set: (faces: SnapFace[]) => void; setStop: (stop: StopLabel3D | null) => void }>((set) => ({
  faces: [],
  stop: null,
  set: (faces) => set((st) => (st.faces.length === 0 && faces.length === 0 ? st : { faces })),
  setStop: (stop) => set((st) => (st.stop === null && stop === null ? st : st.stop && stop && st.stop.text === stop.text && st.stop.at.every((v, i) => v === stop.at[i]) ? st : { stop })),
}));

const BLUE = '#2563eb';

export function SnapFaces3D() {
  const faces = useSnapFaces3D((s) => s.faces);
  const stop = useSnapFaces3D((s) => s.stop);
  if (!faces.length && !stop) return null;
  const ppm = worldPerMm();
  return (
    <>
      {faces.map((f, i) => {
        const at = f.at / ppm;
        const mid = (f.from + f.to) / 2 / ppm;
        const span = Math.max(1, (f.to - f.from) / ppm);
        const height = Math.max(1, f.top - f.bottom);
        const y = (f.bottom + f.top) / 2;
        const position: [number, number, number] = f.axis === 'x' ? [at, y, mid] : [mid, y, at];
        const rotation: [number, number, number] = f.axis === 'x' ? [0, Math.PI / 2, 0] : [0, 0, 0];
        // The frame is drawn over everything: once the thing lies against the face, it covers the pane itself.
        const w = span / 2;
        const h = height / 2;
        const frame: [number, number, number][] = [[-w, -h, 0], [w, -h, 0], [w, h, 0], [-w, h, 0], [-w, -h, 0]];
        return (
          <group key={i} position={position} rotation={rotation}>
            <mesh renderOrder={10}>
              <planeGeometry args={[span, height]} />
              <meshBasicMaterial color={BLUE} transparent opacity={0.28} side={DoubleSide} depthWrite={false} />
            </mesh>
            <Line points={frame} color={BLUE} lineWidth={2.5} depthTest={false} renderOrder={11} />
          </group>
        );
      })}
      {stop && (
        <Html position={stop.at} zIndexRange={[15, 5]}>
          <div data-testid="3d-stop-label" className="pointer-events-none -translate-x-1/2 -translate-y-full whitespace-nowrap bg-white/85 px-1 text-[11px] leading-4 text-gray-900">
            {stop.text}
          </div>
        </Html>
      )}
    </>
  );
}
