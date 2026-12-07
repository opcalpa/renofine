/**
 * Kopiera utseende (Carl 7 dec: "hur jag i 3D-läge snabbt kan kopiera ett ytlager/material/färg till annat likvärdigt
 * objekt?"): an object's look (kulör, material, front, handtag) picked up once and laid on others, from the same
 * Utseende menu in the plan, the wall view and 3D. Never a measure, never the place: only what the thing looks like.
 * A part of the look the target cannot wear (a front on a sofa) is left alone.
 */
import { create } from 'zustand';
import type { FloorMapShape } from '../types';
import { execute } from '../editor/core/commands';
import { transaction } from '../editor/core/executor';
import { getObjectDef, objectColor, objectGrammarContext } from '../editor/objects/objectModel';
import { hasDoors } from '../objectLibrary/grammar/rules';
import type { FrontSort } from '../objectLibrary/grammar/frontRows';
import { frontOf } from '../details/frontOf';
import { updateRoomItemFinishForShape } from './roomItemLink';
import { roomOf } from './siblings';
import { paintLabel, type PaintSpec } from '@/lib/paintColour';
import { objectPaint } from './objectLook';

export interface CopiedLook {
  /** Whose look it is, for the row that pastes it ("Klistra in utseendet från Överskåp"). */
  fromId: string;
  color: string | null;
  paint: PaintSpec | null;
  material?: string;
  handle?: string;
  /** The front as stored (rows), and the sort it fits: only an object of the same sort takes it. */
  front?: unknown;
  frontSort: FrontSort | null;
}

export const useLookClipboard = create<{ look: CopiedLook | null }>(() => ({ look: null }));

export function copyLook(shape: FloorMapShape, shapes: FloorMapShape[]): CopiedLook {
  // What it looks like as drawn, defaults included: a bar handle and its default front make the target look the same too.
  const spec = getObjectDef(shape)?.grammar;
  const ctx = objectGrammarContext(shape);
  const front = frontOf(shape, shapes);
  const look: CopiedLook = {
    fromId: shape.id,
    color: objectColor(shape),
    paint: objectPaint(shape),
    material: spec?.kind === 'box' ? (ctx.material ?? 'board') : undefined,
    handle: hasDoors(spec) ? (ctx.handle ?? 'bar') : undefined,
    front: front ? { rows: front.rows } : undefined,
    frontSort: front?.sort ?? null,
  };
  useLookClipboard.setState({ look });
  return look;
}

/** Lays the look on every target as one undo step; returns how many changed. */
export function pasteLook(targets: FloorMapShape[], look: CopiedLook, shapes: FloorMapShape[], label: string): number {
  let changed = 0;
  transaction(label, () => {
    for (const s of targets) {
      if (s.id === look.fromId) continue;
      const spec = getObjectDef(s)?.grammar;
      const metadata: Record<string, unknown> = { ...s.metadata, paint: look.paint ?? undefined, finishColor: paintLabel(look.paint) ?? undefined };
      if (look.material && spec?.kind === 'box') metadata.material = look.material;
      if (look.handle && hasDoors(spec)) metadata.handle = look.handle;
      if (look.front !== undefined && look.frontSort && frontOf(s, shapes)?.sort === look.frontSort) metadata.front = look.front;
      execute('shape.update', { id: s.id, updates: { color: look.color ?? 'transparent', metadata } });
      if ((s.metadata?.finishColor ?? undefined) !== metadata.finishColor) {
        void updateRoomItemFinishForShape(s.id, (metadata.finishColor as string | undefined) ?? '').catch(() => undefined);
      }
      changed++;
    }
  });
  return changed;
}

/** The same kind of object in the same room (all the wall units in the kitchen), the object itself left out. */
export function lookAlikes(shape: FloorMapShape, shapes: FloorMapShape[]): FloorMapShape[] {
  const def = getObjectDef(shape);
  const room = roomOf(shape, shapes);
  if (!def || !room) return [];
  return shapes.filter((s) => s.id !== shape.id && getObjectDef(s)?.id === def.id && roomOf(s, shapes)?.id === room.id);
}
