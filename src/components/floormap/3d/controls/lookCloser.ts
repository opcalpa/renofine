import type * as THREE from 'three';
import { create } from 'zustand';

/** "Titta närmare" in a menu: the spot the camera centres on, as a double-click on bare floor does. */
export const useLookCloser = create<{ at: THREE.Vector3 | null; lookAt: (at: THREE.Vector3 | null) => void }>((set) => ({
  at: null,
  lookAt: (at) => set({ at }),
}));
