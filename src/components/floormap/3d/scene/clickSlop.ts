import type { ThreeEvent } from '@react-three/fiber';

/**
 * Pixels the pointer may travel between press and release and still count as
 * a click. Every drag that looks around ends in a click on whatever lies under
 * the cursor; without this, orbiting the camera toggled the selection — and a
 * selected floor painted itself pale blue — on every move.
 */
const CLICK_SLOP_PX = 4;

export const wasDrag = (e: ThreeEvent<MouseEvent>) => e.delta > CLICK_SLOP_PX;
