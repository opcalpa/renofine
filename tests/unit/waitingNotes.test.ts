/**
 * The plan marks what waits on you from site on the task's object or room
 * (beslut-fable-2026-11-06 § 2): one note per task, none for a task drawn nowhere.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { waitingOf, waitingTaskId, waitingText, type WaitingCard } from '@/components/floormap/editor/instructions/waiting';
import type { FloorMapShape } from '@/components/floormap/types';

const say = (_k: string, fallback: string, opts?: Record<string, unknown>) =>
  fallback.replace(/\{\{(\w+)\}\}/g, (_m, k) => String(opts?.[k] ?? ''));

const room = { id: 'r1', type: 'room', roomId: 'room-bath', planId: 'p1', coordinates: { points: [{ x: 0, y: 0 }, { x: 2000, y: 0 }, { x: 2000, y: 2000 }, { x: 0, y: 2000 }] } } as unknown as FloorMapShape;
const wc = { id: 'o1', type: 'freehand', planId: 'p1', coordinates: { points: [{ x: 100, y: 100 }, { x: 500, y: 100 }, { x: 500, y: 700 }, { x: 100, y: 700 }] } } as unknown as FloorMapShape;

const card = (taskId: string | null, text: string, kind: WaitingCard['parts'][0]['kind'] = 'question'): WaitingCard => ({
  taskId, authorName: 'Jonas', context: 'Kakel badrum', text, parts: [{ kind }],
});
const where = { roomsByTask: new Map([['t1', ['room-bath']], ['t2', ['room-elsewhere']]]), shapesByTask: new Map<string, string[]>() };

test('a waiting task is noted on its room, once, with the worker\'s words', () => {
  const notes = waitingOf([card('t1', 'Kaklet bakom WC:n är sprucket'), card('t1', '', 'hours')], [room], 'p1', where, say);
  assert.equal(notes.length, 1);
  assert.equal(waitingTaskId(notes[0].shapeId), 't1');
  assert.equal(notes[0].text, 'Jonas: Kaklet bakom WC:n är sprucket (+1 till)');
  assert.equal(notes[0].label, 'Väntar på dig · Kakel badrum');
  assert.deepEqual(notes[0].anchor, { x: 1000, y: 1000 });
});

test('the task\'s drawn object wins over its room', () => {
  const notes = waitingOf([card('t1', 'x')], [room, wc], 'p1', { ...where, shapesByTask: new Map([['t1', ['o1']]]) }, say);
  assert.deepEqual(notes[0].anchor, { x: 300, y: 400 });
});

test('no note for a task not drawn on this plan, or a report without a task', () => {
  assert.equal(waitingOf([card('t2', 'x'), card(null, 'y')], [room], 'p1', where, say).length, 0);
  assert.equal(waitingOf([card('t1', 'x')], [room], 'other-plan', where, say).length, 0);
});

test('a card without words says what it asks', () => {
  assert.equal(waitingText(card('t1', '', 'review'), say), 'Jonas: Klart, väntar på att du tittar');
  assert.equal(waitingText({ ...card('t1', ''), parts: [{ kind: 'purchase', purchase: { name: 'Fog' } }] }, say), 'Jonas: Inköp att godkänna: Fog');
});
