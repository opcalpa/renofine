/**
 * Versioner: save the plan as it is ("Spara som rev B"), and show with revision clouds what has
 * changed since a saved version (BACKLOG plan-versions-and-revision-clouds). Opened from the
 * Visa menu. A viewer sees the list and the clouds; only someone who may edit saves.
 */

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useFloorMapStore } from '../../store';
import { nextRev, shortDate } from './planVersions';
import { saveVersion } from './versionsRepo';
import { useVersionsStore } from './versionsStore';
import { RevMark } from './RevMark';
import { useEditorUiStore } from '../state/uiStore';

export function VersionsPanel({ isReadOnly, isDemo }: { isReadOnly?: boolean; isDemo?: boolean }) {
  const { t, i18n } = useTranslation();
  const open = useVersionsStore((s) => s.open);
  const versions = useVersionsStore((s) => s.versions);
  const loading = useVersionsStore((s) => s.loading);
  const failed = useVersionsStore((s) => s.failed);
  const compare = useVersionsStore((s) => s.compare);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  if (!open) return null;

  const rev = nextRev(versions);
  const newestFirst = [...versions].reverse();

  const save = async () => {
    const store = useFloorMapStore.getState();
    const planId = store.currentPlanId;
    if (!planId || saving) return;
    setSaving(true);
    try {
      const shapes = store.shapes.filter((s) => !s.planId || s.planId === planId);
      const version = await saveVersion({ planId, projectId: store.currentProjectId, inBrowser: !!isDemo }, name.trim(), shapes, versions);
      useVersionsStore.getState().added(version);
      setName('');
      toast.success(t('planVersions.saved', 'Sparad som rev {{rev}}. Det du ändrar från och med nu kan visas med moln.', { rev: version.rev }));
    } catch (error) {
      console.error('Failed to save plan version:', error);
      toast.error(t('planVersions.saveFailed', 'Kunde inte spara versionen. Försök igen om en stund.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="absolute right-2 top-12 z-40 flex max-h-[calc(100%-7rem)] w-80 flex-col rounded-lg border bg-white/95 text-xs shadow-lg backdrop-blur"
      data-testid="versions-panel"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-center gap-1.5 px-3 py-2">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">{t('planVersions.title', 'Versioner')}</span>
        <button
          type="button"
          onClick={() => useVersionsStore.getState().setOpen(false)}
          className="ml-auto rounded p-0.5 text-gray-500 hover:text-gray-900"
          aria-label={t('planVersions.close', 'Stäng')}
          data-testid="versions-close"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="overflow-y-auto border-t px-3 py-2">
        <p className="leading-snug text-gray-600">{t('planVersions.intro', 'Spara ritningen som den är när du skickar den, till exempel till snickaren. Sedan kan du visa vad som ändrats, med moln runt det, så som arkitekter gör.')}</p>

        {!isReadOnly && (
          <form
            className="mt-2 flex flex-col gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('planVersions.namePlaceholder', 'Ge den ett namn (t.ex. Till snickaren)')}
              className="h-8 text-xs"
              maxLength={80}
              data-testid="versions-name"
            />
            <Button type="submit" size="sm" className="h-8 text-xs" disabled={saving} data-testid="versions-save">
              {saving ? t('planVersions.saving', 'Sparar…') : t('planVersions.save', 'Spara som rev {{rev}}', { rev })}
            </Button>
            {isDemo && <p className="text-[11px] leading-snug text-gray-500">{t('planVersions.inBrowser', 'Versionerna sparas i den här webbläsaren, som din ritning.')}</p>}
          </form>
        )}
        {isReadOnly && <p className="mt-1 text-[11px] text-gray-500">{t('planVersions.readOnlyHint', 'Den som äger projektet sparar versioner.')}</p>}

        <div className="mt-3 border-t pt-2">
          {failed && <p className="text-red-700">{t('planVersions.loadFailed', 'Kunde inte hämta versionerna.')}</p>}
          {!failed && !loading && versions.length === 0 && (
            <p className="leading-snug text-gray-500" data-testid="versions-empty">{t('planVersions.empty', 'Inga versioner än. Spara en när du skickar ritningen till någon.')}</p>
          )}
          <ul className="flex flex-col gap-1" data-testid="versions-list">
            {newestFirst.map((v) => {
              const active = compare?.fromId === v.id;
              const later = versions.filter((o) => o.createdAt > v.createdAt && o.id !== v.id);
              return (
                <li key={v.id} className={`rounded px-1.5 py-1.5 ${active ? 'bg-gray-100' : ''}`} data-testid="versions-row">
                  <div className="flex items-start gap-2 text-gray-800">
                    <RevMark rev={v.rev} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{v.name || t('planVersions.untitled', 'Utan namn')}</div>
                      <div className="text-[11px] text-gray-500">{shortDate(v.createdAt, i18n.language)}</div>
                    </div>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 pl-7">
                    <button
                      type="button"
                      onClick={() =>
                        active ? useVersionsStore.getState().hideChanges() : useVersionsStore.getState().showChanges({ fromId: v.id, toId: null })
                      }
                      className="rounded border px-2 py-0.5 text-gray-700 hover:bg-gray-50 hover:text-gray-900"
                      title={t('planVersions.showChangesHint', 'Ritar moln runt det som är nytt, flyttat eller borttaget sedan rev {{rev}}', { rev: v.rev })}
                      data-testid="versions-show"
                    >
                      {active ? t('planVersions.hideChanges', 'Dölj molnen') : t('planVersions.showChanges', 'Visa ändringar sedan dess')}
                    </button>
                    {active && later.length > 0 && (
                      <label className="flex items-center gap-1 text-[11px] text-gray-500">
                        {t('planVersions.compareWith', 'Jämför med')}
                        <select
                          className="rounded border bg-white px-1 py-0.5 text-[11px] text-gray-800"
                          value={compare?.toId ?? ''}
                          onChange={(e) => useVersionsStore.getState().showChanges({ fromId: v.id, toId: e.target.value || null })}
                          data-testid="versions-compare-to"
                        >
                          <option value="">{t('planVersions.now', 'Ritningen nu')}</option>
                          {later.map((o) => (
                            <option key={o.id} value={o.id}>
                              {`rev ${o.rev}${o.name ? ` · ${o.name}` : ''}`}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          {versions.length > 0 && (
            // Blind review 22 okt: the export hid under "Visa"; from here the next step is sending it.
            <button
              type="button"
              onClick={() => useEditorUiStore.getState().setDrawingSheet({ kind: 'plan' })}
              className="mt-2 w-full rounded border px-2 py-1 text-left text-gray-700 hover:bg-gray-50 hover:text-gray-900"
              title={t('planVersions.sendPdfHint', 'Öppnar ritningen som PDF i skala, med moln runt det som ändrats och revisionsraderna i ritningshuvudet')}
              data-testid="versions-send-pdf"
            >
              {t('planVersions.sendPdf', 'Skicka som PDF, med molnen')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
