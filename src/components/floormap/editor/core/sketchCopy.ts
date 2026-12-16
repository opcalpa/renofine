/**
 * A copy draws, it never touches the project (Carl 16 dec: "utan att detta stör data i projektet i övrigt").
 *
 * A room copied with Cmd+C/Cmd+V, Cmd+D or Option-drag, on the same plan or another, is a room on the drawing
 * with its own floor and measures, and it remembers which room it was copied from. It gets no row in the
 * project's rooms, takes no project room by its name, and so moves no work, purchase, budget or quantity there,
 * until someone says "Gör till eget rum" in its menu.
 */
import type { FloorMapShape } from '../../types';

/**
 * Turn a fresh copy into a sketch: no link to the original's project room, a note of where it came from. Every part
 * notes it, walls and openings too, so a copy can show its original and go back to it (originals/originalParts.ts). A copy of a
 * copy points to the first original.
 */
export function asSketchCopy(copy: FloorMapShape, original: FloorMapShape): void {
  delete copy.roomId;
  const copiedFrom = original.metadata?.copiedFrom ?? original.id;
  if (copy.type !== 'room') {
    copy.metadata = { ...copy.metadata, copiedFrom };
    return;
  }
  const metadata: Record<string, unknown> = { ...copy.metadata, copiedFrom };
  delete metadata.needsNaming;
  delete metadata.autoRow;
  copy.metadata = metadata as FloorMapShape['metadata'];
}

/** A room drawn as a copy, not yet the project's own. */
export const isSketchCopy = (shape: FloorMapShape): boolean =>
  shape.type === 'room' && !shape.roomId && typeof shape.metadata?.copiedFrom === 'string';

/** "Gör till eget rum": the copy becomes a room of the project, and gets its row like any drawn room. */
export function ownRoomUpdates(room: FloorMapShape): Partial<FloorMapShape> {
  const metadata = { ...room.metadata };
  delete metadata.copiedFrom;
  return { metadata };
}
