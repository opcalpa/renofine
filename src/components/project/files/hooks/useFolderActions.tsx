import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useToast } from "@/hooks/use-toast";
import { displayFileName } from "@/lib/fileDisplayName";
import { isAppFolder } from "../folderGroups";
import { MoveToFolderDialog, RenameFolderDialog } from "../FolderDialogs";
import { relocateFile, relocateFolder, removeEmptyFolder } from "../storageMove";
import type { ProjectFile } from "../types";

type MoveSubject = { kind: "file"; file: ProjectFile } | { kind: "folder"; path: string };

interface Options {
  projectId: string;
  allProjectFiles: ProjectFile[];
  /** Folders known to exist with nothing listed in them yet. */
  extraFolders: string[];
  currentFolder: string;
  setCurrentFolder: (folder: string) => void;
  refreshAll: () => Promise<void>;
}

const parentOf = (path: string) => path.split("/").slice(0, -1).join("/");

/**
 * Folder management from menus: move a file, and rename, move or remove a
 * folder. Before this a folder could be created and never changed again, and
 * a file could only move by dragging it — which a phone cannot do.
 */
export function useFolderActions({
  projectId,
  allProjectFiles,
  extraFolders,
  currentFolder,
  setCurrentFolder,
  refreshAll,
}: Options) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const [moveSubject, setMoveSubject] = useState<MoveSubject | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);

  /** Every folder a person files into, with its parents, app folders left out. */
  const folders = useMemo(() => {
    const set = new Set<string>();
    const add = (path: string) => {
      const parts = path.replace(/^\/+/, "").split("/").filter(Boolean);
      for (let i = 1; i <= parts.length; i++) set.add(parts.slice(0, i).join("/"));
    };
    for (const f of allProjectFiles) if (f.folder && f.folder !== "/") add(f.folder);
    extraFolders.forEach(add);
    return [...set].filter((p) => !isAppFolder(p)).sort((a, b) => a.localeCompare(b, "sv"));
  }, [allProjectFiles, extraFolders]);

  const fileKey = (folder: string, name: string) =>
    folder ? `projects/${projectId}/${folder}/${name}` : `projects/${projectId}/${name}`;

  const reportFolderMove = useCallback(
    (result: Awaited<ReturnType<typeof relocateFolder>>, okTitle: string) => {
      if ("error" in result) {
        const description =
          result.error === "exists"
            ? t("files.folders.exists", "Det finns redan en mapp med det namnet.")
            : result.error === "into-itself"
              ? t("files.folders.intoItself", "En mapp kan inte flyttas in i sig själv.")
              : undefined;
        toast({ title: t("files.folders.moveFailed", "Mappen kunde inte flyttas"), description, variant: "destructive" });
        return false;
      }
      if (result.failed.length) {
        toast({
          title: t("files.folders.partlyMoved", "{{count}} filer flyttades inte", { count: result.failed.length }),
          description: result.failed.slice(0, 5).join(", "),
          variant: "destructive",
        });
      } else {
        toast({ title: okTitle, description: t("files.folders.movedCount", "{{count}} filer följde med", { count: result.moved }) });
      }
      return true;
    },
    [t, toast],
  );

  const followCurrent = (from: string, to: string) => {
    const cur = currentFolder.replace(/^\/+/, "");
    if (cur === from || cur.startsWith(`${from}/`)) setCurrentFolder(`/${to}${cur.slice(from.length)}`);
  };

  const pickMoveTarget = async (target: string) => {
    if (!moveSubject) return;
    if (moveSubject.kind === "file") {
      const { file } = moveSubject;
      const err = await relocateFile(projectId, file.path, fileKey(target, file.name));
      if (err) {
        toast({ title: t("files.moveError", "Kunde inte flytta filen"), description: err, variant: "destructive" });
        return;
      }
      toast({ title: t("files.fileMoved", "Fil flyttad"), description: displayFileName(file.name) });
    } else {
      const name = moveSubject.path.split("/").pop() ?? moveSubject.path;
      const to = target ? `${target}/${name}` : name;
      const result = await relocateFolder(projectId, moveSubject.path, to);
      if (!reportFolderMove(result, t("files.folders.moved", "Mappen flyttad"))) return;
      followCurrent(moveSubject.path, to);
    }
    setMoveSubject(null);
    await refreshAll();
  };

  const rename = async (newName: string) => {
    if (!renaming) return;
    const parent = parentOf(renaming);
    const to = parent ? `${parent}/${newName}` : newName;
    const result = await relocateFolder(projectId, renaming, to);
    if (!reportFolderMove(result, t("files.folders.renamed", "Mappen har bytt namn"))) return;
    followCurrent(renaming, to);
    setRenaming(null);
    await refreshAll();
  };

  const deleteFolder = useCallback(
    async (path: string) => {
      const result = await removeEmptyFolder(projectId, path);
      if (result === "not-empty") {
        toast({
          title: t("files.folders.notEmpty", "Mappen har filer kvar"),
          description: t("files.folders.notEmptyHint", "Flytta eller ta bort filerna först. En mapp tas bara bort när den är tom."),
          variant: "destructive",
        });
        return;
      }
      if (result === "failed") {
        toast({ title: t("files.folders.deleteFailed", "Mappen kunde inte tas bort"), variant: "destructive" });
        return;
      }
      toast({ title: t("files.folders.deleted", "Mappen borttagen"), description: path });
      const cur = currentFolder.replace(/^\/+/, "");
      if (cur === path || cur.startsWith(`${path}/`)) setCurrentFolder(parentOf(path) ? `/${parentOf(path)}` : "");
      await refreshAll();
    },
    [projectId, currentFolder, setCurrentFolder, refreshAll, t, toast],
  );

  const dialogs = (
    <>
      <MoveToFolderDialog
        subject={
          moveSubject ? (moveSubject.kind === "file" ? displayFileName(moveSubject.file.name) : moveSubject.path.replace(/\//g, " / ")) : null
        }
        folders={folders}
        current={
          moveSubject?.kind === "file"
            ? moveSubject.file.folder && moveSubject.file.folder !== "/"
              ? moveSubject.file.folder
              : parentOf(moveSubject.file.path.replace(`projects/${projectId}/`, ""))
            : moveSubject
              ? parentOf(moveSubject.path)
              : ""
        }
        excludeTree={moveSubject?.kind === "folder" ? moveSubject.path : undefined}
        onClose={() => setMoveSubject(null)}
        onPick={pickMoveTarget}
      />
      <RenameFolderDialog folder={renaming} onClose={() => setRenaming(null)} onRename={rename} />
    </>
  );

  return {
    dialogs,
    moveFileTo: (file: ProjectFile) => setMoveSubject({ kind: "file", file }),
    moveFolder: (path: string) => setMoveSubject({ kind: "folder", path }),
    renameFolder: setRenaming,
    deleteFolder,
  };
}
