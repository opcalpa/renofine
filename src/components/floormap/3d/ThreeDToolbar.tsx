/**
 * The 3D view's bar: walk/orbit, reset view, invert drag — and, where the
 * drawing may be changed, the object library (pick, then click the floor),
 * Ångra and Gör om in the history the plan and the wall view share.
 */

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Blocks, Footprints, Info, Maximize2, Mouse, Orbit, Redo2, PanelTop, Undo2 } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { ObjectLibraryPanel } from '../objectLibrary/ObjectLibraryPanel';
import { getUnifiedObjectById } from '../objectLibrary';
import { redo, undo } from '../editor/core/executor';
import { useEditorUiStore } from '../editor/state/uiStore';
import { useFloorMapStore } from '../store';
import { isUnifiedObjectShape } from '../editor/objects/objectModel';

const BUTTON = 'inline-flex items-center gap-1 rounded-md border border-border bg-white px-2 py-1 text-xs font-medium text-foreground hover:bg-muted';
const ICON_BUTTON = 'inline-flex h-7 w-7 items-center justify-center rounded-md border border-border bg-white text-foreground hover:bg-muted disabled:opacity-30 disabled:hover:bg-white';

interface ThreeDToolbarProps {
  mode: 'orbit' | 'walk';
  onToggleMode: () => void;
  onResetView: () => void;
  readOnly: boolean;
  placingId: string | null;
  onPlace: (definitionId: string | null) => void;
  /** "Visa tak": orbiting, the ceilings are hidden unless this is on. */
  showCeiling: boolean;
  onToggleCeiling: () => void;
  /**
   * In a frame (the landing page's scene): only the three ways to look and the ceiling; no label or help line.
   * Outside a frame the ceiling, the instructions and the mouse setting live in the top bar's Visa menu.
   */
  bare?: boolean;
}

export function ThreeDToolbar({ mode, onToggleMode, onResetView, readOnly, placingId, onPlace, showCeiling, onToggleCeiling, bare = false }: ThreeDToolbarProps) {
  const { t } = useTranslation();
  const canUndo = useEditorUiStore((s) => s.canUndo);
  const canRedo = useEditorUiStore((s) => s.canRedo);
  const paletteDragging = useEditorUiStore((s) => s.paletteDragging);
  const mouseLook = useEditorUiStore((s) => s.walkMouseLook);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const placing = placingId ? getUnifiedObjectById(placingId) : null;
  // What the help line says follows what is selected: how to change one object, or several.
  const selectedObjects = useFloorMapStore((s) =>
    s.selectedShapeIds.reduce((n, id) => {
      const shape = s.shapes.find((x) => x.id === id);
      return shape && isUnifiedObjectShape(shape) ? n + 1 : n;
    }, 0)
  );
  const help =
    mode === 'walk'
      ? t('floormap.3dWalkHelp')
      : readOnly || !selectedObjects
        ? t('floormap.3dViewHelp')
        : selectedObjects === 1
          ? t('floormap.3dSelectedHelp')
          : t('floormap.3dSeveralHelp', { count: selectedObjects });

  return (
    <div className="absolute top-4 left-4 right-4 flex flex-col items-start gap-2 pointer-events-none">
      <div className="pointer-events-auto bg-white/90 backdrop-blur-sm rounded-lg shadow-lg p-2 text-sm text-muted-foreground">
        <div className="flex flex-wrap items-center gap-2">
          {/* In the planner Gå runt is a view in the top bar's switcher (dom 14 dec § 5); the landing page's scene has no switcher. */}
          {bare && (
            <button type="button" data-testid="3d-mode-toggle" onClick={onToggleMode} className={BUTTON}>
              {mode === 'walk' ? <Orbit className="h-3.5 w-3.5" /> : <Footprints className="h-3.5 w-3.5" />}
              {mode === 'walk' ? t('floormap.3dOrbit') : t('floormap.3dWalk')}
            </button>
          )}
          <button type="button" onClick={onResetView} className={cn(BUTTON, bare && 'ml-1')}>
            <Maximize2 className="h-3.5 w-3.5" />
            {t('floormap.3dResetView')}
          </button>
          {/* Gå as in a game: the mouse turns the head without a press, WASD walks, Esc lets go. A computer's, not a phone's. */}
          {mode === 'walk' && (
            <button
              type="button"
              data-testid="3d-mouse-look"
              aria-pressed={mouseLook}
              title={t('floormap.3dMouseLookHint')}
              onClick={() => useEditorUiStore.getState().setWalkMouseLook(true)}
              className={cn(BUTTON, 'ml-1 hidden md:inline-flex', mouseLook && 'border-foreground/40 bg-muted')}
            >
              <Mouse className="h-3.5 w-3.5" />
              {t('floormap.3dMouseLook')}
            </button>
          )}
          {bare && mode === 'orbit' && (
            <button
              type="button"
              data-testid="3d-show-ceiling"
              aria-pressed={showCeiling}
              title={t('floormap.3dShowCeilingHint', 'Lägg taket på rummen. Uppifrån skymmer det allt; när du går runt syns taket alltid.')}
              onClick={onToggleCeiling}
              className={cn(BUTTON, 'ml-1', showCeiling && 'border-foreground/40 bg-muted')}
            >
              <PanelTop className="h-3.5 w-3.5" />
              {t('floormap.3dShowCeiling', 'Visa tak')}
            </button>
          )}
          {/* In the planner the rail places and undoes, as in the plan; the landing page's bare scene has no rail. */}
          {!readOnly && bare && (
            <>
              <span className="mx-1 h-5 w-px bg-border" aria-hidden />
              <Popover open={libraryOpen} onOpenChange={setLibraryOpen}>
                <PopoverTrigger asChild>
                  <button type="button" data-testid="3d-add-object" className={BUTTON} title={t('floormap.3dAddObjectHint')}>
                    <Blocks className="h-3.5 w-3.5" />
                    {t('floormap.3dAddObject')}
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  side="bottom"
                  align="start"
                  className={cn('flex h-96 w-72 flex-col p-0 transition-opacity', paletteDragging && 'pointer-events-none opacity-30')}
                >
                  <ObjectLibraryPanel
                    onSelectObject={(def) => {
                      onPlace(def.id);
                      setLibraryOpen(false);
                    }}
                    selectedObjectId={placingId ?? undefined}
                    viewMode="floorplan"
                    autoFocusSearch
                  />
                </PopoverContent>
              </Popover>
              <button type="button" data-testid="3d-undo" className={ICON_BUTTON} disabled={!canUndo} onClick={() => undo()} title={`${t('floormap.undo')} (⌘Z)`} aria-label={t('floormap.undo')}>
                <Undo2 className="h-3.5 w-3.5" />
              </button>
              <button type="button" data-testid="3d-redo" className={ICON_BUTTON} disabled={!canRedo} onClick={() => redo()} title={`${t('floormap.redo')} (⇧⌘Z)`} aria-label={t('floormap.redo')}>
                <Redo2 className="h-3.5 w-3.5" />
              </button>
            </>
          )}
          {!bare && (
            // How the mouse works lives behind ⓘ, not as a line across the scene (Carl 30 nov): it follows
            // what is selected, so the tips are for what the hand is on.
            <Popover>
              <PopoverTrigger asChild>
                <button type="button" data-testid="3d-help-open" className={cn(ICON_BUTTON, 'hidden md:inline-flex')} title={t('floormap.3dHelpTitle', 'Så styr du med musen')} aria-label={t('floormap.3dHelpTitle', 'Så styr du med musen')}>
                  <Info className="h-3.5 w-3.5" />
                </button>
              </PopoverTrigger>
              <PopoverContent side="bottom" align="start" className="w-72 p-3">
                <ul data-testid="3d-help" className="flex flex-col gap-1.5 text-xs text-foreground">
                  {help.split(' · ').map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </PopoverContent>
            </Popover>
          )}
        </div>
      </div>
      {placing && (
        <div data-testid="3d-place-hint" className="pointer-events-auto bg-white/90 backdrop-blur-sm rounded-lg shadow-lg px-3 py-2 flex items-center gap-3 text-xs text-foreground">
          <span>
            {(placing.wallBehavior.defaultElevationMM ?? 0) > 0
              ? t('floormap.3dPlaceHintWall', 'Klicka på väggen där {{name}} ska sitta. Dra för att se dig om.', { name: t(placing.nameKey, placing.name) })
              : t('floormap.3dPlaceHint', { name: t(placing.nameKey, placing.name) })}
          </span>
          <button type="button" className={BUTTON} onClick={() => onPlace(null)}>
            {t('floormap.3dPlaceCancel')}
          </button>
        </div>
      )}
    </div>
  );
}

