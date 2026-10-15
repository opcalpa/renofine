/**
 * Under Visning: every drawing imported onto this plan, with what it added,
 * and "Ta bort allt från ritningen" — one step, one Ångra (BACKLOG
 * import-one-door-ask-and-suggest fas 2). A wrong scale or the wrong sheet is
 * then undone without hunting its walls, lamps and cabinets one by one.
 *
 * Floors the sheet set on rooms that were already there stay: the room was
 * not the import's. Zones it laid go with it.
 */

import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Trash2 } from 'lucide-react';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { useFloorMapStore } from '../store';
import { commit, transaction, undo } from './core/executor';
import { makeUpdatePatch, type Patch } from './core/patches';
import { importsOnPlan, type ImportOnPlan } from './importMerge';

export function ImportedDrawings() {
  const { t, i18n } = useTranslation();
  const shapes = useFloorMapStore((s) => s.shapes);
  const planId = useFloorMapStore((s) => s.currentPlanId);
  const imports = useMemo(() => importsOnPlan(shapes, planId), [shapes, planId]);
  if (imports.length === 0) return null;

  const remove = (imp: ImportOnPlan) => {
    const label = t('floormap.imports.removeStep', 'Ta bort ritningen');
    const all = useFloorMapStore.getState().shapes;
    const going = new Set(imp.shapeIds);
    const patches: Patch[] = all.filter((s) => going.has(s.id)).map((shape) => ({ op: 'remove' as const, shape }));
    for (const room of all) {
      if (going.has(room.id) || !imp.zoneRooms.includes(room.id)) continue;
      patches.push(makeUpdatePatch(room, { floorZones: (room.floorZones ?? []).filter((z) => z.importId !== imp.importId) }));
    }
    transaction(label, () => commit(label, patches));
    useFloorMapStore.getState().clearSelection();
    toast.success(t('floormap.imports.removed', 'Allt från "{{name}}" är borttaget', { name: imp.name ?? t('floormap.imports.unnamed', 'ritningen') }), {
      action: { label: t('common.undo', 'Ångra'), onClick: () => undo() },
    });
  };

  const when = (d: Date | null) => (d ? d.toLocaleDateString(i18n.language, { day: 'numeric', month: 'short' }) : null);

  return (
    <>
      <Separator />
      <Label className="text-xs font-medium text-muted-foreground">{t('floormap.imports.title', 'Importerade ritningar')}</Label>
      <ul className="space-y-1.5" data-testid="imported-drawings">
        {imports.map((imp) => {
          const parts = imp.shapeIds.length + imp.zoneRooms.length;
          return (
            <li key={imp.importId} className="flex items-center justify-between gap-2" data-testid="imported-drawing">
              <span className="min-w-0">
                <span className="block truncate text-sm">{imp.name ?? t('floormap.imports.unnamed', 'ritningen')}</span>
                <span className="block text-[11px] text-muted-foreground">
                  {[when(imp.at), t('floormap.imports.parts', { count: parts })].filter(Boolean).join(' · ')}
                </span>
              </span>
              <button
                type="button"
                onClick={() => remove(imp)}
                className="flex h-7 shrink-0 items-center gap-1 rounded-md px-2 text-xs text-red-700 hover:bg-red-50"
                title={t('floormap.imports.removeHint', 'Tar bort väggar, rum, objekt och zoner som ritningen lade in. Golv som sattes på rum du redan hade står kvar.')}
                data-testid="imported-drawing-remove"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {t('floormap.imports.remove', 'Ta bort allt')}
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
