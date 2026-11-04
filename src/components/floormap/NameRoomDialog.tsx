import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ROOM_PRESETS, presetIconForName, type ProjectRoomOption } from './roomPresets';
import { cn } from '@/lib/utils';
import type { RoomType } from './utils/roomType';
import { displayRoomName } from './utils/roomName';

interface NameRoomDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /**
   * roomId is set when the user picked an existing project room, so the shape links to it.
   * roomType is set when a chip was picked: the chip chooses the type, a typed name lets the name tell it.
   */
  onConfirm: (roomName: string, color?: string, roomId?: string, roomType?: RoomType) => void;
  onCancel: () => void;
  /** Escape: the name is left as it is and, in a drawing tool, the tool too (beslut 27 okt: one Esc). */
  onEscape?: () => void;
  /**
   * false = the drawing stays usable around it: no backdrop, and a click
   * outside keeps the room's current name and still reaches the canvas
   * (the v2 editor; a late dialog used to swallow the next click, CW-F10/C-F05).
   */
  modal?: boolean;
  /** Non-modal only: the side of the screen the card sits on, away from the room. */
  side?: 'left' | 'right';
  defaultName?: string;
  /** The project's already-created rooms that aren't placed on the plan yet. */
  projectRooms?: ProjectRoomOption[];
  /** What the fixtures in a nameless room say it is (a WC and a shower: Badrum): offered, never chosen for her. */
  suggestedType?: RoomType;
  /**
   * Ångra/Gör om pressed while the card has nothing typed: the keys belong to
   * the drawing, not to an empty text field (Code varv 4, F410).
   */
  onHistoryKey?: (redo: boolean) => void;
}

export const NameRoomDialog: React.FC<NameRoomDialogProps> = ({
  open,
  onOpenChange,
  onConfirm,
  onCancel,
  onEscape,
  modal = true,
  side = 'right',
  defaultName = '',
  projectRooms = [],
  suggestedType,
  onHistoryKey,
}) => {
  const { t } = useTranslation();
  const [roomName, setRoomName] = useState('');
  const [selectedPreset, setSelectedPreset] = useState<string | null>(null);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);

  const reset = () => {
    setRoomName('');
    setSelectedPreset(null);
    setSelectedRoomId(null);
  };

  // Every opening starts empty. Closed with the X, the card kept the last
  // room's choice and offered it as this room's name (Code varv 4, F411).
  useEffect(() => {
    if (open) reset();
  }, [open]);

  // A guess is offered, never chosen for her (F411): the one project room not
  // yet on the plan (Renaida's "Kök", Cowork F115), or what the fixtures say.
  // It shows as the field's grey hint and an outlined chip; Enter on an empty
  // field saves nothing, and typing the room's name still links to it.
  const suggestion: { name: string; roomId?: string; preset?: string } | null = (() => {
    if (projectRooms.length === 1) return { name: projectRooms[0].name, roomId: projectRooms[0].id };
    if (defaultName || !suggestedType) return null;
    const preset = ROOM_PRESETS.find((p) => p.roomType === suggestedType);
    return preset ? { name: t(preset.labelKey, preset.defaultName), preset: preset.value } : null;
  })();

  const handleConfirm = () => {
    if (roomName.trim()) {
      // Typing a project room's own name links to it instead of making a twin.
      const linkId =
        selectedRoomId ??
        projectRooms.find((r) => r.name.trim().toLowerCase() === roomName.trim().toLowerCase())?.id ??
        null;
      const preset = ROOM_PRESETS.find(p => p.value === selectedPreset);
      const color = linkId ? projectRooms.find(r => r.id === linkId)?.color : preset?.color;
      onConfirm(roomName.trim(), color, linkId ?? undefined, preset?.roomType);
      reset();
    }
  };

  const handleCancel = () => {
    onCancel();
    reset();
  };

  // A chip is the answer to "Namnge rummet": one click names the room and closes (beslut 27 okt;
  // it only filled the field and Spara was still needed, kvalitetsvarvet 22 okt).
  const handlePresetClick = (preset: typeof ROOM_PRESETS[0]) => {
    onConfirm(t(preset.labelKey, preset.defaultName), preset.color, undefined, preset.roomType);
    reset();
  };

  const handleProjectRoomClick = (room: ProjectRoomOption) => {
    onConfirm(room.name, room.color, room.id, undefined);
    reset();
  };

  /** Cmd/Ctrl+Z, Cmd+Shift+Z, Ctrl+Y: the drawing's, unless she is undoing her own typing. */
  const handleHistoryKey = (e: React.KeyboardEvent) => {
    if (!onHistoryKey || !(e.metaKey || e.ctrlKey)) return;
    const key = e.key.toLowerCase();
    if (key !== 'z' && key !== 'y') return;
    const target = e.target as HTMLElement;
    if (target instanceof HTMLInputElement && target.value !== '') return;
    e.preventDefault();
    e.stopPropagation();
    onHistoryKey(key === 'y' || e.shiftKey);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && roomName.trim()) {
      e.preventDefault();
      handleConfirm();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      handleCancel();
    }
  };

  const hasProjectRooms = projectRooms.length > 0;
  // A type the project already has is offered once, under "Projektets rum" (C-F05).
  const projectNames = new Set(projectRooms.map((r) => r.name.trim().toLowerCase()));
  const presets = ROOM_PRESETS.filter(
    (p) => !projectNames.has(t(p.labelKey, p.defaultName).trim().toLowerCase())
  );

  // A click outside ("Spara min ritning", the canvas) keeps the name she chose instead of
  // dropping it without a word (blind review 22 okt). Escape and the close button still cancel.
  const leftByOutside = useRef(false);
  const handleOpenChange = (next: boolean) => {
    const outside = leftByOutside.current;
    leftByOutside.current = false;
    const name = roomName.trim();
    if (!next && outside && name && name !== defaultName.trim()) {
      handleConfirm();
      return;
    }
    onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange} modal={modal}>
      <DialogContent
        onEscapeKeyDown={() => onEscape?.()}
        onKeyDown={handleHistoryKey}
        onInteractOutside={() => {
          leftByOutside.current = true;
        }}
        className={cn(
          "sm:max-w-[425px]",
          // Beside the drawing, not on top of the room it is asking about.
          // Above the zoom bar and Renaida's button in the corner, so zooming stays in reach (blind review 4 nov).
          !modal && "md:top-auto md:bottom-20 md:translate-x-0 md:translate-y-0",
          !modal && (side === 'right' ? "md:left-auto md:right-6" : "md:left-24 md:right-auto")
        )}
      >
        <DialogHeader>
          <DialogTitle>{t('nameRoomDialog.title')}</DialogTitle>
          <DialogDescription>
            {t('nameRoomDialog.description')}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-4">
          {/* Project rooms — steer the user to the rooms they already created. */}
          {hasProjectRooms && (
            <div className="grid gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                {t('nameRoomDialog.yourRooms', 'Projektets rum')}
              </span>
              <div className="grid grid-cols-3 gap-2">
                {projectRooms.map((room) => {
                  const Icon = presetIconForName(room.name);
                  const isActive = selectedRoomId === room.id;
                  const isSuggested = !isActive && !selectedPreset && !roomName && suggestion?.roomId === room.id;
                  return (
                    <button
                      key={room.id}
                      type="button"
                      onClick={() => handleProjectRoomClick(room)}
                      aria-pressed={isActive}
                      className={cn(
                        "flex items-center gap-2 px-3 py-2 rounded-full border text-sm font-medium transition-colors",
                        isActive
                          ? "border-primary bg-primary/10 text-primary"
                          : isSuggested
                            ? "border-dashed border-primary/60 text-primary hover:bg-primary/5"
                            : "border-border hover:bg-accent hover:text-accent-foreground"
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{room.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Default room type presets (fallback / new room types) */}
          <div className="grid gap-2">
            {hasProjectRooms && (
              <span className="text-xs font-medium text-muted-foreground">
                {t('nameRoomDialog.commonRooms', 'Vanliga rum')}
              </span>
            )}
            <div className="grid grid-cols-3 gap-2">
              {presets.map((preset) => {
                const Icon = preset.icon;
                const isActive = selectedPreset === preset.value;
                const isSuggested = !isActive && !selectedRoomId && !roomName && suggestion?.preset === preset.value;
                return (
                  <button
                    key={preset.value}
                    type="button"
                    data-testid={`name-room-preset-${preset.value}`}
                    aria-pressed={isActive}
                    onClick={() => handlePresetClick(preset)}
                    title={t(preset.labelKey, preset.defaultName)}
                    className={cn(
                      // Three across: tight enough that "Vardagsrum" fits whole (blind review 4 nov: "Vardags…").
                      "flex min-w-0 items-center gap-1.5 px-2.5 py-2 rounded-full border text-[13px] font-medium transition-colors",
                      isActive
                        ? "border-primary bg-primary/10 text-primary"
                        : isSuggested
                          ? "border-dashed border-primary/60 text-primary hover:bg-primary/5"
                          : "border-border hover:bg-accent hover:text-accent-foreground"
                    )}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{t(preset.labelKey, preset.defaultName)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom name input */}
          <div className="grid grid-cols-4 items-center gap-4">
            <Label htmlFor="room-name" className="text-right">
              {t('common.name')}
            </Label>
            <Input
              id="room-name"
              value={roomName}
              onChange={(e) => {
                setRoomName(e.target.value);
                setSelectedPreset(null);
                setSelectedRoomId(null);
              }}
              onKeyDown={handleKeyDown}
              placeholder={suggestion ? t('nameRoomDialog.suggestion', 'Förslag: {{name}}', { name: suggestion.name }) : t('nameRoomDialog.placeholder')}
              className="col-span-3"
              autoFocus
            />
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={handleCancel}>
            {defaultName
              ? t('nameRoomDialog.keepName', 'Behåll "{{name}}"', { name: displayRoomName(defaultName, t) })
              : t('nameRoomDialog.skip', 'Hoppa över')}
          </Button>
          <Button
            type="submit"
            onClick={handleConfirm}
            disabled={!roomName.trim()}
          >
            {t('common.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
