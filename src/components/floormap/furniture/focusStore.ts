/**
 * Which furniture is open in the focus, and which way it is turned: the group's
 * id and how many quarter turns from the side the focus first chose as front.
 */

import { create } from 'zustand';

interface FurnitureFocusState {
  groupId: string | null;
  /** Quarter turns added by "Vänd": which side the front view looks at. */
  turn: number;
  open: (groupId: string) => void;
  close: () => void;
  turnFront: () => void;
}

export const useFurnitureFocus = create<FurnitureFocusState>((set) => ({
  groupId: null,
  turn: 0,
  open: (groupId) => set({ groupId, turn: 0 }),
  close: () => set({ groupId: null }),
  turnFront: () => set((s) => ({ turn: (s.turn + 1) % 4 })),
}));
