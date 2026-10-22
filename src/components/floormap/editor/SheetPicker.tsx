/**
 * Blad-väljaren beside the view settings: Alla lager · Planritning · Golv ·
 * El & tak. Picking a sheet sets the switches in its row of `sheets.ts`; the
 * button names the sheet the switches match, or "Eget urval".
 */

import { Check, Eye, History, FileDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useEditorUiStore } from './state/uiStore';
import { useFloorMapStore } from '../store';
import { SHEETS, activeSheet, sheetSettings } from './sheets';
import { useVersionsStore } from './versions/versionsStore';

export const SheetPicker = () => {
  const { t } = useTranslation();
  const hidden = useFloorMapStore((s) => s.projectSettings.hiddenObjectCategories);
  const patterns = useFloorMapStore((s) => s.projectSettings.showSurfacePatterns);
  const active = activeSheet({ hiddenObjectCategories: hidden, showSurfacePatterns: patterns });
  const name = active ? t(active.labelKey, active.fallback) : t('sheets.custom', 'Eget urval');

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="h-8 gap-1.5 px-2 text-xs text-muted-foreground"
          title={t('sheets.title', 'Visa: välj vad ritningen ska visa')}
          data-testid="sheet-picker"
        >
          <Eye className="h-4 w-4" />
          <span className="max-md:hidden">{t('sheets.trigger', 'Visa: {{name}}', { name })}</span>
        </Button>
      </DropdownMenuTrigger>
      {/* z above the demo banner (z-[59]), like the view settings */}
      <DropdownMenuContent align="end" sideOffset={8} className="z-[70] w-72">
        {SHEETS.map((sheet) => (
          <DropdownMenuItem
            key={sheet.id}
            onClick={() => {
              const store = useFloorMapStore.getState();
              store.setProjectSettings(sheetSettings(sheet, store.projectSettings.hiddenObjectCategories));
            }}
            className="flex cursor-pointer items-start gap-2 py-2"
            data-testid={`sheet-${sheet.id}`}
          >
            <Check className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${active?.id === sheet.id ? 'opacity-100' : 'opacity-0'}`} />
            <span className="min-w-0">
              <span className="block text-sm">{t(sheet.labelKey, sheet.fallback)}</span>
              <span className="block text-[11px] leading-snug text-muted-foreground">{t(sheet.hintKey, sheet.hintFallback)}</span>
            </span>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        {/* Versions and their revision clouds are a way of looking at the drawing too (plan-versions-and-revision-clouds). */}
        <DropdownMenuItem
          onClick={() => useVersionsStore.getState().setOpen(true)}
          className="flex cursor-pointer items-start gap-2 py-2"
          data-testid="sheet-versions"
        >
          <History className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          <span className="min-w-0">
            <span className="block text-sm">{t('planVersions.menuItem', 'Ändringar sedan en version')}</span>
            <span className="block text-[11px] leading-snug text-muted-foreground">{t('planVersions.menuHint', 'Spara ritningen som den är, och visa sedan med moln vad som ändrats')}</span>
          </span>
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => useEditorUiStore.getState().setDrawingSheet({ kind: active && active.id !== 'all' ? active.id : 'plan' })}
          className="flex cursor-pointer items-start gap-2 py-2"
          data-testid="export-drawing"
        >
          <FileDown className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span className="min-w-0">
            <span className="block text-sm">{t('drawingSheet.export', 'Exportera som ritning')}</span>
            <span className="block text-[11px] leading-snug text-muted-foreground">
              {t('drawingSheet.exportHint', 'Bladet som PDF i skala, med ritningshuvud, att skicka till snickaren')}
            </span>
          </span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
