/**
 * The name an object shows (floorplanner-ui-is-hardcoded-swedish).
 *
 * Placing an object stores the catalogue's name on the shape (objectModel.ts), and
 * the catalogue is written in Swedish: an English reader saw "Underskåp" on a cabinet
 * nobody had named. A name the owner typed is theirs and shows as typed; the
 * catalogue's own name (or none) shows in the reader's language.
 */
import type { FloorMapShape } from '../../types';
import { sofaFormName } from './sofaEnds';

type Translate = (key: string, fallback: string) => string;
interface CatalogueName {
  name: string;
  nameKey: string;
}

export function shownObjectName(name: string | null | undefined, def: CatalogueName | null | undefined, t: Translate, shape?: FloorMapShape): string {
  const typed = name?.trim() ?? '';
  if (!def) return typed;
  if (!typed || typed === def.name) {
    // A name that follows the thing's form: a sofa drawn out to three seats is a 3-sits soffa.
    const form = shape ? sofaFormName(shape) : null;
    return form ? t(form.key, form.fallback) : t(def.nameKey, def.name);
  }
  return typed;
}
