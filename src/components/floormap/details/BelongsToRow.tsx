/**
 * "Hör till" at the foot of every details panel (BACKLOG layer-hierarchy-and-object-lineage-
 * 2026-10-22, beslut 2): where the thing sits in the home — "Kök › Taket", "Badrum › Vägg mot Hall ›
 * Spegel" — and, for what a drawing laid in, "Ur Flooring". Every crumb is a link: it marks that
 * thing on the plan and opens its branch in Lager's tree, so the panel shows ONE thing and the tree
 * shows where it sits.
 */

import { Fragment, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useFloorMapStore } from '../store';
import type { FloorMapShape } from '../types';
import { findNode, homeTree, nodeKeyOf } from '../editor/layersTree/homeTree';
import { lineageOf, type Crumb } from '../editor/layersTree/lineage';
import { tr } from '../editor/layersTree/treeActions';
import { openTreeAt } from '../editor/layersTree/treeStore';

export function BelongsToRow({ shape, zoneId }: { shape: FloorMapShape; zoneId?: string | null }) {
  const { t } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const planId = useFloorMapStore((s) => s.currentPlanId);
  const planName = useFloorMapStore((s) => (s.plans.length > 1 ? s.plans.find((p) => p.id === s.currentPlanId)?.name : undefined));
  const lineage = useMemo(() => lineageOf(shape, shapes, planId, tr, { zoneId, planName }), [shape, shapes, planId, zoneId, planName]);
  if (!lineage.crumbs.length && !lineage.from) return null;

  const go = (crumb: Pick<Crumb, 'key' | 'shapeId'>) => {
    const store = useFloorMapStore.getState();
    const tree = homeTree(store.shapes, store.currentPlanId, tr);
    const key = crumb.key || (crumb.shapeId ? nodeKeyOf(tree, crumb.shapeId) : null) || '';
    const node = key ? findNode([...tree.rooms, ...(tree.outside ? [tree.outside] : [])], (n) => n.key === key) : null;
    // The thing stays marked and its details stay open (blind review 22 okt: "Taket" lost the spot);
    // the tree opens at the crumb's row, outlined, where a click marks it.
    openTreeAt(key, node?.kind === 'room' || node?.kind === 'ceiling' || node?.kind === 'floor' || key.startsWith('p/'));
  };

  return (
    <div className="border-t bg-gray-50/60 px-4 py-2 text-xs leading-relaxed" data-testid="belongs-to">
      {lineage.crumbs.length > 0 && (
        <p className="flex flex-wrap items-baseline gap-x-1">
          <span className="mr-1 text-gray-500">{t('floormap.tree.belongsTo', 'Hör till')}</span>
          {lineage.crumbs.map((c, i) => (
            <Fragment key={`${c.key}:${i}`}>
              {/* A list of rooms reads "Vardagsrum, Kök och Hall", not "och … och" (blind review 4 nov). */}
              {i > 0 && !(c.and && lineage.crumbs[i + 1]?.and) && (
                <span className="text-gray-300">{c.and ? t('floormap.tree.and', 'och') : '›'}</span>
              )}
              <button
                type="button"
                onClick={() => go(c)}
                className="rounded-sm text-gray-800 underline-offset-2 hover:text-gray-950 hover:underline"
                title={t('floormap.tree.crumbHint', 'Klicka = visa var den sitter i Lager')}
                data-testid="belongs-to-crumb"
              >
                {c.label}
              </button>
              {lineage.crumbs[i + 1]?.and && lineage.crumbs[i + 2]?.and && <span className="-ml-1 text-gray-300">,</span>}
            </Fragment>
          ))}
        </p>
      )}
      {lineage.from && (
        <button
          type="button"
          onClick={() => go({ key: lineage.from!.key })}
          className="text-gray-500 underline-offset-2 hover:text-gray-800 hover:underline"
          title={t('floormap.tree.fromHint', 'Klicka = visa ritningen i Lager, där du kan ta bort det den lade in')}
          data-testid="belongs-to-from"
        >
          {lineage.from.label}
        </button>
      )}
    </div>
  );
}
