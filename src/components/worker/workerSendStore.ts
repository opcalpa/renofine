/**
 * Which of the worker's two sheets is open (beslut-fable-2026-11-18-hantverkarens-sida § 9): Fråga or
 * Rapportera, and what a question is about when it starts on an instruction ("Kök › Vägg mot hall").
 * One store, so the lap deep in a room card can open the sheet that lives once on the page.
 */
import { create } from 'zustand';

export interface AskAbout {
  /** The instruction's way, as the lap shows it: "Kök › Vägg mot hall". */
  label: string;
  /** The job the instruction belongs to, when the card knows it: the line lands on that job's thread. */
  taskId: string | null;
}

interface WorkerSendState {
  mode: 'report' | 'ask' | null;
  about: AskAbout | null;
  /** The instruction on screen now: Fråga at the bottom starts about it, one tap to drop. */
  current: AskAbout | null;
  setCurrent: (current: AskAbout | null) => void;
  openReport: () => void;
  openAsk: (about?: AskAbout | null) => void;
  dropAbout: () => void;
  close: () => void;
}

export const useWorkerSend = create<WorkerSendState>((set) => ({
  mode: null,
  about: null,
  current: null,
  setCurrent: (current) => set({ current }),
  openReport: () => set({ mode: 'report', about: null }),
  openAsk: (about) => set((s) => ({ mode: 'ask', about: about === undefined ? s.current : about })),
  dropAbout: () => set({ about: null }),
  close: () => set({ mode: null, about: null }),
}));
