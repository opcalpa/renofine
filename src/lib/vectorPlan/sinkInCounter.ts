/**
 * A worktop read as its sink (docs/placeringsregler.md, rule 9). A broker draws the counter as one long box with the
 * sink in it, and the cut-out's red dot lies on the sink: the whole counter came in as a sink 2 172 mm wide (ho01).
 * Where a sink is drawn it is at most 1.3 times as wide as its counter is deep (9 of 9 sheets), so a "sink" twice as
 * long as it is deep is the counter, with an ordinary sink where the bowl is drawn. Told by shape, never in mm: the
 * first reading of a picture is at a guessed scale.
 *
 * Pure: boxes and their kinds in, the same with the sink taken out of its counter.
 */
import type { Fixture } from './fixtureShapes.ts';
import { fixtureClass, type FixtureClass } from './fixtures.ts';

/** From this many times its depth, what is called a sink is the counter it sits in. */
const COUNTER_LONG = 2;

const holds = (f: Fixture, g: Fixture) => Math.abs(g.x - f.x) <= f.w / 2 && Math.abs(g.y - f.y) <= f.h / 2;

/**
 * The boxes in their order, then the sinks taken out of a counter. `from`: the box each one came from (itself but for
 * the added sinks). What was split remembers what it is (`readAs`), so it is never sorted again by its size.
 */
export function sinksInCounters(fixtures: Fixture[], kinds: FixtureClass[]): { fixtures: Fixture[]; kinds: FixtureClass[]; from: number[] } {
  const out = { fixtures: [...fixtures], kinds: [...kinds], from: fixtures.map((_, i) => i) };
  const long = (f: Fixture) => Math.max(f.w, f.h) >= COUNTER_LONG * Math.min(f.w, f.h);
  fixtures.forEach((f, i) => {
    if (kinds[i].kind !== 'kitchen_sink' || !f.picture || f.part || !long(f)) return;
    const counter = fixtureClass('kitchen_unit');
    out.kinds[i] = counter;
    out.fixtures[i] = { ...f, readAs: counter };
    // Its sink was read as a box of its own too (ho09).
    if (fixtures.some((g, j) => j !== i && kinds[j].kind === 'kitchen_sink' && !long(g) && g.room === f.room && holds(f, g))) return;
    const alongX = f.w > f.h, depth = Math.min(f.w, f.h);
    const reach = (Math.max(f.w, f.h) - depth) / 2;
    const middle = alongX ? f.x : f.y, bowl = f.bowl ? (alongX ? f.bowl.x : f.bowl.y) : middle;
    const at = Math.max(middle - reach, Math.min(middle + reach, bowl));
    const sink = fixtureClass('kitchen_sink');
    out.fixtures.push({ ...f, ...(alongX ? { x: at } : { y: at }), w: depth, h: depth, bowl: undefined, readAs: sink });
    out.kinds.push(sink);
    out.from.push(i);
  });
  return out;
}
