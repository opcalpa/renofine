import type { ReactNode } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { TableCell, TableRow } from "@/components/ui/table";
import { Loader2 } from "lucide-react";
import { displayFileName } from "@/lib/fileDisplayName";
import { FileActionMenu } from "./FileActionMenu";
import { FileColumnCell, type FileColumnCellProps } from "./FileColumnCell";
import type { FileColKey, FileLink, ProjectFile } from "./types";

/**
 * Everything a file row needs from the Files tab, built once per render.
 *
 * The same row used to be written out three times in ProjectFilesTab (flat,
 * folder, expanded sub-files), and the copies drifted: the flat one had lost
 * link, comments, move and delete from its menu. One row, one menu.
 */
export interface FileRowContext {
  visibleFileCols: FileColKey[];
  compactRows: boolean;
  selectedFiles: Set<string>;
  toggleFileSelection: (path: string) => void;
  smartTolkLoading: string | null;
  getFileIcon: (file: ProjectFile) => ReactNode;
  onPreview: (file: ProjectFile) => void;
  onDragStart: (e: React.DragEvent, path: string, name: string, isFolder: boolean) => void;
  onDragEnd: () => void;
  getFileLinksForPath: (path: string) => FileLink[];
  getCategory: (file: ProjectFile) => string;
  cell: Omit<FileColumnCellProps, "col" | "file" | "links" | "fileCat">;
  menu: {
    canEdit: boolean;
    onDownload: (file: ProjectFile) => void;
    onSmartTolk: (file: ProjectFile) => void;
    onUseAsBackground?: (url: string, name: string) => void;
    onLink: (file: ProjectFile) => void;
    onComments: (file: ProjectFile) => void;
    onMoveToFolder: (file: ProjectFile) => void;
    onMoveToProperty?: (file: ProjectFile) => void;
    onDelete: (file: ProjectFile) => void;
  };
}

interface FileTableRowProps {
  file: ProjectFile;
  ctx: FileRowContext;
  /** Flat list: the folder column sits right after the name. */
  showFolder?: boolean;
  /** Rows inside an open group are indented under its header. */
  nested?: boolean;
}

export function FileTableRow({ file, ctx, showFolder, nested }: FileTableRowProps) {
  const selected = ctx.selectedFiles.has(file.path);
  const bg = selected ? "bg-primary/5" : nested ? "bg-muted/20" : "bg-white dark:bg-card";
  const compact = ctx.compactRows ? "[&>td]:py-1 [&>td]:text-xs" : "";
  const amount = ctx.getFileLinksForPath(file.path).find((l) => l.invoice_amount != null)?.invoice_amount ?? null;

  return (
    <TableRow
      className={`group ${bg} ${compact} max-md:[&>td]:px-2`}
      draggable
      onDragStart={(e) => ctx.onDragStart(e, file.path, file.name, false)}
      onDragEnd={ctx.onDragEnd}
    >
      <TableCell className={`w-12 md:sticky md:left-0 z-10 ${bg}`}>
        <span className={`inline-flex items-center gap-1.5 ${nested ? "pl-4" : ""}`}>
          <Checkbox
            checked={selected}
            onCheckedChange={() => ctx.toggleFileSelection(file.path)}
            className="h-4 w-4"
          />
          {ctx.smartTolkLoading === file.path ? (
            <Loader2 className="h-4 w-4 animate-spin text-primary" />
          ) : (
            ctx.getFileIcon(file)
          )}
        </span>
      </TableCell>
      <TableCell className={`font-medium md:sticky md:left-12 z-10 ${bg}`}>
        <button
          type="button"
          className="block max-w-[calc(100vw-14.5rem)] truncate text-left transition-colors hover:text-primary hover:underline md:max-w-[280px]"
          onClick={() => ctx.onPreview(file)}
          title={file.name}
        >
          {displayFileName(file.name)}
        </button>
        {/* A phone gets one line per file, not a table to scroll sideways:
            the columns fold into this line under the name (skiva 6). */}
        <span className="mt-0.5 block max-w-[calc(100vw-14.5rem)] truncate text-xs font-normal text-muted-foreground md:hidden">
          {[
            showFolder ? file.folder && file.folder !== "/" ? file.folder : null : null,
            file.uploaded_at ? ctx.cell.formatDate(file.uploaded_at) : null,
            amount != null ? `${Number(amount).toLocaleString("sv-SE", { maximumFractionDigits: 0 })} kr` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </TableCell>
      {showFolder && (
        <TableCell className="max-md:hidden whitespace-nowrap text-xs text-muted-foreground">
          <span className="block max-w-[160px] truncate" title={file.folder || "/"}>
            {file.folder || "/"}
          </span>
        </TableCell>
      )}
      {ctx.visibleFileCols.map((col) => (
        <FileColumnCell
          key={col}
          col={col}
          file={file}
          links={ctx.getFileLinksForPath(file.path)}
          fileCat={ctx.getCategory(file)}
          {...ctx.cell}
        />
      ))}
      <TableCell className={`text-right md:sticky md:right-0 z-10 ${bg}`}>
        <FileActionMenu
          file={file}
          canEdit={ctx.menu.canEdit}
          onPreview={ctx.onPreview}
          onDownload={ctx.menu.onDownload}
          onSmartTolk={ctx.menu.onSmartTolk}
          onUseAsBackground={ctx.menu.onUseAsBackground}
          onLink={ctx.menu.onLink}
          onComments={ctx.menu.onComments}
          onMoveToFolder={ctx.menu.onMoveToFolder}
          onMoveToProperty={ctx.menu.onMoveToProperty}
          onDelete={ctx.menu.onDelete}
        />
      </TableCell>
    </TableRow>
  );
}
