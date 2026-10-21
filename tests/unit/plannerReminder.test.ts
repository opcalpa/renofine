/**
 * The planner's one reminder: only someone who gave their e-mail, has a
 * drawing, has not been back for seven days and has not had it already.
 * Never twice, never before a week, never after a month.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_PER_RUN, notDueBecause, pickReminders, reminderEmail, type ReminderCandidate } from '../../supabase/functions/planner-reminder/select';

const now = new Date('2026-10-22T10:23:00Z');
const daysAgo = (d: number) => new Date(now.getTime() - d * 24 * 60 * 60 * 1000).toISOString();
const sara: ReminderCandidate = {
  userId: 'sara',
  email: 'sara@example.se',
  projectId: 'p1',
  emailGivenAt: daysAgo(8),
  lastSeenAt: daysAgo(8),
  reminderSentAt: null,
};

test('eight days quiet after saving: the reminder goes', () => {
  assert.equal(notDueBecause(sara, now), null);
  assert.deepEqual(pickReminders([sara], now).map((c) => c.userId), ['sara']);
});

test('never twice', () => {
  assert.equal(notDueBecause({ ...sara, reminderSentAt: daysAgo(1) }, now), 'already-sent');
});

test('not before seven days, and not when she came back', () => {
  assert.equal(notDueBecause({ ...sara, emailGivenAt: daysAgo(6), lastSeenAt: daysAgo(6) }, now), 'too-soon');
  assert.equal(notDueBecause({ ...sara, lastSeenAt: daysAgo(2) }, now), 'came-back');
});

test('a visit before she gave the address does not count as coming back', () => {
  assert.equal(notDueBecause({ ...sara, lastSeenAt: daysAgo(20) }, now), null);
  assert.equal(notDueBecause({ ...sara, lastSeenAt: null }, now), null);
});

test('no address, no drawing, or over a month old: nothing is sent', () => {
  assert.equal(notDueBecause({ ...sara, email: null }, now), 'no-email');
  assert.equal(notDueBecause({ ...sara, projectId: null }, now), 'no-drawing');
  assert.equal(notDueBecause({ ...sara, emailGivenAt: daysAgo(31), lastSeenAt: null }, now), 'too-late');
});

test('one run sends at most MAX_PER_RUN, oldest address first', () => {
  const many = Array.from({ length: MAX_PER_RUN + 5 }, (_, i) => ({ ...sara, userId: `u${i}`, emailGivenAt: daysAgo(8 + (i % 10)), lastSeenAt: null }));
  const due = pickReminders(many, now);
  assert.equal(due.length, MAX_PER_RUN);
  assert.ok(Date.parse(due[0].emailGivenAt) <= Date.parse(due[due.length - 1].emailGivenAt));
});

test('the mail says what it is in everyday Swedish, with the link', () => {
  const mail = reminderEmail('https://example.test/link?a=1&b=2');
  assert.equal(mail.subject, 'Din ritning finns kvar hos oss');
  assert.ok(mail.text.startsWith('Din ritning finns kvar hos oss. Här är länken.'));
  assert.ok(mail.text.includes('https://example.test/link?a=1&b=2'));
  assert.ok(mail.html.includes('href="https://example.test/link?a=1&amp;b=2"'));
  assert.ok(!/nyhetsbrev|erbjudande/i.test(mail.text));
});
