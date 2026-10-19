/**
 * "Forma golvytan för hand": the room stops following its walls and gets
 * corner grips (manualShape, the conscious exception of 16 okt). Shared by the
 * room's bar and by "Formen är fel" in the import questions.
 */
import type { FloorMapShape } from '../types';
import { execute } from './core/commands';

export function releaseRoomShape(room: FloorMapShape, label: string): void {
  execute('shapes.update', {
    label,
    changes: [{ id: room.id, updates: { metadata: { ...room.metadata, manualShape: true, boundToWalls: false, autoDetected: undefined, gapBridged: undefined } } }],
  });
}
