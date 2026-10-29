/**
 * F704 (Cowork varv 7): Rätta on two walls on top of each other closed a 2,3 m² room the import
 * had missed and the floor grew from 85,9 to 88,2 m², but the toast only said "Väggarna är en vägg nu".
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixEffect, type FloorSnapshot } from '@/components/floormap/editor/review/fixEffect';

const t = (_k: string, fallback: string, v?: Record<string, unknown>) => fallback.replace(/\{\{(\w+)\}\}/g, (_m, k: string) => String(v?.[k] ?? ''));
const snap = (rooms: [string, string, number][], floorM2: number): FloorSnapshot => ({ rooms: new Map(rooms.map(([id, name, m2]) => [id, { name, m2 }])), floorM2 });

test('a new room closed by the fix is named with its size, and the floor change is said', () => {
  const before = snap([['a', 'Korridor', 10.1]], 85.9);
  const after = snap([['a', 'Korridor', 10.1], ['b', 'Rum 11', 2.31]], 88.2);
  assert.equal(fixEffect(before, after, t, 'sv-SE'), 'Väggarna slöt ett nytt rum, Rum 11 på 2,3 m². Golvytan 85,9 → 88,2 m².');
});

test('a fix that moves the floor no more than straightening says nothing extra', () => {
  const before = snap([['a', 'Korridor', 10.1]], 85.9);
  assert.equal(fixEffect(before, snap([['a', 'Korridor', 10.12]], 86.0), t, 'sv-SE'), '');
});
