/**
 * Floor material + wall colour for a single selected room, straight from the
 * plan (skiva E). Each pick is ONE executor step (Cmd+Z reverts it) on the
 * shape — the source of truth for rooms without a rooms row — and is mirrored
 * into floor_spec / wall_spec when the shape is linked to one.
 */

import { useEffect, useRef, useState } from 'react';
import { Check, Layers, Paintbrush, PanelTop } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { FloorMapShape } from '../types';
import { useFloorMapStore } from '../store';
import { execute } from './core/commands';
import { useEditorUiStore } from './state/uiStore';
import { ceilingOf } from './geometry/roomSurfaces';
import {
  FLOOR_FINISH_CHOICES,
  WALL_PAINT_CHIPS,
  floorFinishUpdates,
  floorMaterialLabel,
  saveRoomFinishToDb,
  wallPaintChip,
} from '../utils/roomFinish';

const TRIGGER_CLASS =
  'flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900 data-[state=open]:bg-gray-100';

const Swatch = ({ color, testId }: { color: string; testId?: string }) => (
  <span
    className="inline-block h-3.5 w-3.5 shrink-0 rounded-sm border border-black/15"
    style={{ backgroundColor: color }}
    data-testid={testId}
  />
);

/** Make sure the finish the user just picked is visible on the plan. */
function revealSurfaces(message: string) {
  const store = useFloorMapStore.getState();
  if (!store.projectSettings.hiddenObjectCategories.includes('surface')) return;
  store.toggleObjectCategory('surface');
  toast.info(message);
}

export const RoomFinishInput = ({ room }: { room: FloorMapShape }) => {
  const { t } = useTranslation();
  const [floorOpen, setFloorOpen] = useState(false);
  const [wallOpen, setWallOpen] = useState(false);
  const colorInputRef = useRef<HTMLInputElement>(null);

  const floorLabel = floorMaterialLabel(room.surfaceLabel);
  const floorText = floorLabel ? t(floorLabel.key, floorLabel.fallback) : room.surfaceLabel;
  const wallChip = wallPaintChip(room.wallSurfaceColor);
  const wallText = wallChip ? t(wallChip.labelKey, wallChip.fallback) : room.wallSurfaceColor;
  const surfacesShownMsg = t(
    'floormap.finish.surfacesShown',
    '"Ytor & färg" är nu påslaget i Visa, så du ser golv och väggfärg på planen'
  );
  const dbErrorMsg = t(
    'floormap.finish.roomSaveError',
    'Ytan sparades på ritningen men inte i rummets detaljer'
  );

  const applyFloor = (material: string | null) => {
    setFloorOpen(false);
    execute('shape.update', { id: room.id, updates: floorFinishUpdates(material) });
    if (material) revealSurfaces(surfacesShownMsg);
    if (room.roomId) {
      void saveRoomFinishToDb(room.roomId, { floorMaterial: material }).then((ok) => {
        if (!ok) toast.error(dbErrorMsg);
      });
    }
  };

  const applyWall = (color: string | null) => {
    if ((room.wallSurfaceColor ?? null) === color) return;
    execute('shape.update', { id: room.id, updates: { wallSurfaceColor: color } });
    if (color) revealSurfaces(surfacesShownMsg);
    if (room.roomId) {
      void saveRoomFinishToDb(room.roomId, { wallColor: color }).then((ok) => {
        if (!ok) toast.error(dbErrorMsg);
      });
    }
  };

  // The native picker fires `input` on every drag tick; commit only the final
  // `change` so a custom colour is one undo step, not fifty.
  const applyWallRef = useRef(applyWall);
  applyWallRef.current = applyWall;
  useEffect(() => {
    const el = colorInputRef.current;
    if (!el) return;
    const onChange = () => applyWallRef.current(el.value);
    el.addEventListener('change', onChange);
    return () => el.removeEventListener('change', onChange);
  }, [wallOpen]);

  return (
    <div className="flex items-center gap-0.5 pl-0.5 pr-0.5">
      <Popover open={floorOpen} onOpenChange={setFloorOpen}>
        <PopoverTrigger asChild>
          <button
            className={TRIGGER_CLASS}
            data-testid="room-floor-finish"
            title={
              floorText
                ? `${t('floormap.finish.floor', 'Golv')}: ${floorText}`
                : t('floormap.finish.floorTitle', 'Välj golvmaterial för rummet')
            }
          >
            <Layers className="h-4 w-4" />
            {t('floormap.finish.floor', 'Golv')}
            {room.surfaceLabel && (
              <Swatch color={room.surfaceTint || '#e5e7eb'} testId="room-floor-finish-chip" />
            )}
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-56 p-1" data-testid="room-floor-finish-menu">
          <p className="px-2 pb-1 pt-1.5 text-xs font-medium text-muted-foreground">
            {t('floormap.finish.floorHeading', 'Golvmaterial')}
          </p>
          {FLOOR_FINISH_CHOICES.map((choice) => {
            const tint = floorFinishUpdates(choice.value).surfaceTint;
            const active = (room.surfaceLabel ?? null) === choice.value;
            return (
              <button
                key={choice.value ?? 'none'}
                className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent"
                data-testid={`floor-finish-${choice.value ?? 'none'}`}
                onClick={() => applyFloor(choice.value)}
              >
                {tint ? (
                  <Swatch color={tint} />
                ) : (
                  <span className="inline-block h-3.5 w-3.5 shrink-0 rounded-sm border border-dashed border-gray-300" />
                )}
                <span className="flex-1">{t(choice.labelKey, choice.fallback)}</span>
                {active && <Check className="h-3.5 w-3.5 text-primary" />}
              </button>
            );
          })}
        </PopoverContent>
      </Popover>

      <Popover open={wallOpen} onOpenChange={setWallOpen}>
        <PopoverTrigger asChild>
          <button
            className={TRIGGER_CLASS}
            data-testid="room-wall-finish"
            title={
              wallText
                ? `${t('floormap.finish.walls', 'Väggar')}: ${wallText}`
                : t('floormap.finish.wallsTitle', 'Välj väggfärg för rummet')
            }
          >
            <Paintbrush className="h-4 w-4" />
            {t('floormap.finish.walls', 'Väggar')}
            {room.wallSurfaceColor && (
              <Swatch color={room.wallSurfaceColor} testId="room-wall-finish-chip" />
            )}
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto p-2" data-testid="room-wall-finish-menu">
          <p className="pb-1.5 text-xs font-medium text-muted-foreground">
            {t('floormap.finish.wallsHeading', 'Väggfärg')}
          </p>
          <div className="grid grid-cols-5 gap-1.5">
            {WALL_PAINT_CHIPS.map((chip) => {
              const active = room.wallSurfaceColor?.toLowerCase() === chip.hex;
              return (
                <button
                  key={chip.hex}
                  className={`h-7 w-7 rounded-md border transition-transform hover:scale-110 ${
                    active ? 'ring-2 ring-primary ring-offset-1' : 'border-black/15'
                  }`}
                  style={{ backgroundColor: chip.hex }}
                  data-testid={`wall-paint-${chip.fallback.toLowerCase()}`}
                  title={t(chip.labelKey, chip.fallback)}
                  aria-label={t(chip.labelKey, chip.fallback)}
                  onClick={() => {
                    applyWall(chip.hex);
                    setWallOpen(false);
                  }}
                />
              );
            })}
          </div>
          <div className="mt-2 flex items-center justify-between gap-2 border-t pt-2 text-xs text-muted-foreground">
            <label className="flex cursor-pointer items-center gap-1.5">
              <input
                ref={colorInputRef}
                type="color"
                className="h-6 w-6 cursor-pointer rounded border p-0"
                defaultValue={
                  /^#[0-9a-f]{6}$/i.test(room.wallSurfaceColor ?? '') ? room.wallSurfaceColor ?? undefined : '#ffffff'
                }
                data-testid="wall-paint-custom"
              />
              {t('floormap.finish.customColor', 'Egen färg')}
            </label>
            {room.wallSurfaceColor && (
              <button
                className="rounded px-1.5 py-0.5 hover:bg-accent hover:text-foreground"
                data-testid="wall-paint-clear"
                onClick={() => {
                  applyWall(null);
                  setWallOpen(false);
                }}
              >
                {t('floormap.finish.clear', 'Ta bort')}
              </button>
            )}
          </div>
        </PopoverContent>
      </Popover>

      {/* The ceiling has its own rows in the room panel: colour, finish, height. */}
      <button
        className={TRIGGER_CLASS}
        data-testid="room-ceiling-finish"
        title={t('floormap.finish.ceilingTitle', 'Välj takfärg och ytskikt för rummet')}
        onClick={() => useEditorUiStore.getState().setRoomPanelId(room.id, null, 'ceiling-paint')}
      >
        <PanelTop className="h-4 w-4" />
        {t('floormap.finish.ceiling', 'Tak')}
        {ceilingOf(room).color && <Swatch color={ceilingOf(room).color!} testId="room-ceiling-finish-chip" />}
      </button>
    </div>
  );
};
