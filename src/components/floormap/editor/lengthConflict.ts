/**
 * Krockfrågan för väggens längd (BACKLOG twin-drawings-accumulate): a wall
 * view says the wall is 3 200, the plan says 2 800. Only a fact two drawings
 * both show can clash, and the length along a wall is one.
 *
 * Rule before question: when the view's measures are all off from the plan by
 * the same factor, it is a scale error in one drawing (`commonFactor`), asked
 * once for the whole drawing. Only then a local question, with a choice made
 * for the person, in this order:
 *   handändrat (the user's own measure, the highest witness) ·
 *   utskrivet mått slår uppmätt · mer detaljerad ritning slår översikt ·
 *   senare slår tidigare.
 * Choosing a length is the same command as typing it on the wall
 * (`wall.typeLength`, which pushes the far wall and keeps the room), and the
 * answer says what it changed: "Väggen blev 3 200. Kök 12,4 → 13,1 m²."
 */

import i18n from '@/i18n/config';
import { useFloorMapStore } from '../store';
import { execute, transaction } from './core/commands';

/** What one drawing says the wall's length is. */
export interface LengthClaim {
  mm: number;
  /** The figure is written on the sheet, not measured off its lines. */
  written: boolean;
  /** The sheet's scale denominator: 50 for 1:50. Smaller is more detailed. */
  scale: number;
  /** When the drawing came in (ms): later beats earlier. */
  at: number;
}

export interface LengthQuestion {
  view: number;
  plan: number;
  preferred: 'view' | 'plan';
  /** Why that one is chosen for the person: said under the question. */
  why: 'hand' | 'written' | 'detail' | 'later';
}

/** Closer than this, mm, the two agree. */
const AGREE_MM = 5;
/** Measures within this of one factor share it. */
const SAME_FACTOR = 0.02;

/** The wall view against the plan, or null when they agree. `handEdited`: the user set the plan's wall themselves. */
export function lengthQuestion(view: LengthClaim, plan: LengthClaim, handEdited: boolean): LengthQuestion | null {
  if (Math.abs(view.mm - plan.mm) <= AGREE_MM) return null;
  const pick = (preferred: 'view' | 'plan', why: LengthQuestion['why']): LengthQuestion => ({ view: view.mm, plan: plan.mm, preferred, why });
  if (handEdited) return pick('plan', 'hand');
  if (view.written !== plan.written) return pick(view.written ? 'view' : 'plan', 'written');
  if (view.scale !== plan.scale) return pick(view.scale < plan.scale ? 'view' : 'plan', 'detail');
  return pick(view.at >= plan.at ? 'view' : 'plan', 'later');
}

/**
 * The factor every pair shares (view mm / plan mm), when there are at least
 * three and none strays more than 2 % from it; else null. 1 is no factor.
 */
export function commonFactor(pairs: readonly (readonly [number, number])[]): number | null {
  const ratios = pairs.filter(([v, p]) => v > 0 && p > 0).map(([v, p]) => v / p).sort((a, b) => a - b);
  if (ratios.length < 3) return null;
  const k = ratios[Math.floor(ratios.length / 2)];
  if (Math.abs(k - 1) <= SAME_FACTOR / 2) return null;
  return ratios.every((r) => Math.abs(r / k - 1) <= SAME_FACTOR) ? k : null;
}

/** The four answers: the view's length, the plan's, one typed in, or leave it. */
export type LengthAnswer = 'view' | 'plan' | 'type' | 'skip';

/** The length the answer gives the wall, mm, or null when the wall stays as the plan has it. */
export function answeredLength(q: LengthQuestion, answer: LengthAnswer, typed: string): number | null {
  if (answer === 'view') return q.view;
  if (answer !== 'type') return null;
  const mm = Math.round(Number(typed.replace(/\s/g, '').replace(',', '.')));
  return Number.isFinite(mm) && mm >= 100 && Math.abs(mm - q.plan) > AGREE_MM ? mm : null;
}

export interface LengthChosen {
  lengthMM: number;
  /** Rooms whose floor area the new length changed. */
  rooms: { name: string; before: number; after: number }[];
}

/** Set the wall to the chosen length, the way typing it does, and say which rooms that changed. */
export function chooseWallLength(wallId: string, lengthMM: number, label: string, face?: 'front' | 'back'): LengthChosen {
  const areas = () => new Map(useFloorMapStore.getState().shapes.filter((s) => s.type === 'room').map((r) => [r.id, { name: r.name ?? '', area: r.area ?? 0 }]));
  const before = areas();
  transaction(label, () => execute('wall.typeLength', { id: wallId, lengthMM, ...(face ? { face } : {}) }));
  const rooms: LengthChosen['rooms'] = [];
  for (const [id, now] of areas()) {
    const was = before.get(id);
    // Said only when the figure shown changes ("4,4 → 4,4 m²" says nothing).
    if (was && Math.round(was.area * 10) !== Math.round(now.area * 10)) rooms.push({ name: now.name, before: was.area, after: now.area });
  }
  return { lengthMM, rooms };
}

const mm = (n: number) => Math.round(n).toLocaleString('sv-SE');
const m2 = (n: number) => n.toLocaleString('sv-SE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** "Väggen blev 3 200. Kök 12,4 → 13,1 m²." */
export function lengthChosenLine(chosen: LengthChosen): string {
  const wall = i18n.t('floormap.lengthConflict.became', 'Väggen blev {{mm}}.', { mm: mm(chosen.lengthMM) });
  const rooms = chosen.rooms.map((r) => i18n.t('floormap.lengthConflict.room', '{{name}} {{before}} → {{after}} m²', { name: r.name, before: m2(r.before), after: m2(r.after) }));
  return rooms.length ? `${wall} ${rooms.join(', ')}.` : wall;
}

/** The question and its four answers, in words, the chosen one marked: for the wall view's dialog to show. */
export function lengthQuestionText(q: LengthQuestion) {
  const t = (key: string, fallback: string, opts?: Record<string, unknown>) => i18n.t(key, fallback, opts) as string;
  return {
    question: t('floormap.lengthConflict.question', 'Väggvyn säger {{view}}, planen {{plan}}. Vilken gäller?', { view: mm(q.view), plan: mm(q.plan) }),
    view: t('floormap.lengthConflict.view', 'Väggvyn: {{mm}}', { mm: mm(q.view) }),
    plan: t('floormap.lengthConflict.plan', 'Planen: {{mm}}', { mm: mm(q.plan) }),
    type: t('floormap.lengthConflict.type', 'Skriv in'),
    skip: t('floormap.lengthConflict.skip', 'Hoppa över'),
    why: {
      hand: t('floormap.lengthConflict.whyHand', 'Planen är förvald: du har själv ändrat väggen där.'),
      written: q.preferred === 'view'
        ? t('floormap.lengthConflict.whyWrittenView', 'Väggvyn är förvald: måttet står utskrivet på den.')
        : t('floormap.lengthConflict.whyWrittenPlan', 'Planen är förvald: måttet står utskrivet på den.'),
      detail: q.preferred === 'view'
        ? t('floormap.lengthConflict.whyDetailView', 'Väggvyn är förvald: den visar väggen mer i detalj.')
        : t('floormap.lengthConflict.whyDetailPlan', 'Planen är förvald: den visar väggen mer i detalj.'),
      later: q.preferred === 'view'
        ? t('floormap.lengthConflict.whyLaterView', 'Väggvyn är förvald: den är nyare.')
        : t('floormap.lengthConflict.whyLaterPlan', 'Planen är förvald: den är nyare.'),
    }[q.why],
  };
}
