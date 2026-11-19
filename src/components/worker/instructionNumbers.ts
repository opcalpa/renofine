/**
 * The worker's sheet of a room, as the plan's margin has it (work-instructions-callout-layer steg 2):
 * every object with a written instruction gets a number on the drawing and a row in a list under it.
 * Floor objects first in reading order (top to bottom, left to right), then wall objects wall by wall.
 */
import type { FloorPlanObject, WallObject } from './roomObjectShared';

/** A room's or a wall's written instruction from the drawing (no marker: it is about the whole room or wall). */
/** A wall's centre line in the plan's units, the same as the rooms' points. */
export interface WallLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface PlanNote {
  kind: 'room' | 'wall';
  text: string;
  /** The worker's language, when it is not the drawing's. */
  translatedText?: string | null;
  /** The room it is in, on a whole-job sheet where notes from every room stand in one list. */
  place?: string | null;
  /** The room (rooms.id) and, for a wall's note, the wall's shape id: what the card's picture shows. */
  roomId?: string | null;
  wallId?: string | null;
  /** A wall's note: where the wall is (plan units) and its length, so the picture can show which wall. */
  wallLine?: WallLine;
  wallLengthMM?: number;
  /** The firm's photos on the note, and which picture shows first. */
  instructionPhotos?: { url: string }[];
  instructionFirst?: string;
}

export interface NumberedInstruction {
  id: string;
  n: number;
  title: string;
  text: string;
  /** The text as written, when `text` is its translation. */
  original?: string;
}

/** `null` = the whole plan (a job without a room): every object with an instruction, in every room. */
export function numberedInstructions(roomId: string | null, floor: FloorPlanObject[] = [], wall: WallObject[] = []): NumberedInstruction[] {
  const has = (o: { roomId: string | null; notes: string | null }) => (roomId === null || o.roomId === roomId) && !!o.notes?.trim();
  const onFloor = floor.filter(has).sort((a, b) => a.y - b.y || a.x - b.x);
  const onWalls = wall.filter(has).sort((a, b) => a.wallId.localeCompare(b.wallId) || a.distanceFromWallStart - b.distanceFromWallStart);
  return [...onFloor, ...onWalls].map((o, i) => {
    const original = o.notes!.trim();
    const translated = o.translatedNotes?.trim();
    return { id: o.id, n: i + 1, title: o.title, text: translated || original, ...(translated ? { original } : {}) };
  });
}
