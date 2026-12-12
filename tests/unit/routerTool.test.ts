/**
 * Renaida's router tool (2026-11-04): the strict schema and the reshaping of its
 * arguments into what normalizeProposals reads. supabase/functions/_shared/routerTool.ts.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildProposeTool, toRawProposals, dropRepeatedProjectNotes, dropIdenticalProposals, dropUnknownRepeatingAPurchase, dropRoomsTheUnknownNames, unknownWithCandidatesToPick, mergeSplitPicks } from '../../supabase/functions/_shared/routerTool';

const ctx = {
  rooms: [{ id: 'r-bath', name: 'Badrum' }],
  tasks: [{ id: 't-tile', title: 'Kakelsättning badrum' }],
  members: [{ id: 'm-ahmed', name: 'Ahmed' }],
};

const note = (target: string, targetId: string, text: string) => ({ summary: '', action: { type: 'add_note', target, targetId, text } });

test('ids are enums over the project', () => {
  const tool = buildProposeTool(ctx) as { function: { parameters: { $defs: Record<string, { enum?: string[] }> } } };
  const defs = tool.function.parameters.$defs;
  assert.deepEqual(defs.TaskId.enum, ['t-tile']);
  assert.deepEqual(defs.RoomId.enum, ['r-bath']);
  assert.deepEqual(defs.MemberId.enum, ['m-ahmed']);
});

test('an empty project has no task, room or member actions', () => {
  const tool = buildProposeTool({ rooms: [], tasks: [], members: [] });
  const json = JSON.stringify(tool);
  assert.ok(!json.includes('"update_task"'));
  assert.ok(!json.includes('"assign_task"'));
  assert.ok(!json.includes('$defs'));
});

test('a homeowner gets no quote or rate actions', () => {
  const json = JSON.stringify(buildProposeTool({ ...ctx, userType: 'homeowner' }));
  assert.ok(!json.includes('"open_feature"'));
  assert.ok(!json.includes('"set_default_rate"'));
});

test('null means "not said", except in changes where it clears', () => {
  const [p] = toRawProposals({
    proposals: [{
      summary: 's', confidence: 1, matchConfidence: null, candidateTaskIds: [],
      action: { type: 'update_task', taskId: 't-tile', changes: [{ field: 'due_date', value: null }, { field: 'budget', value: '15000' }] },
    }, {
      summary: 'k', confidence: 1, matchConfidence: null, candidateTaskIds: [],
      action: { type: 'create_purchase', roomId: null, item: 'Spikar', quantity: null, unit: null },
    }],
  });
  assert.deepEqual(p.action, { type: 'update_task', taskId: 't-tile', changes: { due_date: null, budget: 15000 } });
  assert.ok(!('matchConfidence' in p));
  const [, purchase] = toRawProposals({ proposals: [{ action: { type: 'create_purchase', roomId: null, item: 'Spikar', quantity: null, unit: null } }, { action: { type: 'create_purchase', roomId: null, item: 'Spikar', quantity: null, unit: null } }] });
  assert.deepEqual(purchase.action, { type: 'create_purchase', item: 'Spikar' });
});

test('a room instruction repeated on the project is dropped', () => {
  const out = dropRepeatedProjectNotes([
    note('room', 'r-bath', 'Inga arbeten där före den 15:e.'),
    note('project', 'project', 'Inga arbeten i badrummet före den 15:e.'),
  ]);
  assert.equal(out.length, 1);
  assert.equal((out[0].action as { target: string }).target, 'room');
});

test('a different project note stays', () => {
  const out = dropRepeatedProjectNotes([
    note('room', 'r-bath', 'Inga arbeten där före den 15:e.'),
    note('project', 'project', 'Containern hämtas på fredag.'),
  ]);
  assert.equal(out.length, 2);
});

test('a project note alone stays', () => {
  assert.equal(dropRepeatedProjectNotes([note('project', 'project', 'Nyckeln ligger hos grannen.')]).length, 1);
});

test('an identical proposal is kept once, a different one stays', () => {
  const quote = { summary: 'a', action: { type: 'open_feature', feature: 'new_quote', label: 'Ny offert' } };
  const same = { summary: 'b', action: { label: 'Ny offert', type: 'open_feature', feature: 'new_quote' } };
  const tiles = { summary: 'c', action: { type: 'create_purchase', item: 'Klinker', quantity: 10 } };
  const moreTiles = { summary: 'd', action: { type: 'create_purchase', item: 'Klinker', quantity: 12 } };
  assert.equal(dropIdenticalProposals([quote, same, tiles, moreTiles]).length, 3);
});

test('a purchase without its room is dropped when the same purchase names the room', () => {
  const out = dropIdenticalProposals([
    { summary: 'a', action: { type: 'create_purchase', roomId: 'r-bath', item: 'Klinker', quantity: 10, unit: 'kvm' } },
    { summary: 'b', action: { type: 'create_purchase', item: 'Klinker', quantity: 10, unit: 'kvm' } },
  ]);
  assert.equal(out.length, 1);
  assert.equal((out[0].action as { roomId?: string }).roomId, 'r-bath');
});

test('unknown naming two existing tasks becomes a pick between them', () => {
  const ids = new Set(['t-a', 't-b']);
  const done = unknownWithCandidatesToPick([{ summary: 's', candidateTaskIds: ['t-a', 't-b'], action: { type: 'unknown', rawText: 'x', reason: 'y', taskTitle: 'Spackling', workDone: true } }], ids);
  assert.deepEqual(done[0].action, { type: 'set_progress', taskId: 't-a', progress: 100 });
  assert.ok((done[0].matchConfidence as number) < 0.7);
  const notDone = unknownWithCandidatesToPick([{ summary: 's', candidateTaskIds: ['t-a', 't-b'], action: { type: 'unknown', rawText: 'x', reason: 'y', taskTitle: 'Spackling' } }], ids);
  assert.deepEqual(notDone[0].action, { type: 'unknown', rawText: 'x', reason: 'y' });
  const noTask = unknownWithCandidatesToPick([{ summary: 's', candidateTaskIds: [], action: { type: 'unknown', rawText: 'x', reason: 'y', taskTitle: 'Golvvärme', workDone: true } }], ids);
  assert.equal((noTask[0].action as { taskTitle?: string }).taskTitle, 'Golvvärme');
});

test('an unknown that only repeats a purchase in the same answer is dropped', () => {
  const buy = { summary: '', action: { type: 'create_purchase', roomId: 'r-bath', item: 'Klinker', quantity: 12, unit: 'kvm' } };
  const same = { summary: '', action: { type: 'unknown', rawText: 'klinker till badrummet', reason: 'oklart' } };
  assert.deepEqual(dropUnknownRepeatingAPurchase([buy, same]), [buy]);
});

test('an unknown that says something more, or reports work, stays beside the purchase', () => {
  const buy = { summary: '', action: { type: 'create_purchase', roomId: null, item: 'klinker', quantity: null, unit: null } };
  const more = { summary: '', action: { type: 'unknown', rawText: 'klinker, och garaget läcker', reason: 'oklart' } };
  const work = { summary: '', action: { type: 'unknown', rawText: 'lade klinker i hallen', reason: '', taskTitle: 'Klinker hall' } };
  const other = { summary: '', action: { type: 'unknown', rawText: 'taket på garaget', reason: '' } };
  assert.equal(dropUnknownRepeatingAPurchase([buy, more, work, other]).length, 4);
});

test('a room the unknown names in the same answer is not created', () => {
  const q = { summary: '', action: { type: 'unknown', rawText: 'Jag fixade taket på garaget och dubbelgaraget idag', reason: '' } };
  const g = { summary: '', action: { type: 'create_room', name: 'Garage' } };
  const d = { summary: '', action: { type: 'create_room', name: 'Dubbelgarage' } };
  assert.deepEqual(dropRoomsTheUnknownNames([q, g, d]), [q]);
});

test('a room asked for stays, with or without an unknown about something else', () => {
  const room = { summary: '', action: { type: 'create_room', name: 'Gästrum' } };
  const other = { summary: '', action: { type: 'unknown', rawText: 'vad kostar kakel', reason: '' } };
  assert.deepEqual(dropRoomsTheUnknownNames([room]), [room]);
  assert.deepEqual(dropRoomsTheUnknownNames([room, other]), [room, other]);
});

test('an unsure choice split into one proposal per task becomes one picker', () => {
  const bed = { summary: 'sovrum', matchConfidence: 0.6, candidateTaskIds: ['t-bed'], action: { type: 'set_progress', taskId: 't-bed', progress: 100, status: 'completed' } };
  const living = { summary: 'vardagsrum', matchConfidence: 0.6, candidateTaskIds: ['t-living'], action: { type: 'set_progress', taskId: 't-living', progress: 100, status: 'completed' } };
  const out = mergeSplitPicks([bed, living]);
  assert.equal(out.length, 1);
  assert.deepEqual(out[0].candidateTaskIds, ['t-bed', 't-living']);
  assert.equal((out[0].action as { taskId: string }).taskId, 't-bed');
});

test('confident proposals for several tasks, or different changes, stay apart', () => {
  const sure = (id: string) => ({ summary: '', matchConfidence: 0.9, action: { type: 'set_progress', taskId: id, progress: 100 } });
  assert.equal(mergeSplitPicks([sure('t-a'), sure('t-b')]).length, 2);
  const half = { summary: '', matchConfidence: 0.5, action: { type: 'set_progress', taskId: 't-a', progress: 50 } };
  const full = { summary: '', matchConfidence: 0.5, action: { type: 'set_progress', taskId: 't-b', progress: 100 } };
  assert.equal(mergeSplitPicks([half, full]).length, 2);
});

test('a task in a place only the unknown names is dropped; a task in a room the project has stays', () => {
  const unknown = { summary: '', action: { type: 'unknown', rawText: 'fixade taket på garaget', reason: 'finns inte', taskTitle: 'Takarbete', workDone: true } };
  const garage = { summary: '', action: { type: 'create_task', roomId: 'r-bath', roomName: 'Garage', title: 'Takarbete' } };
  const bath = { summary: '', action: { type: 'create_task', roomId: 'r-bath', title: 'Fog' } };
  assert.deepEqual(dropRoomsTheUnknownNames([unknown, garage, bath]), [unknown, bath]);
});
