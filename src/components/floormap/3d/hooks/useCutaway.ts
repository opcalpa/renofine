import { useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type * as THREE from 'three';
import type { FloorMapShape } from '../../types';
import { wallsOnSightLine } from '../utils/cutaway';

/** How often the sight line is re-checked, and how long a wall stays cut after it leaves it, ms. */
const CHECK_MS = 100;
const LINGER_MS = 150;

const EMPTY = new Set<string>();

/**
 * Walls to draw cut down while orbiting: those the camera looks through to
 * its target. A wall the sight line only grazes stays cut a moment longer,
 * so it does not blink as the camera passes its end.
 */
export function useCutaway(
  walls: FloorMapShape[],
  rooms: FloorMapShape[],
  targetRef: { current: THREE.Vector3 },
  enabled: boolean
): Set<string> {
  const { camera } = useThree();
  const [cut, setCut] = useState<Set<string>>(EMPTY);
  const lastSeen = useRef(new Map<string, number>());
  const lastCheck = useRef(0);

  useFrame(({ clock }) => {
    const now = clock.elapsedTime * 1000;
    if (now - lastCheck.current < CHECK_MS) return;
    lastCheck.current = now;
    if (!enabled) {
      if (cut.size) setCut(EMPTY);
      lastSeen.current.clear();
      return;
    }
    for (const id of wallsOnSightLine(camera.position, targetRef.current, walls, rooms)) lastSeen.current.set(id, now);
    const next = new Set<string>();
    for (const [id, t] of lastSeen.current) {
      if (now - t <= LINGER_MS) next.add(id);
      else lastSeen.current.delete(id);
    }
    if (next.size !== cut.size || [...next].some((id) => !cut.has(id))) setCut(next);
  });

  return cut;
}
