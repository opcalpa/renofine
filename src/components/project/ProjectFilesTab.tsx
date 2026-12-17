import { useState, useEffect, useRef, useCallback, type ReactNode } from "react";
import type { ProjectFile, FileLink, FileSortKey } from "./files/types";
import { isImageFile, ALL_FILE_COLS, FILE_TYPE_LABELS, fileTypeForLabel, isLooseFolder } from "./files/types";
import { CATEGORY_FOLDERS } from "@/services/smartUploadService";
import { displayFileName } from "@/lib/fileDisplayName";
import { FileThumb } from "./files/FileThumb";
import { useFilesData } from "./files/hooks/useFilesData";
import { useFilesView } from "./files/hooks/useFilesView";
import { ImageLightbox, useLightbox } from "@/components/shared/ImageLightbox";
import { useTranslation } from "react-i18next";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Upload,
  FileIcon,
  Image as ImageIcon,
  FileText,
  Loader2,
  FolderOpen,
  MessageSquare,
  FolderPlus,
  ChevronRight,
  X,
  Sparkles,
  FileStack,
  Wand2,
  Camera,
  ChevronDown,
  MoreVertical,
  Settings2,
  AlignJustify,
  Check,
  Search,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
} from "lucide-react";
import { DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { CommentsSection } from "@/components/comments/CommentsSection";
import { useIsMobile } from "@/hooks/use-mobile";
import { useDrawingHandoff } from "@/components/floormap/editor/state/drawingHandoff";
import { AIDocumentImportModal } from "./AIDocumentImportModal";
import { LinkFileToTaskDialog } from "./LinkFileToTaskDialog";
import { SmartUploadDialog, type SmartUploadAction } from "./SmartUploadDialog";
import { QuoteReviewDialog } from "./QuoteReviewDialog";
import { LinkPurchaseDialog } from "./LinkPurchaseDialog";
import { isDocumentFile } from "@/services/aiDocumentService";
import { BatchSmartUploadDialog, readDroppedItems, type DroppedFile } from "./BatchSmartUploadDialog";
import { BatchSmartTolkDialog } from "./batch-tolk";
import { FilesGridView } from "./files/FilesGridView";
import { FilesGroupedList } from "./files/FilesGroupedList";
import { FileActionMenu } from "./files/FileActionMenu";
import { useFolderActions } from "./files/hooks/useFolderActions";
import { relocateFile } from "./files/storageMove";
import { cleanFolderName } from "./files/folderName";
import { SavedAsHint } from "./files/FolderDialogs";
import { FileTableRow, type FileRowContext } from "./files/FileTableRow";
import { groupFilesByFolder } from "./files/folderGroups";
import { MoveFileToPropertyDialog, type MovableProjectFile } from "@/components/property/MoveFileToPropertyDialog";
import { getManageablePropertyForProject } from "@/services/propertyService";
import { FilesTiles } from "./files/FilesTiles";
import { FilePreviewDialog } from "./files/FilePreviewDialog";
import { ColumnToggle } from "@/components/shared/ColumnToggle";
import { getFileUrl, getFileUrls } from '@/lib/fileUrl';
import { useDocumentIndex } from "./files/hooks/useDocumentIndex";
import { AskDocumentsPanel } from "./files/AskDocumentsPanel";

interface ProjectFilesTabProps {
  projectId: string;
  projectName: string;
  filesAccess?: "none" | "view" | "upload" | "edit";
  onNavigateToFloorPlan?: () => void;
  onUseAsBackground?: (imageUrl: string, fileName: string) => void;
  /** "Att stämma av": the waiting import, rendered by the page that owns imports. */
  importTile?: ReactNode;
  /** The import history; offered in the ⋯ menu once the project has had one. */
  onShowImports?: () => void;
  /** The example project has no files (storage cannot be seeded); its empty state says what lands here. */
  isDemo?: boolean;
  /** Opens the rooms, where the example's photos are. */
  onShowRoomPhotos?: () => void;
}

const ProjectFilesTab = ({ projectId, projectName, filesAccess = "view", onNavigateToFloorPlan, onUseAsBackground, importTile, onShowImports, isDemo = false, onShowRoomPhotos }: ProjectFilesTabProps) => {
  // L1: "upload" was dead — only edit gated anything. Upload enables the
  // upload affordances; full management (rename/move/delete/new folder)
  // still requires "edit".
  const canUpload = filesAccess === "upload" || filesAccess === "edit";
  const canManage = filesAccess === "edit";
  const imageLightbox = useLightbox();
  const [currentFolder, setCurrentFolder] = useState<string>('');
  /**
   * P4: where a misfiled home document can go. Null until we know the project
   * sits on an address AND that this person may write to it — the menu item
   * only appears when the move actually has a destination.
   */
  const [propertyTarget, setPropertyTarget] = useState<{ id: string; name: string } | null>(null);
  const [fileToMove, setFileToMove] = useState<MovableProjectFile | null>(null);

  useEffect(() => {
    let cancelled = false;
    getManageablePropertyForProject(projectId).then((target) => {
      if (!cancelled) setPropertyTarget(target);
    });
    return () => { cancelled = true; };
  }, [projectId]);

  const handleMoveToProperty = useCallback((file: { name: string; path: string }) => {
    setFileToMove({ name: file.name, path: file.path });
  }, []);

  // ---- Data hook (files, folders, links, entities) ----
  const {
    files, folders, allProjectFiles, fileLinks, fileLinksMap, getFileLinksForPath,
    availTasks, availMaterials, availRooms, currentProfileId,
    loading, loadingFlat,
    fetchFolders, fetchFileLinks, setFileLinks, refreshAll,
  } = useFilesData(projectId, currentFolder);

  // "Fråga dina projektdokument": keeps the search index in step with storage.
  const documentIndex = useDocumentIndex(projectId, allProjectFiles, { enabled: !isDemo && canUpload, loading: loadingFlat });

  // ---- View hook (sort, filter, columns, categories) ----
  const {
    viewMode, changeViewMode,
    fileSortKey, fileSortDir, toggleFileSort,
    fileSearch, setFileSearch,
    categoryFilter, missingAmountFilter, handleCategoryFilter, handleMissingAmountFilter, clearCategoryFilter,
    visibleFileCols, fileColLabels,
    compactRows, toggleCompact,
    selectedFiles, toggleFileSelection, toggleSelectAll,
    categoryOverrides, setCategoryOverride, clearCategoryOverride, customCategories,
    guessCategory, getCategoryForPath,
    filteredFolders, filteredFiles, sortedFiles,
    setSelectedFiles, setHiddenFileCols,
  } = useFilesView(files, folders, allProjectFiles, fileLinksMap, getFileLinksForPath);
  const folderActions = useFolderActions({
    projectId,
    allProjectFiles,
    extraFolders: filteredFolders.map((f) => f.path),
    currentFolder,
    setCurrentFolder,
    refreshAll,
  });
  const [uploading, setUploading] = useState(false);
  const [fileToDelete, setFileToDelete] = useState<ProjectFile | null>(null);
  const [selectedFileForComments, setSelectedFileForComments] = useState<ProjectFile | null>(null);
  const [showNewFolderDialog, setShowNewFolderDialog] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [previewFile, setPreviewFile] = useState<ProjectFile | null>(null);
  /** The page a source in an answer points at; the PDF opens there. */
  const [previewPage, setPreviewPage] = useState<number | undefined>(undefined);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [imageZoom, setImageZoom] = useState(100);
  const [imageRotation, setImageRotation] = useState(0);
  const [documentImportFile, setDocumentImportFile] = useState<ProjectFile | null>(null);
  const [showDocumentUploadSuggestion, setShowDocumentUploadSuggestion] = useState<ProjectFile | null>(null);
  const [showImageUploadSuggestion, setShowImageUploadSuggestion] = useState<ProjectFile | null>(null);
  const isPhone = useIsMobile();
  /**
   * A drawing to read goes to the planner, which reads it where it is drawn. A phone only
   * looks at drawings (Carl 2026-10-20), so there the file stays in Filer and the line says where.
   */
  const readDrawingInPlanner = (file: ProjectFile) => {
    if (isPhone) {
      toast({ description: t('files.drawingOnComputer', 'Ritningen ligger kvar här i Filer. Öppna planeraren på en dator för att lägga in den.') });
      return;
    }
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    useDrawingHandoff.getState().hand([{ kind: 'stored', path: file.path, name: file.name, isPdf, via: 'files_tab' }]);
    onNavigateToFloorPlan?.();
  };
  const [linkFile, setLinkFile] = useState<ProjectFile | null>(null);
  const [showSmartUpload, setShowSmartUpload] = useState(false);
  const [quoteReviewFile, setQuoteReviewFile] = useState<File | null>(null);
  const [purchaseFile, setPurchaseFile] = useState<{ file: File; type: "invoice" | "receipt" } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [batchFiles, setBatchFiles] = useState<DroppedFile[]>([]);
  const [showBatchUpload, setShowBatchUpload] = useState(false);
  const dragCountRef = useRef(0);

  // Internal drag-and-drop state (handlers defined after toast/t)
  const [dragItem, setDragItem] = useState<{ path: string; name: string; isFolder: boolean } | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);

  const { toast } = useToast();
  const { t } = useTranslation();

  // Internal drag-and-drop — move files between directories
  const moveFile = useCallback(async (fromPath: string, toFolderPath: string, fileName: string) => {
    const basePath = `projects/${projectId}`;
    const newPath = toFolderPath
      ? `${basePath}/${toFolderPath}/${fileName}`
      : `${basePath}/${fileName}`;

    if (fromPath === newPath) return;

    const error = await relocateFile(projectId, fromPath, newPath);
    if (error) {
      console.error('Move failed:', error);
      toast({
        title: t('files.moveError', 'Kunde inte flytta filen'),
        description: error,
        variant: 'destructive',
      });
      return;
    }

    toast({
      title: t('files.fileMoved', 'Fil flyttad'),
      description: displayFileName(fileName),
    });
    await refreshAll();
  }, [projectId, t, toast, refreshAll]);

  const handleInternalDragStart = useCallback((e: React.DragEvent, path: string, name: string, isFolder: boolean) => {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/x-internal-path', path);
    e.dataTransfer.setData('text/x-internal-name', name);
    e.dataTransfer.setData('text/x-is-folder', isFolder ? '1' : '0');
    setDragItem({ path, name, isFolder });
  }, []);

  const handleInternalDragEnd = useCallback(() => {
    setDragItem(null);
    setDropTarget(null);
  }, []);

  const handleFolderDragOver = useCallback((e: React.DragEvent, folderPath: string) => {
    if (e.dataTransfer.types.includes('text/x-internal-path')) {
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = 'move';
      setDropTarget(folderPath);
    }
  }, []);

  const handleFolderDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDropTarget(null);
  }, []);

  const handleFolderDrop = useCallback(async (e: React.DragEvent, targetFolderPath: string) => {
    e.preventDefault();
    e.stopPropagation();
    setDropTarget(null);
    setDragItem(null);

    const fromPath = e.dataTransfer.getData('text/x-internal-path');
    const fileName = e.dataTransfer.getData('text/x-internal-name');
    const isFolder = e.dataTransfer.getData('text/x-is-folder') === '1';

    if (!fromPath || !fileName) return;

    if (isFolder) {
      toast({
        title: t('files.moveFolderNotSupported', 'Mappflyttning stöds inte ännu'),
        variant: 'destructive',
      });
      return;
    }

    await moveFile(fromPath, targetFolderPath, fileName);
  }, [moveFile, t]);

  // (State for data, view, sort, filter, columns, categories, file links,
  //  available entities, and currentProfileId is now provided by
  //  useFilesData and useFilesView hooks above.)

  const linkWriteFailed = (error: { message: string }, quiet = false) => {
    console.error('task_file_links write failed:', error.message);
    if (quiet) return;
    toast({ title: t('files.linkSaveFailed', 'Kunde inte spara kopplingen'), variant: 'destructive' });
  };

  // Link/unlink a file to an entity
  const linkFileToEntity = async (file: ProjectFile, entityType: 'task' | 'material' | 'room', entityId: string) => {
    if (!currentProfileId) return;
    const field = entityType === 'task' ? 'task_id' : entityType === 'material' ? 'material_id' : 'room_id';
    const { error } = await supabase.from('task_file_links').insert({
      project_id: projectId,
      [field]: entityId,
      file_path: file.path,
      file_name: file.name,
      file_type: 'other',
      file_size: file.size,
      mime_type: file.type,
      linked_by_user_id: currentProfileId,
    });
    if (error) {
      linkWriteFailed(error);
      return;
    }
    // The full re-fetch, not a narrow select: a partial refresh here used to
    // replace every link with one missing amounts, dates and vendor.
    await fetchFileLinks();
  };

  const unlinkFileEntity = async (file: ProjectFile, entityType: 'task' | 'material' | 'room', entityId: string) => {
    const field = entityType === 'task' ? 'task_id' : entityType === 'material' ? 'material_id' : 'room_id';
    const { error } = await supabase.from('task_file_links').delete()
      .eq('project_id', projectId)
      .eq('file_path', file.path)
      .eq(field, entityId);
    if (error) {
      linkWriteFailed(error);
      return;
    }
    setFileLinks(prev => prev.filter(l => !(l.file_path === file.path && l[field] === entityId)));
  };

  // Update invoice/ROT fields on a file link
  const updateFileLink = async (linkId: string, updates: Record<string, unknown>) => {
    const { error } = await supabase.from('task_file_links').update(updates).eq('id', linkId);
    if (error) {
      linkWriteFailed(error);
      return;
    }
    setFileLinks(prev => prev.map(l => l.id === linkId ? { ...l, ...updates } as FileLink : l));
  };

  // Ensure a file has at least one task_file_link record (for storing invoice metadata)
  const ensureFileLink = async (file: ProjectFile, fileType = 'other', quiet = false): Promise<string | null> => {
    // Asked of the database, not of state: two writes in one handler (Smart
    // tolk sets the type, then the amount) would otherwise both see "no row"
    // and insert two.
    const { data: found } = await supabase.from('task_file_links')
      .select('id').eq('project_id', projectId).eq('file_path', file.path).limit(1);
    if (found?.[0]?.id) return found[0].id;
    const { data, error } = await supabase.from('task_file_links').insert({
      project_id: projectId,
      file_path: file.path,
      file_name: file.name || file.path.split('/').pop() || 'unknown',
      file_size: file.size,
      mime_type: file.type,
      file_type: fileType,
      linked_by_user_id: currentProfileId,
    }).select('id').single();
    if (error || !data?.id) {
      if (error) linkWriteFailed(error, quiet);
      return null;
    }
    setFileLinks(prev => [...prev, { id: data.id, file_path: file.path, task_id: null, material_id: null, room_id: null, file_type: fileType }]);
    return data.id;
  };

  /**
   * What the file IS, saved where every browser and every person sees it.
   *
   * The category used to live in this browser's localStorage only — set on a
   * laptop, gone on the phone, invisible to the rest of the team, and never
   * read by the stats or by Smart tolk. Now it is `task_file_links.file_type`
   * on every link row the file has. A loose file (root, Uppladdade filer) also
   * moves to its type's folder; a file someone already filed stays put.
   */
  const setFileCategory = async (
    file: ProjectFile,
    label: string,
    opts: { move?: boolean; quiet?: boolean } = {},
  ): Promise<boolean> => {
    const fileType = fileTypeForLabel(label);
    const { data: updated, error } = await supabase.from('task_file_links')
      .update({ file_type: fileType })
      .eq('project_id', projectId).eq('file_path', file.path)
      .select('id');
    if (error) {
      linkWriteFailed(error, opts.quiet);
      return false;
    }
    if (!updated?.length && !(await ensureFileLink(file, fileType, opts.quiet))) return false;
    setFileLinks(prev => prev.map(l => l.file_path === file.path ? { ...l, file_type: fileType } : l));
    clearCategoryOverride(file.path);

    const target = (CATEGORY_FOLDERS as Record<string, string>)[fileType]?.replace(/^\//, '');
    if (opts.move !== false && target && isLooseFolder(file.folder ?? folderOf(file.path))) {
      await moveFile(file.path, target, file.name);
    }
    return true;
  };

  const folderOf = (path: string) => path.replace(`projects/${projectId}/`, '').split('/').slice(0, -1).join('/');

  // One-time: categories set before they were saved anywhere but this browser.
  const migratedOverridesRef = useRef(false);
  useEffect(() => {
    if (migratedOverridesRef.current || loadingFlat || allProjectFiles.length === 0) return;
    const prefix = `projects/${projectId}/`;
    const pending = Object.entries(categoryOverrides).filter(([path, label]) => path.startsWith(prefix) && label);
    migratedOverridesRef.current = true;
    if (pending.length === 0) return;
    void (async () => {
      for (const [path, label] of pending) {
        const file = allProjectFiles.find((f) => f.path === path);
        // Gone since — the key is dead weight.
        if (!file) {
          clearCategoryOverride(path);
          continue;
        }
        // Quiet, and stop at the first refusal: the keys stay for the next
        // visit instead of a toast per file on page load.
        if (!(await setFileCategory(file, label, { move: false, quiet: true }))) break;
      }
    })();
    // Runs once per tab mount, after the whole list is in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadingFlat, allProjectFiles.length, projectId]);

  // Smart tolk — adaptive AI analysis per file
  const [smartTolkLoading, setSmartTolkLoading] = useState<string | null>(null);
  const runSmartTolk = async (file: ProjectFile) => {
    setSmartTolkLoading(file.path);
    toast({ title: `${t('files.smartTolk', 'Smart tolk')}...`, description: file.name });
    try {
    // Fast path: let edge function fetch file directly from storage (no client download)
    const { data: result } = await supabase.functions.invoke('classify-document', {
      body: { filePath: file.path, fileName: file.name },
    });
    if (!result) throw new Error('No classification result returned');

    // The type, when the reader is sure enough, goes to the database like a
    // person's choice would — and a loose file moves to its folder. The
    // metadata below lands on the same link row.
    const typeLabel = result.type && result.confidence > 0.6 ? FILE_TYPE_LABELS[result.type] : undefined;
    if (typeLabel) await setFileCategory(file, typeLabel);

    // Auto-fill extracted metadata (invoice date/amount, vendor, summary)
    if (result.invoice_date || result.invoice_amount || result.vendor_name || result.summary) {
      const linkId = await ensureFileLink(file);
      if (linkId) {
        const updates: Record<string, unknown> = {};
        if (result.invoice_date) updates.invoice_date = result.invoice_date;
        if (result.invoice_amount) updates.invoice_amount = result.invoice_amount;
        if (result.vendor_name) updates.vendor_name = result.vendor_name;
        if (result.summary) updates.ai_summary = result.summary;
        await updateFileLink(linkId, updates);
      }
    }

    // For floor plans: offer canvas import
    if (result.type === 'floor_plan' && result.suggested_action === 'import_to_canvas') {
      readDrawingInPlanner(file);
    } else {
      // For all other file types: open linking modal (task/purchase/room)
      setDocumentImportFile(file);
    }

    toast({ title: t('files.smartTolkDone', 'Fil tolkad'), description: `${file.name}: ${result.type || 'okänd typ'}` });
    } catch (err) {
      console.error('Smart tolk failed:', err);
      toast({ title: t('files.smartTolkError', 'Smart tolk misslyckades'), description: file.name, variant: 'destructive' });
    } finally {
      setSmartTolkLoading(null);
    }
  };

  // Batch Smart Tolk — opens dialog with parallel classification + linking
  const [batchTolkFiles, setBatchTolkFiles] = useState<ProjectFile[]>([]);
  const handleBatchSmartTolk = () => {
    const filesToProcess = filteredFiles.filter(f => selectedFiles.has(f.path));
    if (filesToProcess.length === 0) return;
    setBatchTolkFiles(filesToProcess);
  };

  // Shared constants for column cell rendering
  const DEFAULT_CATS = Object.values(FILE_TYPE_LABELS);
  const allCats = [...DEFAULT_CATS, ...customCategories.filter(c => !DEFAULT_CATS.includes(c))];

  const createFolder = async () => {
    const folderName = cleanFolderName(newFolderName);
    if (!folderName) return;

    try {
      const folderPath = `projects/${projectId}${currentFolder}/${folderName}/.emptyFolderPlaceholder`;
      
      const { error } = await supabase.storage
        .from('project-files')
        .upload(folderPath, new Blob(['']));

      if (error) throw error;

      toast({
        title: t('files.folderCreated'),
        description: folderName,
      });

      setNewFolderName('');
      setShowNewFolderDialog(false);
      await fetchFolders();
    } catch (error: unknown) {
      console.error('Error creating folder:', error);
      toast({
        title: t('files.error'),
        description: t('files.errorCreatingFolder'),
        variant: "destructive",
      });
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = e.target.files;
    if (!selectedFiles || selectedFiles.length === 0) return;

    setUploading(true);
    let lastUploadedDocumentFile: ProjectFile | null = null;
    let lastUploadedImageFile: ProjectFile | null = null;

    try {
      for (let i = 0; i < selectedFiles.length; i++) {
        const file = selectedFiles[i];
        const timestamp = Date.now();
        const filePath = `projects/${projectId}${currentFolder}/${timestamp}-${file.name}`;

        const { error: uploadError } = await supabase.storage
          .from('project-files')
          .upload(filePath, file);

        if (uploadError) throw uploadError;

        const uploadedFileInfo: ProjectFile = {
          id: `${timestamp}-${file.name}`,
          name: file.name,
          path: filePath,
          size: file.size,
          type: file.type,
          uploaded_at: new Date().toISOString(),
          uploaded_by: '',
        };

        // Track document files for AI suggestion
        if (isDocumentFile(file.name, file.type)) {
          lastUploadedDocumentFile = uploadedFileInfo;
        }
        // Track image files for floor plan suggestion
        else if (file.type.startsWith('image/')) {
          lastUploadedImageFile = uploadedFileInfo;
        }
      }

      toast({
        title: t('files.filesUploaded'),
        description: t('files.filesUploadedDescription', { count: selectedFiles.length }),
      });

      await refreshAll();

      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }

      // Show AI suggestion - prioritize document over image if both uploaded
      if (lastUploadedDocumentFile) {
        setShowDocumentUploadSuggestion(lastUploadedDocumentFile);
      } else if (lastUploadedImageFile) {
        setShowImageUploadSuggestion(lastUploadedImageFile);
      }
    } catch (error: unknown) {
      console.error('Error uploading files:', error);
      toast({
        title: t('files.uploadError'),
        description: error instanceof Error ? error.message : t('files.errorUploadingFiles'),
        variant: "destructive",
      });
    } finally {
      setUploading(false);
    }
  };

  const handlePreview = async (file: ProjectFile) => {
    try {
      // Images → unified lightbox with zoom/rotate/comments
      if (isImageFile(file.name)) {
        const imageFiles = allPreviewableFiles.filter((f) => isImageFile(f.name));
        const idx = imageFiles.findIndex((f) => f.path === file.path);
        const signed = await getFileUrls(imageFiles.map((f) => f.path));
        const images = imageFiles
          .map((f) => {
            const url = signed.get(f.path);
            return url ? { id: f.path, url, filename: f.name, downloadUrl: url } : null;
          })
          .filter((x): x is NonNullable<typeof x> => x !== null);
        imageLightbox.open(images, Math.max(0, idx));
        return;
      }

      const publicUrl = await getFileUrl(file.path);
      if (!publicUrl) {
        toast({ title: t('files.previewError', 'Kunde inte öppna filen'), variant: 'destructive' });
        return;
      }

      // PDFs and other files → existing dialog with zoom/rotate
      setPreviewUrl(publicUrl);
      setPreviewFile(file);
      setImageZoom(100);
      setImageRotation(0);
    } catch (error: unknown) {
      console.error('Error previewing file:', error);
      toast({
        title: t('files.error'),
        description: t('files.errorPreviewingFile'),
        variant: "destructive",
      });
    }
  };

  const handleDownload = async (file: ProjectFile) => {
    try {
      const { data, error } = await supabase.storage
        .from('project-files')
        .download(file.path);

      if (error) throw error;

      // Create download link
      const url = window.URL.createObjectURL(data);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      toast({
        title: t('files.downloadStarted'),
        description: file.name,
      });
    } catch (error: unknown) {
      console.error('Error downloading file:', error);
      toast({
        title: t('files.downloadError'),
        description: t('files.errorDownloadingFile'),
        variant: "destructive",
      });
    }
  };

  const openCitation = (filePath: string, page: number) => {
    const file = allProjectFiles.find((f) => f.path === filePath);
    if (!file) return;
    setPreviewPage(page);
    void handlePreview(file);
  };

  const closePreview = () => {
    setPreviewFile(null);
    setPreviewPage(undefined);
    setPreviewUrl('');
    setImageZoom(100);
    setImageRotation(0);
  };

  const handleDelete = async () => {
    if (!fileToDelete) return;

    try {
      const { error } = await supabase.storage
        .from('project-files')
        .remove([fileToDelete.path]);

      if (error) throw error;

      // File is gone — clear any references so PO/task records don't point at
      // a dangling path. Bookkeeping only; ignore errors here so we still
      // report success for the storage removal.
      await supabase
        .from('purchase_orders')
        .update({ receipt_file_path: null })
        .eq('receipt_file_path', fileToDelete.path)
        .eq('project_id', projectId);
      await supabase
        .from('task_file_links')
        .delete()
        .eq('file_path', fileToDelete.path)
        .eq('project_id', projectId);
      // Clear photos referencing this file. photos.url contains the storage
      // path as a suffix (after the bucket name), so .like('%/path') matches.
      await supabase
        .from('photos')
        .delete()
        .like('url', `%/${fileToDelete.path}`);

      toast({
        title: t('files.fileDeleted'),
        description: fileToDelete.name,
      });

      await refreshAll();
      setFileToDelete(null);
    } catch (error: unknown) {
      console.error('Error deleting file:', error);
      toast({
        title: t('files.deleteError'),
        description: t('files.errorDeletingFile'),
        variant: "destructive",
      });
    }
  };

  const getFileIcon = (file: ProjectFile) => {
    // Show clickable thumbnail for images
    if (file.type.startsWith('image/')) {
      return (
        <FileThumb
          src={file.thumbnail_url}
          alt={displayFileName(file.name)}
          className="h-8 w-8 object-cover rounded shrink-0 cursor-pointer hover:ring-2 hover:ring-primary transition-all"
          onClick={(e) => {
            e.stopPropagation();
            handlePreview(file);
          }}
          title={t('files.clickToPreview')}
          fallback={<ImageIcon className="h-5 w-5 text-blue-500" />}
        />
      );
    } else if (file.type.includes('pdf')) {
      return <FileText className="h-5 w-5 text-red-500" />;
    } else {
      return <FileIcon className="h-5 w-5 text-gray-500" />;
    }
  };

  const sortIcon = (key: FileSortKey) =>
    fileSortKey === key
      ? (fileSortDir === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)
      : <ArrowUpDown className="h-3 w-3 opacity-30" />;

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('sv-SE', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const getCategory = (file: ProjectFile) => categoryOverrides[file.path] || guessCategory(file);
  const setCategoryForPath = async (path: string, label: string) => {
    const file = allProjectFiles.find((f) => f.path === path);
    if (!file) return;
    if (await setFileCategory(file, label, { quiet: true })) return;
    // The database said no (until the 2026-10-07 migration is applied, every
    // file without a task, room or purchase is refused). Keep the choice in
    // this browser, as before, and say exactly that.
    setCategoryOverride(path, label);
    toast({
      title: t('files.categoryLocalOnly', 'Kategorin sparades bara i den här webbläsaren'),
      description: t('files.categoryLocalOnlyHint', 'Den flyttas till projektet automatiskt nästa gång det går.'),
    });
  };

  const rowCtx: FileRowContext = {
    visibleFileCols,
    compactRows,
    selectedFiles,
    toggleFileSelection,
    smartTolkLoading,
    getFileIcon,
    onPreview: handlePreview,
    onDragStart: handleInternalDragStart,
    onDragEnd: handleInternalDragEnd,
    getFileLinksForPath,
    getCategory,
    cell: {
      allCats,
      availTasks,
      availMaterials,
      availRooms,
      fileColLabels,
      setCategoryForFile: (path, label) => { void setCategoryForPath(path, label); },
      linkFileToEntity,
      unlinkFileEntity,
      ensureFileLink,
      updateFileLink,
      formatFileSize,
      formatDate,
    },
    menu: {
      canEdit: canManage,
      onDownload: handleDownload,
      onSmartTolk: runSmartTolk,
      onUseAsBackground,
      onLink: setLinkFile,
      onComments: setSelectedFileForComments,
      onMoveToFolder: folderActions.moveFileTo,
      onMoveToProperty: propertyTarget ? handleMoveToProperty : undefined,
      onDelete: setFileToDelete,
    },
  };

  // Inside a folder, the groups are that folder and what lies under it.
  const folderPrefix = currentFolder.replace(/^\/+/, '');
  const fileGroups = groupFilesByFolder(
    folderPrefix
      ? sortedFiles.filter((f) => f.folder === folderPrefix || f.folder?.startsWith(`${folderPrefix}/`))
      : sortedFiles,
    fileSearch.trim() || categoryFilter ? [] : filteredFolders.map((f) => f.path),
  ).filter((g) => !(fileSearch.trim() || categoryFilter) || g.files.length > 0);

  const sumAmounts = (groupFiles: ProjectFile[]): number | null => {
    let sum = 0;
    let any = false;
    for (const f of groupFiles) {
      const amount = getFileLinksForPath(f.path).find((l) => l.invoice_amount != null)?.invoice_amount;
      if (amount != null) {
        sum += Number(amount);
        any = true;
      }
    }
    return any ? sum : null;
  };

  const getBreadcrumbs = () => {
    if (!currentFolder) return [];
    return currentFolder.split('/').filter(Boolean);
  };

  const navigateToFolder = (index: number) => {
    const breadcrumbs = getBreadcrumbs();
    const newPath = '/' + breadcrumbs.slice(0, index + 1).join('/');
    setCurrentFolder(newPath);
  };

  // Drag-and-drop handlers for external file upload (not internal moves)
  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCountRef.current++;
    // Only show upload overlay for external files, not internal moves
    if (e.dataTransfer.types.includes('Files') && !e.dataTransfer.types.includes('text/x-internal-path')) {
      setIsDragOver(true);
    }
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCountRef.current--;
    if (dragCountRef.current <= 0) { setIsDragOver(false); dragCountRef.current = 0; }
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  // Arrow keys and the lightbox walk the list in the order it is shown.
  const allPreviewableFiles = viewMode === 'flat' ? sortedFiles : fileGroups.flatMap((g) => g.files);

  const previewFileIndex = previewFile ? allPreviewableFiles.findIndex(f => f.path === previewFile.path) : -1;
  const hasPrevFile = previewFileIndex > 0;
  const hasNextFile = previewFileIndex >= 0 && previewFileIndex < allPreviewableFiles.length - 1;

  const goToPrevFile = useCallback(() => {
    if (hasPrevFile) handlePreview(allPreviewableFiles[previewFileIndex - 1]);
  }, [hasPrevFile, previewFileIndex, allPreviewableFiles]);

  const goToNextFile = useCallback(() => {
    if (hasNextFile) handlePreview(allPreviewableFiles[previewFileIndex + 1]);
  }, [hasNextFile, previewFileIndex, allPreviewableFiles]);

  // Keyboard navigation in preview (left/right arrows)
  useEffect(() => {
    if (!previewFile) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); goToPrevFile(); }
      if (e.key === 'ArrowRight') { e.preventDefault(); goToNextFile(); }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [previewFile, goToPrevFile, goToNextFile]);

  const handleDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    dragCountRef.current = 0;

    // Ignore internal drag-and-drop (handled by folder drop targets)
    if (e.dataTransfer.types.includes('text/x-internal-path')) return;

    if (!canUpload) return;
    const droppedFiles = await readDroppedItems(e.dataTransfer);
    if (droppedFiles.length === 0) return;

    setBatchFiles(droppedFiles);
    setShowBatchUpload(true);
  }, [canUpload]);

  return (
    <div
      className="h-full bg-background p-6 relative"
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      {/* Drop overlay */}
      {isDragOver && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-primary/5 border-2 border-dashed border-primary rounded-lg pointer-events-none">
          <div className="text-center">
            <Upload className="h-12 w-12 mx-auto text-primary mb-3" />
            <p className="text-lg font-semibold text-primary">
              {t('files.dropToUpload', 'Släpp filer här')}
            </p>
            <p className="text-sm text-muted-foreground mt-1">
              {t('files.dropHint', 'Filer och mappar analyseras automatiskt')}
            </p>
          </div>
        </div>
      )}

      <div className="max-w-7xl mx-auto space-y-6">
        {/* Hidden file inputs */}
        {canUpload && (
          <>
            <Input
              ref={fileInputRef}
              type="file"
              multiple
              onChange={handleFileSelect}
              className="hidden"
              id="file-upload"
              accept="image/*,.pdf,.doc,.docx,.txt"
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFileSelect}
              className="hidden"
            />
          </>
        )}

        {/* Header — matches Overview's ProjectHeader pattern */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <FolderOpen className="h-5 w-5 text-primary shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-xl font-normal tracking-tight">{t('files.title')}</h2>
              <p className="text-sm text-muted-foreground truncate">{projectName}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Upload button */}
            {canUpload && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="sm" className="h-7 px-2" disabled={uploading}>
                    {uploading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    <span className="hidden sm:inline ml-1.5">
                      {uploading ? t('files.uploading') : t('files.upload', 'Ladda upp')}
                    </span>
                    <ChevronDown className="h-3 w-3 ml-0.5 opacity-60" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => fileInputRef.current?.click()}>
                    <Upload className="h-4 w-4 mr-2" />
                    {t('files.regularUpload', 'Vanlig uppladdning')}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setShowSmartUpload(true)}>
                    <Sparkles className="h-4 w-4 mr-2" />
                    {t('smartUpload.title', 'Smart uppladdning')}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => cameraInputRef.current?.click()}>
                    <Camera className="h-4 w-4 mr-2" />
                    {t('files.takePhoto', 'Ta foto')}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}

            {/* More actions */}
            {canManage && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="sm" className="h-7 w-7 p-0">
                    <MoreVertical className="h-3.5 w-3.5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={toggleCompact}>
                    <AlignJustify className="h-4 w-4 mr-2" />
                    {t('tasksTable.compactRows', 'Kompakt vy')}
                    {compactRows && <Check className="h-3.5 w-3.5 ml-auto" />}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setShowNewFolderDialog(true)}>
                    <FolderPlus className="h-4 w-4 mr-2" />
                    {t('files.newFolder')}
                  </DropdownMenuItem>
                  {onShowImports && (
                    <DropdownMenuItem onClick={onShowImports}>
                      <FileStack className="h-4 w-4 mr-2" />
                      {t('importRuns.history', 'Tidigare importer')}
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuSeparator />
                  <div className="px-2 py-1.5">
                    <p className="text-xs font-medium mb-1">{t('files.supportedFormats')}</p>
                    <p className="text-[11px] text-muted-foreground">{t('files.acceptedFormats', 'Bilder, PDF, Word, text')}</p>
                    <p className="text-[11px] text-muted-foreground">{t('files.maxSize')}: {t('files.maxSizeValue')}</p>
                  </div>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </div>

        {!isDemo && (
          <AskDocumentsPanel projectId={projectId} index={documentIndex} onOpenCitation={openCitation} />
        )}

        {/* Indicator tiles: what waits first, the money papers as one tile. */}
        <FilesTiles
          fileLinks={fileLinks}
          allFilePaths={allProjectFiles.map(f => f.path)}
          getCategory={getCategoryForPath}
          activeFilter={categoryFilter}
          missingFilter={missingAmountFilter}
          onFilterChange={handleCategoryFilter}
          onFilterMissing={handleMissingAmountFilter}
          importTile={importTile}
        />

        {/* File list card — search + table */}
        <Card>
          <CardContent className="pt-4">
            {/* Search + filter chips */}
            {(files.length > 0 || folders.length > 0 || allProjectFiles.length > 0) && (
              <div className="flex items-center gap-2">
                <div className="relative min-w-0 flex-1">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    value={fileSearch}
                    onChange={(e) => setFileSearch(e.target.value)}
                    placeholder={t('files.search', 'Sök filer...')}
                    className="h-8 pl-8 text-sm"
                  />
                </div>
                {/* Folders vs everything: one list, two cuts of it. Pictures show
                    as thumbnails inside their folder, not as a third mode. */}
                <div className="flex shrink-0 rounded-md border" role="group">
                  <Button
                    variant={viewMode === 'folder' ? 'secondary' : 'ghost'}
                    size="sm"
                    className="h-8 rounded-r-none border-0 px-3 text-xs"
                    onClick={() => changeViewMode('folder')}
                    aria-pressed={viewMode === 'folder'}
                  >
                    {t('files.viewFolder', 'Mappar')}
                  </Button>
                  <Button
                    variant={viewMode === 'flat' ? 'secondary' : 'ghost'}
                    size="sm"
                    className="h-8 rounded-l-none border-0 px-3 text-xs"
                    onClick={() => changeViewMode('flat')}
                    aria-pressed={viewMode === 'flat'}
                  >
                    {t('files.viewFlat', 'Alla filer')}
                  </Button>
                </div>
              </div>
            )}

            {/* Active filter chips */}
            {categoryFilter && (
              <div className="flex items-center gap-2 mt-3">
                <Badge
                  variant="secondary"
                  className="cursor-pointer gap-1 pl-2"
                  onClick={clearCategoryFilter}
                >
                  <X className="h-3 w-3" />
                  {categoryFilter === '__unclassified__'
                    ? t('fileStats.unclassified', 'Oklassificerade')
                    : categoryFilter}
                  {missingAmountFilter && ` (${t('fileStats.missingAmount', 'saknar belopp')})`}
                </Badge>
                {/* The "Att tolka" tile's next step: read them all at once. */}
                {categoryFilter === '__unclassified__' && filteredFiles.length > 0 && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 gap-1.5 text-xs"
                    onClick={() => setBatchTolkFiles(filteredFiles)}
                  >
                    <Sparkles className="h-3 w-3" />
                    {t('files.interpretAll', 'Tolka {{count}} med Smart tolk', { count: filteredFiles.length })}
                  </Button>
                )}
              </div>
            )}

            {/* Breadcrumbs */}
            {currentFolder && (
              <div className="flex items-center gap-1 text-sm text-muted-foreground mt-3">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setCurrentFolder('')}
                  className={`h-7 px-2 transition-colors ${dropTarget === '__root__' ? 'bg-primary/10 ring-2 ring-primary/40' : ''}`}
                  onDragOver={(e) => handleFolderDragOver(e, '__root__')}
                  onDragLeave={handleFolderDragLeave}
                  onDrop={(e) => handleFolderDrop(e, '')}
                >
                  <FolderOpen className="h-3.5 w-3.5 mr-1" />
                  {t('files.home')}
                </Button>
                {getBreadcrumbs().map((folder, index) => {
                  const bcPath = getBreadcrumbs().slice(0, index + 1).join('/');
                  return (
                    <div key={index} className="flex items-center gap-1">
                      <ChevronRight className="h-3.5 w-3.5" />
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => navigateToFolder(index)}
                        className={`h-7 px-2 transition-colors ${dropTarget === bcPath ? 'bg-primary/10 ring-2 ring-primary/40' : ''}`}
                        onDragOver={(e) => handleFolderDragOver(e, bcPath)}
                        onDragLeave={handleFolderDragLeave}
                        onDrop={(e) => handleFolderDrop(e, bcPath)}
                      >
                        {folder}
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* File table / content — mt-4 for spacing after search */}
            <div className="mt-4">
              {/* Batch action bar — every view, above the table, outside the overflow container */}
              {selectedFiles.size > 0 && (
                <div className="sticky top-0 z-30 flex items-center gap-2 px-3 py-1.5 mb-1 bg-background border shadow-sm rounded-lg w-fit">
                  <span className="text-xs font-medium tabular-nums">
                    {selectedFiles.size} {t('files.selected', 'valda')}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 gap-1.5 text-xs"
                    onClick={handleBatchSmartTolk}
                  >
                    <Sparkles className="h-3 w-3" />
                    {t('files.smartTolk', 'Smart tolk')} ({selectedFiles.size})
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 text-xs text-muted-foreground"
                    onClick={() => setSelectedFiles(new Set())}
                  >
                    {t('common.cancel', 'Avbryt')}
                  </Button>
                </div>
              )}

            {loading || (loadingFlat && allProjectFiles.length === 0) ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              </div>
            ) : fileGroups.length === 0 && filteredFiles.length === 0 ? (
              <div className="text-center py-12">
                <FolderOpen className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                {isDemo ? (
                  <div className="mb-4 space-y-3" data-testid="files-demo-empty">
                    <p className="text-muted-foreground mx-auto max-w-sm">
                      {t('files.demoEmpty', 'Här hamnar ritningar, offerter, fakturor och foton från bygget.')}
                    </p>
                    {onShowRoomPhotos && (
                      <Button variant="outline" onClick={onShowRoomPhotos}>
                        <Camera className="h-4 w-4 mr-2" />
                        {t('files.demoShowRoomPhotos', 'Se exemplets foton i rummen')}
                      </Button>
                    )}
                  </div>
                ) : (
                  <p className="text-muted-foreground mb-4">{t('files.noFilesOrFolders')}</p>
                )}
                {(canUpload || canManage) && (
                  <div className="flex gap-2 justify-center">
                    {canManage && (
                      <Button
                        variant="outline"
                        onClick={() => setShowNewFolderDialog(true)}
                      >
                        <FolderPlus className="h-4 w-4 mr-2" />
                        {t('files.createFolder')}
                      </Button>
                    )}
                    {canUpload && (
                      <Button
                        variant="outline"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <Upload className="h-4 w-4 mr-2" />
                        {t('files.uploadFile')}
                      </Button>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto -mx-3 px-3 md:mx-0 md:px-0 relative">
                <Table className={compactRows ? 'text-xs' : ''}>
                  <TableHeader>
                    <TableRow className={`max-md:[&>th]:px-2 ${compactRows ? '[&>th]:py-1.5' : ''}`}>
                      <TableHead className="w-12 md:sticky md:left-0 bg-white dark:bg-card z-20">
                        <Checkbox
                          checked={filteredFiles.length > 0 && selectedFiles.size === filteredFiles.length}
                          onCheckedChange={toggleSelectAll}
                          className="h-4 w-4"
                          aria-label={t('files.selectAll', 'Markera alla')}
                        />
                      </TableHead>
                      <TableHead className="bg-white dark:bg-card z-20 md:sticky md:left-12">
                        <button type="button" onClick={() => toggleFileSort('name')} className="flex items-center gap-1 hover:text-foreground transition-colors">
                          {t('common.name')}
                          {sortIcon('name')}
                        </button>
                      </TableHead>
                      {viewMode === 'flat' && (
                        <TableHead className="max-md:hidden whitespace-nowrap">{t('files.folder', 'Mapp')}</TableHead>
                      )}
                      {visibleFileCols.map(col => (
                        <TableHead key={col} className="max-md:hidden whitespace-nowrap">
                          <button type="button" onClick={() => toggleFileSort(col as FileSortKey)} className="flex items-center gap-1 hover:text-foreground transition-colors whitespace-nowrap">
                            {fileColLabels[col]}
                            {sortIcon(col as FileSortKey)}
                          </button>
                        </TableHead>
                      ))}
                      <TableHead className="w-8 text-right md:sticky md:right-0 bg-white dark:bg-card z-10">
                        <ColumnToggle
                          columns={ALL_FILE_COLS}
                          labels={fileColLabels}
                          visible={new Set(visibleFileCols)}
                          onChange={(vis) => {
                            const hidden = new Set(ALL_FILE_COLS.filter(k => !vis.has(k)));
                            setHiddenFileCols(hidden);
                            localStorage.setItem('files_hidden_cols', JSON.stringify([...hidden]));
                          }}
                          trigger={
                            <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs -mr-2" aria-label={t('files.columns', 'Kolumner')}>
                              <Settings2 className="h-3 w-3" />
                            </Button>
                          }
                        />
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {viewMode === 'flat' ? (
                      sortedFiles.map((file) => (
                        <FileTableRow key={file.path} file={file} ctx={rowCtx} showFolder />
                      ))
                    ) : (
                      <FilesGroupedList
                        groups={fileGroups}
                        ctx={rowCtx}
                        colSpan={visibleFileCols.length + 3}
                        forceOpen={!!(fileSearch.trim() || categoryFilter)}
                        formatFileSize={formatFileSize}
                        sumAmounts={sumAmounts}
                        renderGrid={(groupFiles) => (
                          <FilesGridView
                            folders={[]}
                            files={groupFiles}
                            selectedFiles={selectedFiles}
                            toggleFileSelection={toggleFileSelection}
                            onPreview={handlePreview}
                            onNavigateToFolder={(path) => setCurrentFolder('/' + path)}
                            formatFileSize={formatFileSize}
                            onDragStart={handleInternalDragStart}
                            onDragEnd={handleInternalDragEnd}
                            renderMenu={(gridFile) => {
                              const file = groupFiles.find((f) => f.path === gridFile.path) ?? (gridFile as ProjectFile);
                              return (
                                <FileActionMenu
                                  file={file}
                                  canEdit={rowCtx.menu.canEdit}
                                  onPreview={handlePreview}
                                  onDownload={rowCtx.menu.onDownload}
                                  onSmartTolk={rowCtx.menu.onSmartTolk}
                                  onUseAsBackground={rowCtx.menu.onUseAsBackground}
                                  onLink={rowCtx.menu.onLink}
                                  onComments={rowCtx.menu.onComments}
                                  onMoveToFolder={rowCtx.menu.onMoveToFolder}
                                  onMoveToProperty={rowCtx.menu.onMoveToProperty}
                                  onDelete={rowCtx.menu.onDelete}
                                />
                              );
                            }}
                          />
                        )}
                        onOpenFolder={(path) => setCurrentFolder('/' + path)}
                        dropTarget={dropTarget}
                        onFolderDragOver={handleFolderDragOver}
                        onFolderDragLeave={handleFolderDragLeave}
                        onFolderDrop={handleFolderDrop}
                        folderActions={canManage ? {
                          onRename: folderActions.renameFolder,
                          onMove: folderActions.moveFolder,
                          onDelete: (path) => { void folderActions.deleteFolder(path); },
                        } : undefined}
                        onSortLoose={canManage ? setBatchTolkFiles : undefined}
                      />
                    )}
                  </TableBody>
                </Table>
                {viewMode === 'flat' && (
                  <p className="text-xs text-muted-foreground text-center py-2">
                    {filteredFiles.length} {t('files.totalFiles', 'filer totalt')}
                  </p>
                )}
              </div>
            )}
            </div>
          </CardContent>
        </Card>

      </div>

      {folderActions.dialogs}

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={!!fileToDelete} onOpenChange={() => setFileToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('files.deleteFile')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('files.deleteFileConfirmation', { name: fileToDelete?.name })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {t('common.delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* New Folder Dialog */}
      <Dialog open={showNewFolderDialog} onOpenChange={setShowNewFolderDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('files.createNewFolder')}</DialogTitle>
            <DialogDescription>
              {t('files.newFolderDescription')}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="folder-name">{t('files.folderName')}</Label>
              <Input
                id="folder-name"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="t.ex. Ritningar"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    createFolder();
                  }
                }}
              />
              <SavedAsHint typed={newFolderName} cleaned={cleanFolderName(newFolderName)} />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setShowNewFolderDialog(false)}>
              {t('common.cancel')}
            </Button>
            <Button onClick={createFolder} disabled={!cleanFolderName(newFolderName)}>
              <FolderPlus className="h-4 w-4 mr-2" />
              {t('common.create')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* File Comments Dialog - Higher z-index to appear above preview */}
      <Dialog 
        open={!!selectedFileForComments} 
        onOpenChange={() => setSelectedFileForComments(null)}
      >
        <DialogContent className="w-full md:max-w-3xl max-h-[90dvh] overflow-y-auto z-[100]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <MessageSquare className="h-5 w-5" />
              {t('files.commentsOn', { name: selectedFileForComments?.name })}
            </DialogTitle>
            <DialogDescription>
              {t('files.commentsDescription')}
            </DialogDescription>
          </DialogHeader>
          <div className="overflow-y-auto max-h-[60dvh]">
            {selectedFileForComments && (
              <CommentsSection
                projectId={projectId}
                entityId={selectedFileForComments.id}
                entityType="file"
              />
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* P4: "det här hörde inte hit" — a move, never a delete. */}
      <MoveFileToPropertyDialog
        file={fileToMove}
        propertyId={propertyTarget?.id ?? null}
        propertyName={propertyTarget?.name ?? ''}
        onOpenChange={(open) => { if (!open) setFileToMove(null); }}
        onMoved={() => { void refreshAll(); }}
      />

      <FilePreviewDialog
        previewFile={previewFile}
        previewUrl={previewUrl}
        imageZoom={imageZoom}
        setImageZoom={setImageZoom}
        imageRotation={imageRotation}
        setImageRotation={setImageRotation}
        hasPrevFile={hasPrevFile}
        hasNextFile={hasNextFile}
        previewFileIndex={previewFileIndex}
        initialPage={previewPage}
        totalPreviewable={allPreviewableFiles.length}
        onClose={closePreview}
        onPrev={goToPrevFile}
        onNext={goToNextFile}
        onDownload={handleDownload}
        onComments={setSelectedFileForComments}
        formatFileSize={formatFileSize}
      />

      {/* AI Document Import Modal */}
      <AIDocumentImportModal
        projectId={projectId}
        file={documentImportFile}
        open={!!documentImportFile}
        onOpenChange={(open) => {
          if (!open) setDocumentImportFile(null);
        }}
        onImportComplete={() => {
          toast({
            title: t('files.importDocDone'),
            description: t('files.importDocDescription'),
          });
          void refreshAll();
        }}
      />

      {/* Batch Smart Tolk Dialog */}
      <BatchSmartTolkDialog
        open={batchTolkFiles.length > 0}
        onOpenChange={(open) => { if (!open) setBatchTolkFiles([]); }}
        files={batchTolkFiles}
        projectId={projectId}
        onComplete={() => { setBatchTolkFiles([]); setSelectedFiles(new Set()); void refreshAll(); }}
      />

      {/* Document Upload AI Suggestion Dialog */}
      <AlertDialog
        open={!!showDocumentUploadSuggestion}
        onOpenChange={() => setShowDocumentUploadSuggestion(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" />
              {t('files.extractWithAIQuestion')}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t('files.extractWithAIDescription', { name: showDocumentUploadSuggestion?.name })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('files.noThanks')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (showDocumentUploadSuggestion) {
                  setDocumentImportFile(showDocumentUploadSuggestion);
                }
                setShowDocumentUploadSuggestion(null);
              }}
            >
              <Sparkles className="h-4 w-4 mr-2" />
              {t('files.extractWithAI')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Image Upload Floor Plan Suggestion Dialog */}
      <AlertDialog
        open={!!showImageUploadSuggestion}
        onOpenChange={() => setShowImageUploadSuggestion(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Wand2 className="h-5 w-5 text-primary" />
              {t('files.floorPlanQuestion')}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t('files.floorPlanDescription', { name: showImageUploadSuggestion?.name })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('files.noThanks')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (showImageUploadSuggestion) {
                  readDrawingInPlanner(showImageUploadSuggestion);
                }
                setShowImageUploadSuggestion(null);
              }}
            >
              <Wand2 className="h-4 w-4 mr-2" />
              {t('files.importToFloorPlan')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* AI Floor Plan Import from file list */}
      {/* Link File to Task Dialog */}
      <LinkFileToTaskDialog
        projectId={projectId}
        file={linkFile ? { name: linkFile.name, path: linkFile.path, size: linkFile.size, type: linkFile.type } : null}
        open={!!linkFile}
        onOpenChange={(open) => { if (!open) setLinkFile(null); }}
        onLinked={() => setLinkFile(null)}
      />

      {/* Link Purchase Dialog (invoice/receipt) */}
      <LinkPurchaseDialog
        projectId={projectId}
        open={!!purchaseFile}
        onOpenChange={(o) => { if (!o) setPurchaseFile(null); }}
        file={purchaseFile?.file || null}
        documentType={purchaseFile?.type || "receipt"}
        onComplete={() => { void refreshAll(); }}
      />

      {/* Quote Review Dialog — the dialog toasts its own import receipt with the
          real created-counts; a second static toast here would shadow it and
          overstate the result, so onImportComplete only refreshes the file list. */}
      <QuoteReviewDialog
        projectId={projectId}
        open={!!quoteReviewFile}
        onOpenChange={(o) => { if (!o) setQuoteReviewFile(null); }}
        file={quoteReviewFile}
        onImportComplete={() => { void refreshAll(); }}
      />

      {/* Batch Smart Upload Dialog (drag-and-drop) */}
      <BatchSmartUploadDialog
        open={showBatchUpload}
        onOpenChange={setShowBatchUpload}
        files={batchFiles}
        projectId={projectId}
        currentFolder={currentFolder}
        onComplete={() => { void refreshAll(); }}
      />

      {/* Smart Upload Dialog */}
      <SmartUploadDialog
        open={showSmartUpload}
        onOpenChange={setShowSmartUpload}
        projectId={projectId}
        onAction={(action: SmartUploadAction) => {
          switch (action.type) {
            case "extract_tasks":
              setQuoteReviewFile(action.file);
              break;
            case "extract_purchase":
              setPurchaseFile({
                file: action.file,
                type: action.classification.type === "invoice" ? "invoice" : "receipt",
              });
              break;
            case "import_to_canvas":
              // Upload to storage first for permanent URL, then use as canvas background
              (async () => {
                try {
                  const ts = Date.now();
                  const safeName = action.file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
                  const path = `projects/${projectId}/floor-plans/${ts}-${safeName}`;
                  await supabase.storage.from("project-files").upload(path, action.file);
                  if (onUseAsBackground) {
                    onUseAsBackground(path, action.file.name);
                  }
                  toast({
                    title: t("smartUpload.actions.importCanvas"),
                    description: t("linkPurchase.canvasAdded", "Ritningen har lagts till på canvas-ytan."),
                  });
                  void refreshAll();
                } catch (err) {
                  console.error("Canvas upload error:", err);
                  // Fallback to blob URL
                  if (onUseAsBackground) {
                    onUseAsBackground(URL.createObjectURL(action.file), action.file.name);
                  }
                }
              })();
              break;
            case "store_only":
            default:
              // Upload to current folder via existing flow
              if (fileInputRef.current) {
                const dt = new DataTransfer();
                dt.items.add(action.file);
                fileInputRef.current.files = dt.files;
                fileInputRef.current.dispatchEvent(new Event("change", { bubbles: true }));
              }
              break;
          }
        }}
      />
      <ImageLightbox {...imageLightbox.props} projectId={projectId} />
    </div>
  );
};

export default ProjectFilesTab;
