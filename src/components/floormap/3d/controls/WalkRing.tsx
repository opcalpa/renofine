/** A hairline ring on the floor where a click would walk you (dom 15 dec § 2.1). */

import { useEffect, useRef } from 'react';
import type * as THREE from 'three';
import { registerWalkRing } from './walkTo';

export function WalkRing() {
  const ref = useRef<THREE.Mesh>(null);
  useEffect(() => {
    registerWalkRing((p) => {
      const m = ref.current;
      if (!m) return;
      m.visible = !!p;
      if (p) m.position.set(p.x, 4, p.z);
    });
    return () => registerWalkRing(null);
  }, []);
  return (
    <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]} visible={false} raycast={() => null} renderOrder={2}>
      <ringGeometry args={[190, 210, 48]} />
      <meshBasicMaterial color="#1f2937" transparent opacity={0.55} depthWrite={false} />
    </mesh>
  );
}
