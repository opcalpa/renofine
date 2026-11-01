/**
 * Egna mallar (avskalningen 31 okt, Carls beslut 3 i granskning.md § 7): the Mallar tab is gone.
 * Its 25 built-in templates repeated Objekt and Öppning; what was the person's own, a selection
 * saved as a template, is the last shelf in Objekt, and "Spara som mall" is on the selection's
 * right-click menu.
 *
 * A template is placed at the middle of the view through the executor: one undo step, its
 * shapes linked by their groupId.
 */
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronRight, Bookmark } from 'lucide-react';
import { toast } from 'sonner';
import { getTemplates, placeTemplateShapes, type Template } from '../templateDefinitions';
import { TemplatePreview } from '../TemplatePreview';
import { SaveTemplateDialog } from '../SaveTemplateDialog';
import { useFloorMapStore } from '../store';
import { useEditorUiStore } from './state/uiStore';
import { commit } from './core/executor';

export function placeTemplate(template: Template, undoLabel: string): boolean {
  const { viewState, currentPlanId, setSelectedShapeIds } = useFloorMapStore.getState();
  if (!currentPlanId) return false;
  const worldX = (window.innerWidth / 2 - viewState.panX) / viewState.zoom;
  const worldY = (window.innerHeight / 2 - viewState.panY) / viewState.zoom;
  const placed = placeTemplateShapes(template, { x: worldX, y: worldY }, currentPlanId);
  if (placed.length === 0) return false;
  commit(undoLabel, placed.map((shape) => ({ op: 'add' as const, shape })));
  setSelectedShapeIds(placed.map((s) => s.id));
  return true;
}

/** The last shelf in Objekt: the person's own templates. Not shown before there is one. */
export function OwnTemplatesShelf({ query, onPlaced }: { query: string; onPlaced?: () => void }) {
  const { t } = useTranslation();
  const [own, setOwn] = useState<Template[]>([]);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let active = true;
    void getTemplates().then((list) => active && setOwn(list));
    return () => {
      active = false;
    };
  }, []);
  const q = query.trim().toLowerCase();
  const shown = useMemo(
    () => (q ? own.filter((tpl) => [tpl.name, tpl.description ?? '', tpl.category].some((s) => s.toLowerCase().includes(q))) : own),
    [own, q],
  );
  if (!shown.length) return null;
  const expanded = open || !!q;
  return (
    <div className="mb-2" data-testid="own-templates">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground"
      >
        {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        <Bookmark className="h-4 w-4" />
        <span>{t('templates.ownShelf', 'Egna mallar')}</span>
        <span className="ml-auto text-xs text-muted-foreground">{shown.length}</span>
      </button>
      {expanded && (
        <div className="mt-2 grid grid-cols-3 gap-2 px-1">
          {shown.map((template) => (
            <button
              key={template.id}
              className="flex flex-col items-center rounded-lg border-2 border-transparent p-2 transition-all hover:border-muted hover:bg-muted/50"
              onClick={() => {
                if (!placeTemplate(template, t('templates.placeUndoLabel', 'Placera mall'))) return;
                toast.success(t('templates.placed', 'Mallen "{{name}}" placerad', { name: template.name }));
                onPlaced?.();
              }}
              title={template.description || template.name}
              data-testid="own-template"
            >
              <TemplatePreview template={template} width={40} height={40} />
              <span className="mt-1 line-clamp-2 w-full text-center text-xs leading-tight">{template.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** The save dialog for "Spara som mall", opened from the selection's menu. */
export function SaveTemplateHost() {
  const ids = useEditorUiStore((s) => s.saveTemplateIds);
  const shapes = useFloorMapStore((s) => s.shapes);
  const selected = useMemo(() => (ids ? shapes.filter((s) => ids.includes(s.id)) : []), [ids, shapes]);
  return (
    <SaveTemplateDialog
      open={!!ids}
      onOpenChange={(o) => !o && useEditorUiStore.getState().setSaveTemplateIds(null)}
      selectedShapes={selected}
    />
  );
}
