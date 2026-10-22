/**
 * "Ja, uppdatera planen": the new version's differences one at a time in the import's dock, each lit on
 * the plan beside it (the wall as it stands outlined, where rev B puts it dashed), "‹ 2 av 7 ›" and ← →
 * to the others (import-review-dock-one-diff-at-a-time). Nothing changes until "Uppdatera planen".
 */

import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useFloorMapStore } from '../../store';
import type { LineCoordinates } from '../../types';
import { mmToWorld } from '../core/units';
import { roomsBesideWall } from '../geometry/wallSides';
import { useEditorUiStore } from '../state/uiStore';
import type { IncomingPlan, RevisionPlan } from '../planRevisionApply';
import { DockPager } from './ImportDock';
import { boxOf, frameBesideDock } from './dockCamera';
import { useImportDock } from './dockState';
import { revisionDiffItems, type DiffItem } from './revisionDiffs';

const mmText = (mm: number) => Math.round(mm).toLocaleString('sv-SE');
/** How much of the plan round a difference is shown, mm: enough for the rooms beside it. */
const CONTEXT_MM = 1500;

export function RevisionDiffPager({ plan, incoming }: { plan: RevisionPlan; incoming: IncomingPlan }) {
  const { t } = useTranslation();
  const [index, setIndex] = useState(0);
  const items = useMemo(() => {
    const shapes = useFloorMapStore.getState().shapes;
    const byId = new Map(shapes.map((s) => [s.id, s]));
    return revisionDiffItems({
      diff: plan.diff,
      fit: plan.fit,
      roomsAdded: plan.roomsAdded,
      incoming,
      wpm: mmToWorld(1),
      oldWall: (id) => {
        const w = byId.get(id);
        if (!w || w.type !== 'wall') return null;
        const c = w.coordinates as LineCoordinates;
        return { x1: c.x1, y1: c.y1, x2: c.x2, y2: c.y2, thicknessMM: w.thicknessMM ?? 100 };
      },
      oldOpening: (id) => {
        const o = byId.get(id);
        return o ? { at: { x: 0, y: 0 }, kind: o.openingKind ?? 'door' } : null;
      },
    });
  }, [plan, incoming]);

  useEffect(() => setIndex(0), [items]);
  const item: DiffItem | undefined = items[Math.min(index, items.length - 1)];

  useEffect(() => {
    if (!item) return;
    useEditorUiStore.getState().setQuestionTarget(item.oldId ?? null);
    useImportDock.getState().setGhost(item.ghost.length ? item.ghost : null);
    // With a room's width round it, so the rooms either side say which wall it is.
    const box = boxOf(item.oldId ? [item.oldId] : [], item.ghost.flatMap((g) => g.points));
    const pad = mmToWorld(CONTEXT_MM);
    frameBesideDock(box && { minX: box.minX - pad, minY: box.minY - pad, maxX: box.maxX + pad, maxY: box.maxY + pad }, 0.9);
  }, [item]);
  useEffect(
    () => () => {
      useEditorUiStore.getState().setQuestionTarget(null);
      useImportDock.getState().setGhost(null);
    },
    [],
  );

  if (!item) return null;
  const door = item.openingKind !== 'window';
  // "Väggen mellan KÖK och BAD": the rooms either side say which wall, where two differences read alike.
  const wall = (() => {
    const { shapes, currentPlanId } = useFloorMapStore.getState();
    const shape = item.oldId ? shapes.find((s) => s.id === item.oldId && s.type === 'wall') : null;
    if (!shape) return t('importDock.diff.theWall', 'Väggen');
    const { front, back } = roomsBesideWall(shape, shapes, currentPlanId);
    const names = [front, back].map((r) => r?.name?.trim()).filter((n): n is string => !!n);
    if (names.length === 2) return t('importDock.diff.wallBetween', 'Väggen mellan {{a}} och {{b}}', { a: names[0], b: names[1] });
    if (names.length === 1) {
      // Two walls of one room read alike ("Väggen i BAD" twice): the side of the room says which.
      const room = (front?.name?.trim() ? front : back)!;
      const pts = (room.coordinates as { points?: { x: number; y: number }[] }).points ?? [];
      const c = shape.coordinates as LineCoordinates;
      const cx = pts.reduce((s, p) => s + p.x, 0) / Math.max(1, pts.length);
      const cy = pts.reduce((s, p) => s + p.y, 0) / Math.max(1, pts.length);
      const dx = (c.x1 + c.x2) / 2 - cx;
      const dy = (c.y1 + c.y2) / 2 - cy;
      const side = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'east' : 'west') : dy > 0 ? 'south' : 'north';
      return pts.length
        ? t('importDock.diff.wallFacing', 'Väggen åt {{direction}} i {{room}}', { direction: t(`floormap.drawingImport.facing.${side}`), room: names[0] })
        : t('importDock.diff.wallIn', 'Väggen i {{room}}', { room: names[0] });
    }
    return t('importDock.diff.theWall', 'Väggen');
  })();
  const text = {
    wallLength: t('importDock.diff.wallLength', '{{wall}} blir {{to}} mm lång. I dag är den {{from}} mm.', { wall, to: mmText(item.toMm ?? 0), from: mmText(item.fromMm ?? 0) }),
    wallMoved: t('importDock.diff.wallMoved', '{{wall}} flyttas {{mm}} mm.', { wall, mm: mmText(item.toMm ?? 0) }),
    wallAdded: t('importDock.diff.wallAdded', 'En ny vägg, {{mm}} mm lång.', { mm: mmText(item.toMm ?? 0) }),
    wallRemoved: t('importDock.diff.wallRemoved', '{{wall}} finns inte i den nya versionen och tas bort.', { wall }),
    openingMoved: door ? t('importDock.diff.doorMoved', 'Dörren flyttas.') : t('importDock.diff.windowMoved', 'Fönstret flyttas.'),
    openingAdded: door ? t('importDock.diff.doorAdded', 'En ny dörr.') : t('importDock.diff.windowAdded', 'Ett nytt fönster.'),
    openingRemoved: door ? t('importDock.diff.doorRemoved', 'Dörren tas bort.') : t('importDock.diff.windowRemoved', 'Fönstret tas bort.'),
    roomAdded: t('importDock.diff.roomAdded', 'Ett nytt rum.'),
    kept: t('importDock.diff.kept', 'Den här har du ändrat själv. Den står kvar som du gjorde den.'),
  }[item.kind];

  return (
    <div className="space-y-1.5 border-t pt-3" data-testid="plan-revision-diffs">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-medium uppercase tracking-wide text-gray-500">{t('importDock.diffsTitle', 'Skillnaderna')}</p>
        <DockPager n={index + 1} total={items.length} onPrev={() => setIndex(Math.max(0, index - 1))} onNext={() => setIndex(Math.min(items.length - 1, index + 1))} testId="plan-revision-diff" />
      </div>
      <p className="text-sm text-gray-900" data-testid="plan-revision-diff-text" data-kind={item.kind}>
        {text}
      </p>
      {item.ghost.length > 0 && (
        <p className="flex items-center gap-2 text-xs text-gray-500">
          <span className="inline-block w-5 border-t-2 border-dashed border-red-600" aria-hidden />
          {t('importDock.diffLegend', 'streckat: så ser det ut i den nya versionen')}
        </p>
      )}
    </div>
  );
}
