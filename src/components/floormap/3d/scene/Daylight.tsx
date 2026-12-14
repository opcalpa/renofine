/**
 * Daylight: a low afternoon sun from the south-west (the plan's top is north,
 * as the wall view labels it) with its shadows, an even grey fill, and a soft
 * neutral key that tells the walls of a corner apart by lightness. Only the sun
 * has a colour, so a painted wall shows its own colour (values and why in
 * utils/lighting.ts, dom 14 dec § 3).
 *
 * The shadow camera is fitted to the plan, so a whole flat stays sharp
 * without wasting the shadow map on empty ground.
 */
import { useMemo } from 'react';
import * as THREE from 'three';
import { AMBIENT, HEMI, KEY, KEY_DIR, SUN, SUN_DIR as SUN_TOWARDS } from '../utils/lighting';

interface Bounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

const SUN_DIR = new THREE.Vector3(...SUN_TOWARDS);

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
        color={SUN.color}
        intensity={SUN.intensity}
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
      <directionalLight position={KEY_DIR.map((v) => v * 10000) as [number, number, number]} color={KEY.color} intensity={KEY.intensity} />
      <hemisphereLight color={HEMI.sky} groundColor={HEMI.ground} intensity={HEMI.intensity} />
      <ambientLight color={AMBIENT.color} intensity={AMBIENT.intensity} />
    </>
  );
}
