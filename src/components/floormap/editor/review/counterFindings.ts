/**
 * A hob or a kitchen sink with nothing under it (docs/placeringsregler.md, rule 4): on every drawing measured it is set
 * in a counter, but the import often reads the counter in two pieces beside it, or not at all, and the thing hangs in
 * the air. Asked, not done: a black square can be a free-standing stove too.
 */
import type { FloorMapShape } from '../../types';
import { getUnifiedObjectById } from '../../objectLibrary';
import { getObjectDef, isUnifiedObjectShape } from '../objects/objectModel';
import { retypeUpdates } from '../objects/objectRetype';
import { baseUnitUnder } from '../objects/ovenInRow';
import type { Finding } from './planReview';

export function counterFindings(shapes: FloorMapShape[], planId: string | null): Finding[] {
  const here = shapes.filter((s) => !s.hidden && (!planId || !s.planId || s.planId === planId));
  return here.flatMap((s): Finding[] => {
    if (!isUnifiedObjectShape(s) || !s.wallRelative) return [];
    const kind = getObjectDef(s)?.grammar?.kind;
    if ((kind !== 'hob' && kind !== 'sink') || !baseUnitUnder(s, here)) return [];
    const hob = kind === 'hob';
    const stove = hob ? retypeUpdates(s, getUnifiedObjectById('stove')!) : null;
    return [{
      id: `noCounter:${s.id}`,
      kind: 'noCounter',
      shapeIds: [s.id],
      text: hob
        ? { key: 'planReview.hobNoCounter', fallback: 'Hällen har inget skåp under sig' }
        : { key: 'planReview.sinkNoCounter', fallback: 'Diskhon har inget skåp under sig' },
      choices: [
        {
          text: { key: 'planReview.counterAdd', fallback: 'Ställ ett underskåp där' },
          done: { key: 'planReview.counterAddDone', fallback: 'Underskåpet står på plats' },
          fix: { label: 'Ställ ett underskåp där', changes: [], add: (now) => [baseUnitUnder(s, now)].filter((c): c is FloorMapShape => !!c) },
        },
        ...(stove
          ? [{
              text: { key: 'planReview.hobIsStove', fallback: 'Det är en spis med ugn' },
              done: { key: 'planReview.hobIsStoveDone', fallback: 'Nu är det en spis med ugn' },
              fix: { label: 'Gör till spis', changes: [{ id: s.id, updates: stove }] },
            }]
          : []),
      ],
    }];
  });
}
