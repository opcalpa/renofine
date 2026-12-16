/**
 * Lägg in: what was added and is waiting in the sheet, and the photos handed on to Foton fyller rummet.
 * One store, so the toolbar, a drop on the plan and the room panel all reach the same sheet.
 */
import { create } from 'zustand';
import { useRenaidaStore } from '@/stores/renaidaStore';
import { useDrawingHandoff } from '../editor/state/drawingHandoff';
import { useFloorMapStore } from '../store';
import type { AddedFile } from './sortAdded';
import type { ListingFacts } from './listingFacts';

interface AddState {
  /** The sheet's heaps; null = the sheet is closed. */
  sorted: AddedFile[] | null;
  /** Where on the plan the files were let go (a drawing lands there), and the room they fell on. */
  at?: { x: number; y: number };
  room?: string;
  /** The room is the one marked on the plan, not the one the files fell on: the photos may still say otherwise. */
  roomSoft?: boolean;
  /** The files came from a listing link, not from the owner's own hand: the link brings its drawing every time. */
  fromLink?: boolean;
  /** Photos handed to Foton fyller rummet; drawings wait until it closes, so two dialogs never stack. */
  photos: { files: File[]; room?: string; roomSoft?: boolean } | null;
  laterDrawings: File[];
  /**
   * Photos that came with a drawing into a plan without rooms (a listing link, a folder): a photo is read
   * against the rooms on the plan, so they wait until the drawing is in and are then offered (LaterPhotos).
   */
  laterPhotos: File[];
  /** The project (route) the waiting photos came for: never offered in another home (kodgranskning 13 dec). */
  laterPhotosFor: string | null;
  /** They wait for an account, not for the drawing: the visitor saves the drawing first, and they follow to its project. */
  laterNeedsAccount: boolean;
  waitForAccount: (files: File[]) => void;
  dropLaterPhotos: () => void;
  /** What the listing's text said (Ur annonsen): kept until the drawing is in and the owner has answered. Not set by anything yet. */
  listing: ListingFacts | null;
  setListing: (facts: ListingFacts | null) => void;
  dropListing: () => void;
  open: (sorted: AddedFile[], where?: { at?: { x: number; y: number }; room?: string; roomSoft?: boolean; fromLink?: boolean }) => void;
  setSorted: (sorted: AddedFile[]) => void;
  close: () => void;
  /** Lägg in N: each heap to its road. */
  commit: () => void;
  openPhotos: (files: File[], room?: string) => void;
  closePhotos: () => void;
}

const handDrawings = (files: File[], at?: { x: number; y: number }) => {
  if (files.length) useDrawingHandoff.getState().hand(files.map((file) => ({ kind: 'file' as const, file, at, via: 'button' as const })));
};

export const useAddStore = create<AddState>((set, get) => ({
  sorted: null,
  photos: null,
  laterDrawings: [],
  laterPhotos: [],
  laterPhotosFor: null,
  laterNeedsAccount: false,
  waitForAccount: (files) => set({ laterPhotos: files, laterPhotosFor: projectOfPath(window.location.pathname), laterNeedsAccount: true }),
  dropLaterPhotos: () => set({ laterPhotos: [], laterPhotosFor: null, laterNeedsAccount: false }),
  listing: null,
  setListing: (listing) => set({ listing }),
  dropListing: () => set({ listing: null }),
  open: (sorted, where) => set({ sorted, at: where?.at, room: where?.room, roomSoft: where?.roomSoft, fromLink: !!where?.fromLink }),
  setSorted: (sorted) => set({ sorted }),
  close: () => set({ sorted: null }),
  commit: () => {
    const { sorted, at, room, roomSoft } = get();
    if (!sorted) return;
    const of = (k: AddedFile['kind']) => sorted.filter((f) => f.kind === k).map((f) => f.file);
    const drawings = of('drawing');
    const photos = [...of('photos'), ...of('unsure')];
    const receipts = of('receipt');
    set({ sorted: null });
    if (receipts.length) {
      // Receipts and offers: Renaida's document reading, as the paperclip in her chat does.
      useRenaidaStore.getState().setPendingShareFiles(receipts);
      useRenaidaStore.getState().setPanelOpen(true);
    }
    const { shapes, currentPlanId } = useFloorMapStore.getState();
    const hasRooms = shapes.some((s) => s.type === 'room' && !s.metadata?.detached && (!currentPlanId || !s.planId || s.planId === currentPlanId));
    if (photos.length && drawings.length && !hasRooms && !room) {
      set({ laterPhotos: photos, laterPhotosFor: projectOfPath(window.location.pathname), laterNeedsAccount: false });
      handDrawings(drawings, at);
    } else if (photos.length) set({ photos: { files: photos, room, roomSoft }, laterDrawings: drawings });
    else handDrawings(drawings, at);
  },
  openPhotos: (files, room) => set({ photos: { files, room } }),
  closePhotos: () => {
    const { laterDrawings, at } = get();
    set({ photos: null, laterDrawings: [] });
    handDrawings(laterDrawings, at);
  },
}));

/** The project id in a /projects/:id route, else null. */
export const projectOfPath = (path: string): string | null => /^\/projects\/([^/]+)/.exec(path)?.[1] ?? null;
