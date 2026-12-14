/**
 * A door taller than its wall (blind-3d-hall-findings F7, dom 6 dec, Carl: kör). A wall can be lowered under its
 * door; the door keeps its kind and its size, and 3D never draws it over the wall's top. Nothing shrinks it in
 * silence: "Se över ritningen" asks, one row per door, with three answers: Gör till öppning · Ta bort dörren · Höj väggen.
 *
 * Only doors: a passage is an opening all the way up (CLAUDE.md "En öppning är en öppning hela vägen upp"), a window
 * and a niche sit inside the wall, and an opening set to "Till taket" follows the wall's top by itself.
 */
import type { FloorMapShape } from '../../types';
import { goesToCeiling, openingCeilingMM, openingHeights } from '../geometry/openingGeometry';
import type { Finding } from './planReview';

const DOOR_KINDS: ReadonlyArray<NonNullable<FloorMapShape['openingKind']>> = ['door', 'balcony_door', 'sliding'];
/** Less than this over the wall's top is a rounding, not a door through the ceiling of a half wall. */
const SLACK_MM = 10;

const mmText = (mm: number) => `${Math.round(mm).toLocaleString('sv-SE')} mm`;

export function openingAboveWallFindings(shapes: FloorMapShape[], planId: string | null): Finding[] {
  const out: Finding[] = [];
  for (const o of shapes) {
    if (o.type !== 'opening' || !DOOR_KINDS.includes(o.openingKind ?? 'door') || goesToCeiling(o)) continue;
    if (planId && o.planId && o.planId !== planId) continue;
    const wall = shapes.find((w) => w.id === o.parentWallId && w.type === 'wall');
    if (!wall) continue;
    const { heightMM, sillMM } = openingHeights(o);
    const doorTop = sillMM + heightMM;
    const wallTop = openingCeilingMM(o, wall);
    if (doorTop <= wallTop + SLACK_MM) continue;
    const vars = { door: mmText(doorTop), wall: mmText(wallTop) };
    out.push({
      id: `openingAboveWall:${o.id}`,
      kind: 'openingAboveWall',
      shapeIds: [o.id, wall.id],
      text: { key: 'planReview.openingAboveWall', fallback: 'Dörren är {{door}} hög, väggen bara {{wall}}', vars },
      choices: [
        {
          text: { key: 'planReview.openingAboveWallPassage', fallback: 'Gör till öppning' },
          done: { key: 'planReview.openingAboveWallPassageDone', fallback: 'Dörren är en öppning nu, hela vägen upp' },
          // "Hela vägen upp" as a relation, not a number (CLAUDE.md): the passage follows the wall's top if it is raised later.
          fix: { label: 'Gör till öppning', changes: [{ id: o.id, updates: { openingKind: 'passage', metadata: { ...o.metadata, heightMM: wallTop, toCeiling: true } } }] },
        },
        {
          text: { key: 'planReview.openingAboveWallRemove', fallback: 'Ta bort dörren' },
          done: { key: 'planReview.openingAboveWallRemoveDone', fallback: 'Dörren är borttagen' },
          fix: { label: 'Ta bort dörren', changes: [], remove: [o.id] },
        },
        // A wall with a shaped top (sloping, rounded) is raised in Väggdetaljer, where its shape is: one height here would flatten it.
        ...(wall.wallTop
          ? []
          : [
              {
                text: { key: 'planReview.openingAboveWallRaise', fallback: 'Höj väggen till {{door}}', vars },
                done: { key: 'planReview.openingAboveWallRaiseDone', fallback: 'Väggen är {{door}} hög nu', vars },
                fix: { label: 'Höj väggen', changes: [{ id: wall.id, updates: { heightMM: doorTop } }] },
              },
            ]),
      ],
    });
  }
  return out;
}
