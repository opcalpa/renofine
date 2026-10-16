/**
 * Import confidence (BACKLOG import-one-confirm-panel): one sweep only when
 * every room is named, the total is near the written area and no room is far
 * from the area written in it. Values measured in the app, 16 Oct 2026.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { importIsSure, roomAreaMisses } from '@/lib/vectorPlan/importConfidence';

test("Lazuli's plan: eight named rooms, no written area — one sweep", () => {
  assert.equal(importIsSure({ rooms: 7, named: 7, foundM2: 73.7, writtenM2: null }), true);
});

test('Peab 89 m² as a picture: 54 of 89 m² — stage by stage', () => {
  assert.equal(importIsSure({ rooms: 8, named: 8, foundM2: 53.7, writtenM2: 89 }), false);
});

test('Peab 50 m²: the total is near, but the WC is 2.3 of 5 m² — stage by stage', () => {
  const misses = roomAreaMisses([
    { foundM2: 2.3, writtenM2: 5 },
    { foundM2: 12, writtenM2: 13 },
    { foundM2: 29, writtenM2: 25 },
  ]);
  assert.equal(misses, 1);
  assert.equal(importIsSure({ rooms: 3, named: 3, foundM2: 43.5, writtenM2: 50, roomMisses: misses }), false);
  assert.equal(importIsSure({ rooms: 3, named: 3, foundM2: 43.5, writtenM2: 50 }), true);
});

test('a room called "Rum 3" makes it unsure, and so does finding nothing', () => {
  assert.equal(importIsSure({ rooms: 4, named: 3, foundM2: 45, writtenM2: null }), false);
  assert.equal(importIsSure({ rooms: 0, named: 0, foundM2: 0, writtenM2: null }), false);
});

test('rooms without a written area are no misses', () => {
  assert.equal(roomAreaMisses([{ foundM2: 3 }, { foundM2: 10, writtenM2: 11 }]), 0);
});
