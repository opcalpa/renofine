/**
 * Code varv 4, F410/F412: the naming card belongs to the step that drew the
 * room. Only a room a step just drew may be asked about (never one Ångra or
 * Gör om brought back), the answer joins that step (one Ångra takes room and
 * name), answering never empties Gör om, and a plan Ångra emptied is not
 * saved as empty while Gör om holds the drawing.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { execute } from '@/components/floormap/editor/core/commands';
import {
  canRedo,
  forgetRoomToName,
  getShapes,
  joinStepThatAdded,
  latestStepAdded,
  mayAskRoomName,
  redo,
  resetHistory,
  undo,
} from '@/components/floormap/editor/core/executor';
import { holdEmptyAfterUndo } from '@/components/floormap/editor/sync/useAutosave';

const memory = new Map<string, string>();
(globalThis as { localStorage?: Storage }).localStorage ??= {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => void memory.set(k, String(v)),
  removeItem: (k: string) => void memory.delete(k),
  clear: () => memory.clear(),
  key: (i: number) => [...memory.keys()][i] ?? null,
  get length() {
    return memory.size;
  },
} as Storage;

function fresh() {
  useFloorMapStore.setState({
    scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: 0.1 },
    currentPlanId: 'plan',
    shapes: [],
  });
  resetHistory();
}

const drawRoom = () => {
  execute('wall.draw', {
    points: [{ x: 0, y: 0 }, { x: 300, y: 0 }, { x: 300, y: 200 }, { x: 0, y: 200 }, { x: 0, y: 0 }],
    thicknessMM: 120,
  });
  const room = getShapes().find((s) => s.type === 'room');
  assert.ok(room, 'the closed loop makes a room');
  return room!;
};

const name = (id: string, roomName: string | undefined) =>
  joinStepThatAdded(id, () => {
    const current = getShapes().find((s) => s.id === id)!;
    execute('shape.update', {
      id,
      updates: { ...(roomName ? { name: roomName } : {}), metadata: { ...current.metadata, needsNaming: undefined } },
    });
  });

test('a drawn room may be asked about; one Ångra or Gör om later it may not', () => {
  fresh();
  const room = drawRoom();
  assert.equal(mayAskRoomName(room.id), true);
  undo();
  redo();
  assert.equal(mayAskRoomName(room.id), false, 'Gör om brings the room back without a question');
  assert.ok(getShapes().find((s) => s.id === room.id)?.metadata?.needsNaming, 'still nameless, just not asked');
});

test('asked once: forgetting it keeps a later step from asking again', () => {
  fresh();
  const room = drawRoom();
  forgetRoomToName(room.id);
  execute('shape.move', { ids: [room.id], dx: 10, dy: 0 });
  assert.equal(mayAskRoomName(room.id), false);
});

test('closing the card (no name) joins the room step: one Ångra takes the room (F412)', () => {
  fresh();
  const room = drawRoom();
  assert.equal(latestStepAdded(room.id), true);
  assert.equal(name(room.id, undefined), true);
  assert.equal(getShapes().find((s) => s.id === room.id)?.metadata?.needsNaming, undefined);
  undo();
  assert.equal(getShapes().length, 0, 'one Ångra: room and walls gone');
  redo();
  const back = getShapes().find((s) => s.id === room.id);
  assert.ok(back);
  assert.equal(back!.metadata?.needsNaming, undefined, 'Gör om brings the answered room, not a question');
});

test('a name joins too, and answering never empties Gör om (F410)', () => {
  fresh();
  const room = drawRoom();
  execute('opening.add', { wallId: getShapes().find((s) => s.type === 'wall')!.id, t: 0.5, kind: 'door' });
  undo(); // the door waits in Gör om
  assert.equal(canRedo(), true);
  assert.equal(name(room.id, 'Kök'), true);
  assert.equal(canRedo(), true, 'the door can still come back');
  redo();
  assert.equal(getShapes().filter((s) => s.type === 'opening').length, 1);
  assert.equal(getShapes().find((s) => s.id === room.id)?.name, 'Kök');
});

test('an answer after other steps is a step of its own', () => {
  fresh();
  const room = drawRoom();
  execute('shape.move', { ids: [room.id], dx: 10, dy: 0 });
  assert.equal(latestStepAdded(room.id), false);
  assert.equal(name(room.id, 'Kök'), false);
  undo();
  assert.equal(getShapes().find((s) => s.id === room.id)?.name !== 'Kök', true, 'Ångra takes back only the name');
});

test('an emptied plan is held from saving while Gör om has the drawing', () => {
  assert.equal(holdEmptyAfterUndo([], true), true);
  assert.equal(holdEmptyAfterUndo([], false), false, 'deleted on purpose: empty is what she meant');
  fresh();
  drawRoom();
  assert.equal(holdEmptyAfterUndo(getShapes(), true), false);
});
