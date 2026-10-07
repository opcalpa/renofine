import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Folder, FolderPlus, Home, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cleanFolderName } from "./storageMove";

/** Says what the folder will be called when the typed name had to change. */
export function SavedAsHint({ typed, cleaned }: { typed: string; cleaned: string }) {
  const { t } = useTranslation();
  if (!typed.trim() || typed.trim() === cleaned) return null;
  return (
    <p className="mt-1.5 text-xs text-muted-foreground">
      {cleaned
        ? t("files.folders.savedAs", "Sparas som \u201d{{name}}\u201d — å, ä, ö och specialtecken går inte i mappnamn.", { name: cleaned })
        : t("files.folders.invalidName", "Namnet behöver minst en bokstav eller siffra.")}
    </p>
  );
}

interface MoveToFolderDialogProps {
  /** What is being moved, for the title; null closes the dialog. */
  subject: string | null;
  /** Folders a person files into (relative, no leading slash). */
  folders: string[];
  /** Where the subject sits now — shown, not offered. */
  current: string;
  /** A folder cannot move into itself or anything under it. */
  excludeTree?: string;
  onClose: () => void;
  onPick: (folder: string) => Promise<void>;
}

/**
 * "Flytta till mapp…" — the menu route for what drag-and-drop already did.
 * Dragging does not exist on a phone and is hard to find on a laptop; a move
 * has to be reachable from the row's own menu.
 */
export function MoveToFolderDialog({ subject, folders, current, excludeTree, onClose, onPick }: MoveToFolderDialogProps) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState<string | null>(null);
  const [newName, setNewName] = useState("");

  useEffect(() => {
    if (subject) setNewName("");
  }, [subject]);

  const options = ["", ...folders].filter(
    (f) => !excludeTree || (f !== excludeTree && !f.startsWith(`${excludeTree}/`)),
  );

  const pick = async (folder: string) => {
    setBusy(folder);
    try {
      await onPick(folder);
    } finally {
      setBusy(null);
    }
  };

  const created = cleanFolderName(newName);

  return (
    <Dialog open={!!subject} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("files.folders.moveTitle", "Flytta till mapp")}</DialogTitle>
          <DialogDescription className="truncate">{subject}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1">
          {options.map((folder) => {
            const here = folder === current;
            return (
              <Button
                key={folder || "__root__"}
                variant="ghost"
                className="h-auto justify-start gap-2 py-2 text-left"
                disabled={here || busy !== null}
                onClick={() => pick(folder)}
              >
                {folder ? (
                  <Folder className="h-4 w-4 shrink-0 text-yellow-500" />
                ) : (
                  <Home className="h-4 w-4 shrink-0 text-muted-foreground" />
                )}
                <span className="min-w-0 flex-1 truncate whitespace-normal">
                  {folder ? folder.replace(/\//g, " / ") : t("files.folders.root", "Utan mapp (projektets rot)")}
                </span>
                {here && (
                  <span className="shrink-0 text-xs text-muted-foreground">{t("files.folders.here", "ligger här")}</span>
                )}
                {busy === folder && <Loader2 className="h-4 w-4 shrink-0 animate-spin" />}
              </Button>
            );
          })}
        </div>
        <form
          className="flex gap-2 border-t pt-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (created) void pick(created);
          }}
        >
          <Input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={t("files.folders.newPlaceholder", "Ny mapp…")}
            disabled={busy !== null}
          />
          <Button type="submit" variant="outline" className="shrink-0 gap-1.5" disabled={!created || busy !== null}>
            <FolderPlus className="h-4 w-4" />
            {t("files.folders.moveToNew", "Flytta dit")}
          </Button>
        </form>
        <SavedAsHint typed={newName} cleaned={created} />
      </DialogContent>
    </Dialog>
  );
}

interface RenameFolderDialogProps {
  /** Folder path being renamed; null closes. */
  folder: string | null;
  onClose: () => void;
  onRename: (newName: string) => Promise<void>;
}

export function RenameFolderDialog({ folder, onClose, onRename }: RenameFolderDialogProps) {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const currentName = folder?.split("/").pop() ?? "";

  useEffect(() => {
    if (folder) setName(folder.split("/").pop() ?? "");
  }, [folder]);

  const cleaned = cleanFolderName(name);
  const submit = async () => {
    if (!cleaned || cleaned === currentName) return;
    setBusy(true);
    try {
      await onRename(cleaned);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={!!folder} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("files.folders.renameTitle", "Byt namn på mappen")}</DialogTitle>
          <DialogDescription>
            {t("files.folders.renameHint", "Filerna i mappen följer med, och kopplingar till arbeten och inköp behålls.")}
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <Input value={name} onChange={(e) => setName(e.target.value)} autoFocus disabled={busy} />
          <SavedAsHint typed={name} cleaned={cleaned} />
          <DialogFooter className="mt-4">
            <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
              {t("common.cancel", "Avbryt")}
            </Button>
            <Button type="submit" disabled={!cleaned || cleaned === currentName || busy}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t("common.save", "Spara")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
