/**
 * Stabilitetssprinten pass 2, vakten: the editor survives what a beginner
 * does, in any order. Seeded random sequences of the everyday commands —
 * draw a room or a chain, move a wall, type a length, delete, duplicate, hang
 * a door, undo, redo — and after every step the plan must still hold:
 *
 *   1. no NaN or infinite coordinate anywhere
 *   2. no two shapes share an id
 *   3. every opening hangs on a wall that exists
 *   4. a room bound to its walls, or a free one that follows them, has a
 *      real area that matches its outline
 *   5. undo then redo lands on exactly the same plan
 *
 * A failure prints the seed and the step list, so it can be replayed.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFloorMapStore } from '@/components/floormap/store';
import { execute } from '@/components/floormap/editor/core/commands';
import { getShapes, redo, resetHistory, transaction, undo } from '@/components/floormap/editor/core/executor';
import type { FloorMapShape } from '@/components/floormap/types';

// Commands remember small things (recent objects, a draft) in the browser.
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

const K = 0.1; // world units per mm
useFloorMapStore.setState({
  scaleSettings: { ...useFloorMapStore.getState().scaleSettings, pixelsPerMm: K },
  currentPlanId: 'plan',
  shapes: [],
});

/** mulberry32: small, seeded, the same sequence on every machine. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The plan as a value: order of shapes and of keys does not matter, only what is there. */
const canon = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(canon)
    : v && typeof v === 'object'
      ? Object.fromEntries(Object.keys(v as object).filter((k) => (v as Record<string, unknown>)[k] !== undefined).sort().map((k) => [k, canon((v as Record<string, unknown>)[k])]))
      : v;
const plan = () => JSON.stringify(canon([...getShapes()].sort((a, b) => a.id.localeCompare(b.id))));

type Pt = { x: number; y: number };
const pointsOf = (s: FloorMapShape): Pt[] => (s.coordinates as { points?: Pt[] }).points ?? [];
const areaM2 = (pts: Pt[]) => {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    a += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
  }
  return (Math.abs(a) / 2) / (K * K) / 1e6;
};

function check(label: string): void {
  const shapes = getShapes();
  const json = JSON.stringify(shapes);
  assert.ok(!/\b(NaN|Infinity)\b|null,"y"|"x":null/.test(json), `${label}: a coordinate is not a number`);
  assert.equal(new Set(shapes.map((s) => s.id)).size, shapes.length, `${label}: duplicate ids`);
  const walls = new Set(shapes.filter((s) => s.type === 'wall').map((s) => s.id));
  for (const o of shapes.filter((s) => s.type === 'opening')) {
    assert.ok(o.parentWallId && walls.has(o.parentWallId), `${label}: opening ${o.id} hangs on nothing`);
  }
  for (const r of shapes.filter((s) => s.type === 'room' && ((s.metadata?.boundToWalls && !s.metadata?.detached) || s.metadata?.source === 'vector-pdf'))) {
    const pts = pointsOf(r);
    assert.ok(pts.length >= 3, `${label}: bound room ${r.id} has no outline`);
    assert.ok((r.area ?? 0) > 0, `${label}: bound room ${r.id} has no area`);
    assert.ok(Math.abs(areaM2(pts) - (r.area ?? 0)) < 0.05, `${label}: room ${r.id} says ${r.area} m², outline is ${areaM2(pts).toFixed(2)}`);
  }
}

function step(r: () => number, log: string[]): void {
  const shapes = getShapes();
  const pick = <T,>(xs: T[]): T | undefined => xs[Math.floor(r() * xs.length)];
  const walls = shapes.filter((s) => s.type === 'wall');
  const rooms = shapes.filter((s) => s.type === 'room');
  const grid = (n: number) => Math.round(n / 10) * 10;
  const roll = r();
  if (roll < 0.22 || walls.length === 0) {
    const x = grid(r() * 1500), y = grid(r() * 1000), w = grid(150 + r() * 400), h = grid(150 + r() * 300);
    log.push(`room ${x},${y} ${w}×${h}`);
    execute('wall.draw', { points: [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }, { x, y }], thicknessMM: 120 });
  } else if (roll < 0.27) {
    // An open U of walls with a free room inside, as an import leaves at a gap.
    const x = grid(r() * 1500), y = grid(r() * 1000), w = grid(200 + r() * 300), h = grid(150 + r() * 250);
    log.push(`free room ${x},${y} ${w}×${h}`);
    const inset = 5; // half of 100 mm in world units
    const pts = [{ x: x + inset, y: y + inset }, { x: x + w - inset, y: y + inset }, { x: x + w - inset, y: y + h }, { x: x + inset, y: y + h }];
    // One step, as the import lands: walls and room in one undo.
    transaction('Import', () => {
      execute('wall.draw', { points: [{ x, y: y + h }, { x, y }, { x: x + w, y }, { x: x + w, y: y + h }], thicknessMM: 100 });
      execute('shape.add', {
        shape: { id: `free-${log.length}-${x}-${y}`, type: 'room', planId: 'plan', coordinates: { points: pts }, area: parseFloat(areaM2(pts).toFixed(2)), metadata: { source: 'vector-pdf' } } as FloorMapShape,
      });
    });
  } else if (roll < 0.33) {
    const x = grid(r() * 1500), y = grid(r() * 1000);
    log.push(`chain ${x},${y}`);
    execute('wall.draw', { points: [{ x, y }, { x: x + grid(100 + r() * 300), y }, { x: x + grid(100 + r() * 300), y: y + grid(100 + r() * 300) }], thicknessMM: 100 });
  } else if (roll < 0.45) {
    const w = pick(walls)!;
    const dx = grid((r() - 0.5) * 200), dy = grid((r() - 0.5) * 200);
    log.push(`move ${w.id.slice(0, 4)} ${dx},${dy}`);
    execute('shape.move', { ids: [w.id], dx, dy });
  } else if (roll < 0.55) {
    const w = pick(walls)!;
    const mm = Math.round(500 + r() * 5000);
    log.push(`length ${w.id.slice(0, 4)} ${mm}`);
    execute('wall.typeLength', { id: w.id, lengthMM: mm });
  } else if (roll < 0.63) {
    const w = pick(walls)!;
    log.push(`door ${w.id.slice(0, 4)}`);
    execute('opening.add', { wallId: w.id, t: 0.2 + r() * 0.6, kind: r() < 0.5 ? 'door' : 'window' });
  } else if (roll < 0.7 && rooms.length) {
    const room = pick(rooms)!;
    log.push(`delete room ${room.id.slice(0, 4)}`);
    execute('shape.delete', { ids: [room.id], confirmed: true });
  } else if (roll < 0.75) {
    const w = pick(walls)!;
    log.push(`delete wall ${w.id.slice(0, 4)}`);
    execute('shape.delete', { ids: [w.id], confirmed: true });
  } else if (roll < 0.82) {
    const ids = [pick(walls)!.id, ...(rooms.length ? [pick(rooms)!.id] : [])];
    log.push(`duplicate ${ids.map((i) => i.slice(0, 4)).join('+')}`);
    execute('selection.duplicate', { ids });
  } else if (roll < 0.92) {
    log.push('undo');
    undo();
  } else {
    log.push('redo');
    redo();
  }
}

for (let seed = 1; seed <= 25; seed++) {
  test(`fuzz seed ${seed}: 60 steps keep the plan whole`, () => {
    useFloorMapStore.setState({ shapes: [], selectedShapeIds: [] });
    resetHistory();
    const r = rng(seed);
    const log: string[] = [];
    try {
      for (let i = 0; i < 60; i++) {
        const before = plan();
        step(r, log);
        const after = plan();
        check(`step ${i} (${log[log.length - 1]})`);
        const last = log[log.length - 1];
        if (last !== 'undo' && last !== 'redo' && before !== after) {
          // Undo then redo is the identity on what the step did.
          undo();
          assert.equal(plan(), before, `step ${i} (${last}): undo did not restore the plan`);
          redo();
          assert.equal(plan(), after, `step ${i} (${last}): redo did not bring it back`);
        }
      }
    } catch (e) {
      (e as Error).message += `\n  seed ${seed}, steps:\n  ` + log.map((l, i) => `${i}: ${l}`).join('\n  ');
      throw e;
    }
  });
}
