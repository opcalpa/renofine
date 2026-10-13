/**
 * Daylight: a low afternoon sun from the south-west (the plan's top is north,
 * as the wall view labels it), so light falls in through the windows and the
 * walls and ceilings cast soft shadows into the rooms. A pale sky and a light
 * bounce from the floor fill the rest, so a ceiling in shadow still reads as
 * white — enough to read a room, not a render.
 *
 * The shadow camera is fitted to the plan, so a whole flat stays sharp
 * without wasting the shadow map on empty ground.
 */
import { useMemo } from 'react';
import * as THREE from 'three';

interface Bounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Towards the sun: south (+z) and a little west (−x), about 35° up. */
const SUN_DIR = new THREE.Vector3(-0.35, 0.62, 0.7).normalize();

export function Daylight({ bounds }: { bounds: Bounds | null }) {
  const { position, target, half, far } = useMemo(() => {
    const b = bounds ?? { minX: -5000, maxX: 5000, minZ: -5000, maxZ: 5000 };
    const cx = (b.minX + b.maxX) / 2;
    const cz = (b.minZ + b.maxZ) / 2;
    const span = Math.max(b.maxX - b.minX, b.maxZ - b.minZ, 6000);
    const dist = span * 1.5;
    const t = new THREE.Object3D();
    t.position.set(cx, 0, cz);
    return {
      position: [cx + SUN_DIR.x * dist, SUN_DIR.y * dist, cz + SUN_DIR.z * dist] as [number, number, number],
      target: t,
      half: span * 0.75 + 1500,
      far: dist * 2.5,
    };
  }, [bounds]);

  return (
    <>
      <primitive object={target} />
      <directionalLight
        position={position}
        target={target}
        color="#fff3e0"
        intensity={1.6}
        castShadow
        shadow-mapSize={[4096, 4096]}
        shadow-bias={-0.0004}
        shadow-normalBias={20}
        shadow-camera-near={100}
        shadow-camera-far={far}
        shadow-camera-left={-half}
        shadow-camera-right={half}
        shadow-camera-top={half}
        shadow-camera-bottom={-half}
      />
      <hemisphereLight color="#f3f6fc" groundColor="#ede7dd" intensity={0.95} />
      <ambientLight intensity={0.28} />
    </>
  );
}
