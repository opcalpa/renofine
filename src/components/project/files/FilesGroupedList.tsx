import { Fragment, useCallback, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown, ChevronRight, Folder, FolderInput, FolderOpen, MoreVertical, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TableCell, TableRow } from "@/components/ui/table";
import { FileTableRow, type FileRowContext } from "./FileTableRow";
import { DEFAULT_OPEN_GROUP, isImageGroup, type FolderGroup } from "./folderGroups";
import type { ProjectFile } from "./types";

const OPEN_KEY = "files_open_groups";

function readOpen(): Set<string> {
  try {
    const raw = localStorage.getItem(OPEN_KEY);
    if (raw) return new Set(JSON.parse(raw) as string[]);
  } catch {
    // Private window or blocked storage: fall back to the default below.
  }
  return new Set([DEFAULT_OPEN_GROUP]);
}

function writeOpen(open: Set<string>) {
  try {
    localStorage.setItem(OPEN_KEY, JSON.stringify([...open]));
  } catch {
    // Remembering which groups were open is a convenience, never a requirement.
  }
}

interface FilesGroupedListProps {
  groups: FolderGroup[];
  ctx: FileRowContext;
  /** Columns in the table, so a group header and a grid can span them all. */
  colSpan: number;
  /** A search or filter is on: every group with a hit opens, or hits hide. */
  forceOpen: boolean;
  formatFileSize: (bytes: number) => string;
  /** Sum of the invoice amounts on the group's files, null when none is set. */
  sumAmounts: (files: ProjectFile[]) => number | null;
  renderGrid: (files: ProjectFile[]) => ReactNode;
  onOpenFolder: (path: string) => void;
  dropTarget: string | null;
  onFolderDragOver: (e: React.DragEvent, folderPath: string) => void;
  onFolderDragLeave: (e: React.DragEvent) => void;
  onFolderDrop: (e: React.DragEvent, folderPath: string) => void;
  /** Folder management; only offered on the person's own folders. */
  folderActions?: {
    onRename: (path: string) => void;
    onMove: (path: string) => void;
    onDelete: (path: string) => void;
  };
  /** "Sortera →" on the files without a folder: type them all in one go. */
  onSortLoose?: (files: ProjectFile[]) => void;
}

/**
 * The Files list as folders you open in place.
 *
 * Replaces the folder table, where every folder was a row of dashes in
 * columns that do not apply to folders and its file count only appeared after
 * opening it. A group header says what is inside before you open it; a folder
 * of pictures opens as thumbnails, not as rows of identical icons.
 */
export function FilesGroupedList({
  groups,
  ctx,
  colSpan,
  forceOpen,
  formatFileSize,
  sumAmounts,
  renderGrid,
  onOpenFolder,
  dropTarget,
  onFolderDragOver,
  onFolderDragLeave,
  onFolderDrop,
  folderActions,
  onSortLoose,
}: FilesGroupedListProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<Set<string>>(readOpen);

  const toggle = useCallback((path: string) => {
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      writeOpen(next);
      return next;
    });
  }, []);

  const firstApp = groups.findIndex((g) => g.isApp);

  return (
    <>
      {groups.map((group, index) => {
        const isOpen = forceOpen ? group.files.length > 0 : open.has(group.path);
        const size = group.files.reduce((s, f) => s + (f.size || 0), 0);
        const sum = sumAmounts(group.files);
        const label = group.labelKey ? t(group.labelKey, group.fallback) : group.fallback;
        const dropPath = group.path;
        return (
          <Fragment key={group.path || "__root__"}>
            {index === firstApp && (
              <TableRow className="hover:bg-transparent">
                <TableCell
                  colSpan={colSpan}
                  className="pt-6 text-[11px] font-medium uppercase tracking-wide text-muted-foreground"
                >
                  {t("files.groups.appSection", "Från arbeten och rum")}
                </TableCell>
              </TableRow>
            )}
            <TableRow
              className={`group/grp cursor-pointer hover:bg-muted/50 ${
                dropTarget === dropPath ? "bg-primary/10 ring-1 ring-primary/40" : ""
              }`}
              onClick={() => toggle(group.path)}
              onDragOver={group.path ? (e) => onFolderDragOver(e, dropPath) : undefined}
              onDragLeave={group.path ? onFolderDragLeave : undefined}
              onDrop={group.path ? (e) => onFolderDrop(e, dropPath) : undefined}
              aria-expanded={isOpen}
            >
              <TableCell colSpan={colSpan} className="max-md:px-2">
                <div className="flex min-w-0 items-center gap-2">
                  {isOpen ? (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  )}
                  {isOpen ? (
                    <FolderOpen className={`h-4 w-4 shrink-0 ${group.isApp || !group.path ? "text-muted-foreground" : "text-yellow-500"}`} />
                  ) : (
                    <Folder className={`h-4 w-4 shrink-0 ${group.isApp || !group.path ? "text-muted-foreground" : "text-yellow-500"}`} />
                  )}
                  <span
                    className={`min-w-0 truncate ${group.isApp || !group.path ? "text-muted-foreground" : "font-medium"}`}
                    title={group.path || undefined}
                  >
                    {label}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {t("files.groups.count", "{{count}} filer", { count: group.files.length })}
                    {size > 0 && <span className="max-md:hidden"> · {formatFileSize(size)}</span>}
                  </span>
                  {sum !== null && (
                    <span className="ml-auto shrink-0 font-display text-sm tabular-nums">
                      {sum.toLocaleString("sv-SE", { maximumFractionDigits: 0 })} kr
                    </span>
                  )}
                  {group.path && (
                    <button
                      type="button"
                      className={`${sum === null ? "ml-auto" : ""} shrink-0 rounded px-2 py-0.5 text-xs text-primary opacity-0 hover:underline focus-visible:opacity-100 group-hover/grp:opacity-100 max-md:hidden`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenFolder(group.path);
                      }}
                    >
                      {t("files.groups.openFolder", "Öppna mappen")}
                    </button>
                  )}
                  {!group.path && onSortLoose && group.files.length > 0 && (
                    <button
                      type="button"
                      className={`${sum === null ? "ml-auto" : ""} shrink-0 rounded px-2 py-0.5 text-xs font-medium text-primary hover:underline`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSortLoose(group.files);
                      }}
                    >
                      {t("files.groups.sortLoose", "Sortera →")}
                    </button>
                  )}
                  {group.path && !group.isApp && folderActions && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                        <Button
                          variant="ghost"
                          size="icon"
                          className={`${sum === null ? "max-md:ml-auto" : ""} h-7 w-7 shrink-0 opacity-100 md:opacity-0 md:group-hover/grp:opacity-100 md:focus-visible:opacity-100 data-[state=open]:opacity-100`}
                          aria-label={t("files.folders.menu", "Mappåtgärder")}
                        >
                          <MoreVertical className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                        <DropdownMenuItem onClick={() => folderActions.onRename(group.path)}>
                          <Pencil className="mr-2 h-4 w-4" />
                          {t("files.folders.rename", "Byt namn")}
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => folderActions.onMove(group.path)}>
                          <FolderInput className="mr-2 h-4 w-4" />
                          {t("files.folders.moveAction", "Flytta till mapp…")}
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          disabled={group.files.length > 0}
                          onClick={() => folderActions.onDelete(group.path)}
                          className="text-destructive focus:text-destructive"
                        >
                          <Trash2 className="mr-2 h-4 w-4" />
                          {group.files.length > 0
                            ? t("files.folders.deleteNotEmpty", "Ta bort (töm mappen först)")
                            : t("files.folders.delete", "Ta bort mappen")}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </div>
              </TableCell>
            </TableRow>
            {isOpen &&
              (isImageGroup(group) ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={colSpan} className="bg-muted/20 p-3">
                    {/* The table scrolls sideways on a phone; the thumbnails
                        stay pinned to what is on screen instead of riding off it. */}
                    <div className="sticky left-0 max-w-[calc(100vw-5rem)] md:max-w-none">
                      {renderGrid(group.files)}
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                group.files.map((file) => <FileTableRow key={file.path} file={file} ctx={ctx} nested />)
              ))}
            {isOpen && group.files.length === 0 && (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={colSpan} className="bg-muted/20 pl-12 text-xs text-muted-foreground">
                  {t("files.groups.empty", "Tom mapp — dra hit filer eller ladda upp.")}
                </TableCell>
              </TableRow>
            )}
          </Fragment>
        );
      })}
    </>
  );
}
