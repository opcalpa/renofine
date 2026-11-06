/**
 * What waits on you from site, as notes on the plan (beslut-fable-2026-11-06 § 2): one note per task
 * with something undecided (a question, a purchase, hours, a "klart" to look at), on the task's object
 * or room. The note goes when the thing is decided, never because someone looked. Same shape as an
 * instruction, so one layout places both and they never cross.
 */
import type { FloorMapShape } from '../../types';
import { shapeBounds } from '../geometry/bounds';
import type { Instruction } from './callouts';

export const WAIT_PREFIX = 'wait:';
export const waitingTaskId = (id: string) => (id.startsWith(WAIT_PREFIX) ? id.slice(WAIT_PREFIX.length) : null);

export interface WaitingCard {
  taskId: string | null;
  authorName: string;
  context: string | null;
  text: string;
  parts: { kind: 'question' | 'purchase' | 'hours' | 'review'; purchase?: { name: string }; hours?: { value: number } }[];
}

export interface WaitingWhere {
  /** rooms row ids per task (tasks.room_id + room_ids). */
  roomsByTask: Map<string, string[]>;
  /** Drawn objects per task (room_items.task_id → floor_map_shape_id). */
  shapesByTask: Map<string, string[]>;
}

const MAX_CHARS = 90;
const clip = (s: string) => (s.length > MAX_CHARS ? `${s.slice(0, MAX_CHARS - 1).trimEnd()}…` : s);

/** One line for what a card asks, in words: the worker's own when there are any. */
export function waitingText(card: WaitingCard, say: (key: string, fallback: string, opts?: Record<string, unknown>) => string): string {
  const who = card.authorName ? `${card.authorName}: ` : '';
  if (card.text.trim()) return clip(`${who}${card.text.trim()}`);
  const p = card.parts[0];
  if (!p) return who;
  if (p.kind === 'review') return `${who}${say('floormap.waiting.review', 'Klart, väntar på att du tittar')}`;
  if (p.kind === 'purchase') return `${who}${say('floormap.waiting.purchase', 'Inköp att godkänna: {{name}}', { name: p.purchase?.name ?? '' })}`;
  if (p.kind === 'hours') return `${who}${say('floormap.waiting.hours', '{{count}} tim att godkänna', { count: p.hours?.value ?? 0 })}`;
  return `${who}${say('floormap.waiting.question', 'En fråga')}`;
}

/** Where on this plan a task is: its object if it has one drawn, else its first room drawn on the plan. */
export function taskAnchorShape(taskId: string, shapes: FloorMapShape[], planId: string | null, where: WaitingWhere): FloorMapShape | null {
  const onPlan = (s: FloorMapShape) => !s.hidden && s.shapeViewMode !== 'elevation' && (!planId || !s.planId || s.planId === planId);
  const objectIds = new Set(where.shapesByTask.get(taskId) ?? []);
  const object = objectIds.size ? shapes.find((s) => objectIds.has(s.id) && onPlan(s)) : undefined;
  if (object) return object;
  for (const roomId of where.roomsByTask.get(taskId) ?? []) {
    const room = shapes.find((s) => s.type === 'room' && s.roomId === roomId && onPlan(s));
    if (room) return room;
  }
  return null;
}

/** Every task with something waiting, as a note on the plan. A task drawn nowhere on this plan has no note (it is still in Från fältet). */
export function waitingOf(
  cards: WaitingCard[],
  shapes: FloorMapShape[],
  planId: string | null,
  where: WaitingWhere,
  say: (key: string, fallback: string, opts?: Record<string, unknown>) => string,
): Instruction[] {
  const byTask = new Map<string, WaitingCard[]>();
  for (const c of cards) {
    if (!c.taskId) continue;
    byTask.set(c.taskId, [...(byTask.get(c.taskId) ?? []), c]);
  }
  const out: Instruction[] = [];
  for (const [taskId, list] of byTask) {
    const shape = taskAnchorShape(taskId, shapes, planId, where);
    const b = shape ? shapeBounds(shape) : null;
    if (!b) continue;
    const more = list.length > 1 ? ` ${say('floormap.waiting.more', '(+{{count}} till)', { count: list.length - 1 })}` : '';
    out.push({
      shapeId: `${WAIT_PREFIX}${taskId}`,
      label: [say('floormap.waiting.label', 'Väntar på dig'), list[0].context].filter(Boolean).join(' · '),
      text: `${waitingText(list[0], say)}${more}`,
      anchor: { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 },
    });
  }
  return out;
}
