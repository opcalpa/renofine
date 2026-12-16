/**
 * "Fyll med böcker" (Carl 16 dec: "placera ut böcker på / i hyllorna ... ifall det är ett hyllplan, lite tom marginal ut
 * på kanterna, och bokhylla med slutna kanter/boxar så kan böckerna täppa hela planen"): where rows of books go on a
 * shelf. Each row becomes its own thing (Böcker), so one can be moved or taken away without the others.
 */
import type { FloorMapShape } from '../../types';
import { worldPerMm } from '../core/units';
import { getObjectDef, objectGrammarContext, objectPlacement } from './objectModel';
import { objectSize } from './objectSize';
import { furnitureSpecWith, shelfLevels } from '../../objectLibrary/grammar/furnitureRules';
import { BUILTIN_BOX_DEFAULT, builtinLayout } from '../../objectLibrary/grammar/decorRules';

export const BOOKS_DEF_ID = 'decor_books';
const BOOK_MM = 240;
const BOOK_DEPTH_MM = 200;
/** Air over the books, mm: a hand gets in to take one. */
const AIR_MM = 30;
const MIN_ROW_MM = 120;

export interface BookRow {
  center: { x: number; y: number };
  rotation: number;
  width: number;
  depth: number;
  height: number;
  bottom: number;
}

/** A row along the shelf: `left` mm from its own left end, `wide` mm long, standing at `z` mm over its bottom. */
type Local = { left: number; wide: number; z: number; tall: number };

function localRows(shape: FloorMapShape, w: number, h: number): Local[] | null {
  const def = getObjectDef(shape);
  if (!def?.grammar) return null;
  const spec = furnitureSpecWith(def.grammar, objectGrammarContext(shape));
  if (spec.kind === 'shelf') {
    // A bookcase: books fill each shelf from side to side, between the boards.
    const side = Math.min(20, w * 0.04);
    const floors = [side, ...shelfLevels(w, h, spec.shelves).slice().reverse()];
    return floors.map((z, i) => {
      const ceiling = i + 1 < floors.length ? floors[i + 1] - side / 2 : h - side;
      return { left: side, wide: w - 2 * side, z, tall: Math.min(BOOK_MM, ceiling - z - AIR_MM) };
    });
  }
  if (spec.kind === 'builtin') {
    // A built-in bookcase: each box filled wall to wall; every third left open, the way such walls are dressed.
    const layout = builtinLayout(w, h, spec.box ?? BUILTIN_BOX_DEFAULT, spec.baseMM ?? 0, spec.baseDoors ?? true);
    const rows: Local[] = [];
    layout.rows.forEach((r, ri) =>
      layout.cols.forEach((c, ci) => {
        if ((ri + ci * 2) % 3 === 2) return;
        rows.push({ left: c.x, wide: c.w, z: r.z, tall: Math.min(BOOK_MM, r.h - AIR_MM) });
      }),
    );
    return rows;
  }
  if (def.id === 'board_shelf') {
    // A wall shelf: books on top, with some board left free at each end.
    const margin = Math.max(60, w * 0.12);
    return [{ left: margin, wide: w - 2 * margin, z: h, tall: BOOK_MM }];
  }
  return null;
}

/** Whether "Fyll med böcker" is offered: a bookcase, a built-in bookcase or a wall shelf. */
export const holdsBooks = (shape: FloorMapShape) => {
  const def = getObjectDef(shape);
  return def?.grammar?.kind === 'shelf' || def?.grammar?.kind === 'builtin' || def?.id === 'board_shelf';
};

/** The rows of books for this shelf in the plan's world units, as `object.place` wants them; empty when none fits. */
export function bookRowsFor(shape: FloorMapShape): BookRow[] {
  const size = objectSize(shape);
  if (!size?.width || !size.depth || !size.height) return [];
  const { width: w, depth: d, height: h } = size;
  const rows = localRows(shape, w, h);
  if (!rows) return [];
  const { center, rotation } = objectPlacement(shape);
  const rad = (rotation * Math.PI) / 180;
  const along = { x: Math.cos(rad), y: Math.sin(rad) };
  const front = { x: -Math.sin(rad), y: Math.cos(rad) };
  const k = worldPerMm();
  const depth = Math.min(BOOK_DEPTH_MM, d - 20);
  // Books stand at the back, against the wall or the bookcase's back board.
  const back = -d / 2 + 10 + depth / 2;
  return rows
    .filter((r) => r.wide >= MIN_ROW_MM && r.tall >= MIN_ROW_MM && depth >= 60)
    .map((r) => {
      const a = r.left + r.wide / 2 - w / 2;
      return {
        center: { x: center.x + (along.x * a + front.x * back) * k, y: center.y + (along.y * a + front.y * back) * k },
        rotation,
        width: Math.round(r.wide),
        depth: Math.round(depth),
        height: Math.round(r.tall),
        bottom: Math.round((size.bottom ?? 0) + r.z),
      };
    });
}
