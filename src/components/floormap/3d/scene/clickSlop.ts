import type { ThreeEvent } from '@react-three/fiber';

/**
 * Pixels the pointer may travel between press and release and still count as
 * a click. Every drag that looks around ends in a click on whatever lies under
 * the cursor; without this, orbiting the camera toggled the selection — and a
 * selected floor painted itself pale blue — on every move.
 */
export const CLICK_SLOP_PX = 4;

/**
 * What the pointer is doing in the scene, shared by the camera, the object
 * drag and placement: while an object is dragged the camera stands still, and
 * the click that ends a drag or a placement selects nothing else.
 */
export const sceneGesture = { objectDragging: false, placing: false, swallowUntil: 0 };

/** The next click (within a moment) belongs to the gesture that just ended. */
export const swallowClick = () => {
  sceneGesture.swallowUntil = performance.now() + 250;
};

export const clickSwallowed = () => performance.now() < sceneGesture.swallowUntil;

export const wasDrag = (e: ThreeEvent<MouseEvent>) => e.delta > CLICK_SLOP_PX || clickSwallowed();
