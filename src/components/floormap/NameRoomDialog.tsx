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
  /** What the fixtures in a nameless room say it is (a WC and a shower: Badrum): that chip starts lit. */
  suggestedType?: RoomType;
}

export const NameRoomDialog: React.FC<NameRoomDialogProps> = ({
  open,
  onOpenChange,
  onConfirm,
  onCancel,
  modal = true,
  side = 'right',
  defaultName = '',
  projectRooms = [],
  suggestedType,
}) => {
  const { t } = useTranslation();
  const [roomName, setRoomName] = useState(defaultName);
  const [selectedPreset, setSelectedPreset] = useState<string | null>(null);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);

  const reset = () => {
    setRoomName('');
    setSelectedPreset(null);
    setSelectedRoomId(null);
  };

  // One room in the project not yet on the plan (Renaida's "Kök"): that is
  // almost surely the one being drawn. Shown selected, so it can be changed —
  // left unlinked, the room list kept Renaida's guess (Cowork F115).
  useEffect(() => {
    if (open && projectRooms.length === 1 && !selectedRoomId && !selectedPreset) {
      setSelectedRoomId(projectRooms[0].id);
      setRoomName(projectRooms[0].name);
    }
  }, [open, projectRooms]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open || defaultName || projectRooms.length === 1 || !suggestedType) return;
    const preset = ROOM_PRESETS.find((p) => p.roomType === suggestedType);
    if (preset && !selectedPreset && !selectedRoomId) {
      setSelectedPreset(preset.value);
      setRoomName(t(preset.labelKey, preset.defaultName));
    }
  }, [open, suggestedType]); // eslint-disable-line react-hooks/exhaustive-deps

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

  const handlePresetClick = (preset: typeof ROOM_PRESETS[0]) => {
    setSelectedPreset(preset.value);
    setSelectedRoomId(null);
    setRoomName(t(preset.labelKey, preset.defaultName));
  };

  const handleProjectRoomClick = (room: ProjectRoomOption) => {
    setSelectedRoomId(room.id);
    setSelectedPreset(null);
    setRoomName(room.name);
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
        onInteractOutside={() => {
          leftByOutside.current = true;
        }}
        className={cn(
          "sm:max-w-[425px]",
          // Beside the drawing, not on top of the room it is asking about.
          !modal && "md:top-auto md:bottom-6 md:translate-x-0 md:translate-y-0",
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
                  return (
                    <button
                      key={room.id}
                      type="button"
                      onClick={() => handleProjectRoomClick(room)}
                      className={cn(
                        "flex items-center gap-2 px-3 py-2 rounded-full border text-sm font-medium transition-colors",
                        isActive
                          ? "border-primary bg-primary/10 text-primary"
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
                return (
                  <button
                    key={preset.value}
                    type="button"
                    data-testid={`name-room-preset-${preset.value}`}
                    aria-pressed={isActive}
                    onClick={() => handlePresetClick(preset)}
                    className={cn(
                      "flex items-center gap-2 px-3 py-2 rounded-full border text-sm font-medium transition-colors",
                      isActive
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border hover:bg-accent hover:text-accent-foreground"
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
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
              placeholder={t('nameRoomDialog.placeholder')}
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
