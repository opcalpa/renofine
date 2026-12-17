/**
 * Pick a drawing the project ALREADY holds and put it under the canvas.
 *
 * The planner could only ever upload a NEW image, so a plan that arrived with
 * the folder import — or sits under the address's papers — had to be downloaded
 * and uploaded again before it could be traced. Nothing was missing except the
 * path from one to the other.
 *
 * PDFs are offered too: the canvas renders images, so the chosen page is
 * rasterized and that PNG becomes the layer. Multi-page drawings ask which
 * page rather than silently taking the first.
 */

import { useCallback, useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Camera, FileText, FolderOpen, ImageIcon, Loader2, Maximize2, Receipt, Ruler, Upload } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { getFileUrl } from '@/lib/fileUrl';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { UNDERLAY_ACCEPT, isPdf, storedPdfPageCount } from './utils/uploadPlanImage';
import { rasterizePdfPage } from '@/lib/pdfRaster';
import { readDroppedItems, type DroppedFile } from '@/lib/dropTree';
import { isZip } from '@/lib/unzip';
import { pickedFiles } from './import/addedFiles';
import { isDrawingFile } from './editor/state/drawingHandoff';
import { isPlannerHome } from './editor/sync/plannerHomeEvents';
import { ResumePhotos } from './photos/ResumePhotos';

export interface UnderlayCandidate {
  path: string;
  name: string;
  folder: string;
  isPdf: boolean;
  thumbnailUrl?: string;
}

interface Props {
  projectId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Chosen file plus, for a multi-page PDF, the page the person picked. */
  onPick: (file: UnderlayCandidate, pageNumber: number) => void;
  /** Offer PDFs only (the vector import reads line work, not pictures). */
  pdfOnly?: boolean;
  title?: string;
  description?: string;
  /**
   * Adds a "Ladda upp från datorn" choice that hands back the local file
   * untouched (a PDF only with `pdfOnly`) — the caller decides whether it is
   * ever uploaded.
   */
  onUploadLocal?: (file: File) => void;
  /**
   * Several files picked, or a folder dropped on the dialog: handed on together (the folder list sorts
   * them). Without it, only the first file is taken.
   */
  onUploadMany?: (files: DroppedFile[]) => void;
  /** Lägg in: the three things it takes, each with what it becomes, in place of a description (Carl 26 nov). */
  examples?: boolean;
  /** Lägg in: a tile was used to pick, so its kind is known and nothing is asked. */
  onUploadKind?: (files: File[], kind: 'drawing' | 'photos' | 'receipt') => void;
  /** Lägg in: one more way in under the file button (the link to a listing). */
  linkRow?: ReactNode;
}

/** A stored file's name without the upload's time stamp ("1792141848344-05_Layout.png" → "05_Layout.png"). */
const shownName = (name: string) => name.replace(/^\d{10,}[-_]/, '');

/** Storage holds no "is this a drawing" flag — the extension is what we have. */
function isCandidate(name: string, mime: string): boolean {
  return mime.startsWith('image/') || mime === 'application/pdf' || /\.(png|jpe?g|webp|pdf)$/i.test(name);
}


/**
 * "Which page?" — asked wherever a multi-page drawing arrives, so page 1 is
 * never taken silently. Tracing the cover sheet is a very quiet failure.
 */
export const PageChoice = ({
  name,
  pageCount,
  onPick,
  onCancel,
}: {
  name: string;
  pageCount: number;
  onPick: (page: number) => void;
  onCancel: () => void;
}) => {
  const { t } = useTranslation();
  return (
    <div className="space-y-3" data-testid="underlay-page-picker">
      <p className="text-sm text-muted-foreground">
        {t('floormap.underlayPicker.pagePrompt', '"{{name}}" har {{count}} sidor. Vilken vill du lägga in?', {
          name,
          count: pageCount,
        })}
      </p>
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: pageCount }, (_, i) => i + 1).map((page) => (
          <Button
            key={page}
            variant="outline"
            size="sm"
            data-testid={`underlay-page-${page}`}
            onClick={() => onPick(page)}
          >
            {t('floormap.underlayPicker.page', 'Sida {{page}}', { page })}
          </Button>
        ))}
      </div>
      <Button variant="ghost" size="sm" onClick={onCancel}>
        {t('common.cancel', 'Avbryt')}
      </Button>
    </div>
  );
};

/** The page question on its own, for a PDF picked from disk rather than the project. */
export const UnderlayPageDialog = ({
  open,
  name,
  pageCount,
  onPick,
  onCancel,
}: {
  open: boolean;
  name: string;
  pageCount: number;
  onPick: (page: number) => void;
  onCancel: () => void;
}) => {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent size="lg" data-testid="underlay-page-dialog">
        <DialogHeader>
          <DialogTitle>{t('floormap.underlayPicker.pageTitle', 'Vilken sida?')}</DialogTitle>
        </DialogHeader>
        <PageChoice name={name} pageCount={pageCount} onPick={onPick} onCancel={onCancel} />
      </DialogContent>
    </Dialog>
  );
};

export const UnderlayPicker = ({
  projectId,
  open,
  onOpenChange,
  onPick,
  pdfOnly = false,
  title,
  description,
  onUploadLocal,
  onUploadMany,
  examples,
  onUploadKind,
  linkRow,
}: Props) => {
  const { t } = useTranslation();
  const localInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<UnderlayCandidate[]>([]);
  const [loading, setLoading] = useState(false);
  /** A PDF awaiting its page choice; null while browsing. */
  const [pending, setPending] = useState<{ file: UnderlayCandidate; pageCount: number } | null>(null);
  const [checkingPages, setCheckingPages] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  // Lägg in: the project's files are a choice one click away, not a wall of tiles on opening (Carl 26 nov).
  const [showStored, setShowStored] = useState(!examples);
  const kindInputRef = useRef<HTMLInputElement>(null);
  const [kindPicking, setKindPicking] = useState<'drawing' | 'photos' | 'receipt'>('drawing');
  /** A drawing shown large before it is chosen (Carl 2026-10-19): its picture, or null while a PDF page renders. */
  const [preview, setPreview] = useState<{ file: UnderlayCandidate; url: string | null } | null>(null);
  const previewUrl = preview?.url;
  useEffect(() => () => {
    if (previewUrl?.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const load = useCallback(async () => {
    setLoading(true);
    const found: UnderlayCandidate[] = [];

    const walk = async (path: string, folder: string) => {
      const { data, error } = await supabase.storage
        .from('project-files')
        .list(path, { sortBy: { column: 'name', order: 'asc' } });
      if (error || !data) return;

      for (const item of data) {
        if (item.name === '.emptyFolderPlaceholder') continue;
        const fullPath = `${path}/${item.name}`;
        const mime = (item.metadata as Record<string, unknown>)?.mimetype as string | undefined;

        if (!mime) {
          // No metadata means it is a folder, not a zero-byte file.
          await walk(fullPath, folder ? `${folder}/${item.name}` : item.name);
          continue;
        }
        if (!isCandidate(item.name, mime)) continue;
        if (pdfOnly && !isPdf({ type: mime, name: item.name })) continue;

        found.push({
          path: fullPath,
          name: item.name,
          folder: folder || t('floormap.underlayPicker.root', 'Projektets rot'),
          isPdf: isPdf({ type: mime, name: item.name }),
        });
      }
    };

    await walk(`projects/${projectId}`, '');

    // Thumbnails only for images, and only once the list is known — a project
    // with fifty photos should not fire fifty signing requests before the
    // person sees anything.
    setFiles(found);
    setLoading(false);

    const withThumbs = await Promise.all(
      found.map(async (f) =>
        f.isPdf
          ? f
          : { ...f, thumbnailUrl: (await getFileUrl(f.path)) ?? undefined }
      )
    );
    setFiles(withThumbs);
  }, [projectId, pdfOnly, t]);

  useEffect(() => {
    if (!open) {
      setPending(null);
      setCheckingPages(null);
      setPreview(null);
      return;
    }
    void load();
  }, [open, load]);

  const showLarge = async (file: UnderlayCandidate) => {
    if (!file.isPdf) {
      setPreview({ file, url: file.thumbnailUrl ?? (await getFileUrl(file.path)) ?? null });
      return;
    }
    setPreview({ file, url: null });
    try {
      const url = await getFileUrl(file.path);
      const blob = url ? await (await fetch(url)).blob() : null;
      const page = blob ? await rasterizePdfPage(new File([blob], file.name, { type: 'application/pdf' }), 1, { longSide: 1800 }) : null;
      setPreview((p) => (p?.file.path === file.path ? { file, url: page ? URL.createObjectURL(page.file) : '' } : p));
    } catch (error) {
      console.error('Showing the drawing large failed:', error);
      setPreview((p) => (p?.file.path === file.path ? { file, url: '' } : p));
    }
  };

  const choose = async (file: UnderlayCandidate) => {
    if (!file.isPdf) {
      onPick(file, 1);
      return;
    }
    setCheckingPages(file.path);
    const pageCount = await storedPdfPageCount(file.path, file.name);
    setCheckingPages(null);
    if (pageCount <= 1) {
      onPick(file, 1);
      return;
    }
    setPending({ file, pageCount });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        size={examples && !showStored ? '2xl' : '3xl'}
        className={cn('max-h-[85dvh] overflow-y-auto', examples && 'gap-5 md:p-8', dragging && 'ring-2 ring-primary/40')}
        data-testid="underlay-picker"
        {...(onUploadMany && onUploadLocal
          ? {
              onDragOver: (e: DragEvent) => {
                if (!e.dataTransfer.types.includes('Files')) return;
                e.preventDefault();
                setDragging(true);
              },
              onDragLeave: (e: DragEvent) => {
                if (e.currentTarget === e.target) setDragging(false);
              },
              onDrop: async (e: DragEvent) => {
                e.preventDefault();
                setDragging(false);
                // A folder dropped here is opened all the way down: every drawing in it, in one list.
                const files = (await readDroppedItems(e.dataTransfer)).filter((d) => isDrawingFile(d.file) || isZip(d.file));
                if (files.length) onUploadMany(files);
              },
            }
          : {})}
      >
        <DialogHeader>
          <DialogTitle>
            {title ?? t('floormap.underlayPicker.title', 'Välj ritning ur projektets filer')}
          </DialogTitle>
          {/* The empty plan already said what an upload does; the picker only picks (avskalningen kort 4). */}
          <DialogDescription className={description && !examples ? undefined : 'sr-only'}>
            {description ??
              t(
                'floormap.underlayPicker.description',
                'Ritningen läggs under planen, så du kan rita ovanpå den.'
              )}
          </DialogDescription>
        </DialogHeader>

        {examples && !pending && !preview && <ResumePhotos onOpen={() => onOpenChange(false)} />}

        {examples && !pending && !preview && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3" data-testid="add-examples">
            {(
              [
                { kind: 'drawing', icon: Ruler, what: t('addSheet.exDrawing', 'En ritning'), becomes: t('addSheet.exDrawingBecomes', 'blir väggar och rum'), accept: 'application/pdf,image/*' },
                { kind: 'photos', icon: Camera, what: t('addSheet.exPhotos', 'Foton av ett rum'), becomes: t('addSheet.exPhotosBecome', 'blir golv, färg och möbler'), accept: 'image/*,.heic,.heif' },
                { kind: 'receipt', icon: Receipt, what: t('addSheet.exReceipt', 'Kvitto eller offert'), becomes: t('addSheet.exReceiptBecomes', 'hamnar i budgeten'), accept: 'application/pdf,image/*,.heic,.heif' },
              ] as const
            ).map(({ kind, icon: Icon, what, becomes, accept }) => (
              <button
                key={kind}
                type="button"
                className="flex items-center gap-3 rounded-xl border bg-card p-4 text-left transition-colors hover:border-primary/40 hover:bg-muted/40 sm:flex-col sm:items-start"
                data-testid={`add-tile-${kind}`}
                onClick={() => {
                  setKindPicking(kind);
                  if (kindInputRef.current) {
                    kindInputRef.current.accept = accept;
                    kindInputRef.current.click();
                  }
                }}
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                  <Icon className="h-5 w-5" />
                </span>
                <span className="flex flex-col">
                  <span className="text-sm font-medium">{what}</span>
                  <span className="text-sm text-muted-foreground">{becomes}</span>
                </span>
              </button>
            ))}
            <input
              ref={kindInputRef}
              type="file"
              multiple
              className="hidden"
              data-testid="add-tile-file"
              onChange={(e) => {
                const picked = [...(e.target.files ?? [])];
                e.target.value = '';
                if (picked.length) onUploadKind?.(picked, kindPicking);
              }}
            />
          </div>
        )}

        {onUploadLocal && !pending && !preview && (
          <div className={cn(examples && 'flex flex-wrap items-center gap-3')}>
            <Button
              variant={examples ? 'default' : 'outline'}
              size={examples ? 'default' : 'sm'}
              data-testid="underlay-picker-upload"
              onClick={() => localInputRef.current?.click()}
            >
              <Upload className="mr-2 h-4 w-4" />
              {pdfOnly
                ? t('floormap.underlayPicker.uploadPdf', 'Ladda upp PDF')
                : examples
                  ? t('addSheet.pick', 'Välj filer')
                  : t('floormap.underlayPicker.uploadLocal', 'Ladda upp från datorn')}
            </Button>
            {examples && onUploadMany && (
              <>
                <Button variant="outline" onClick={() => folderInputRef.current?.click()} data-testid="underlay-picker-folder">
                  <FolderOpen className="mr-2 h-4 w-4" />
                  {t('addSheet.pickFolder', 'Välj en mapp')}
                </Button>
                <input
                  ref={folderInputRef}
                  type="file"
                  className="hidden"
                  data-testid="underlay-picker-folder-file"
                  {...({ webkitdirectory: '' } as Record<string, string>)}
                  onChange={(e) => {
                    const files = pickedFiles(e.target.files);
                    e.target.value = '';
                    if (files.length) onUploadMany(files);
                  }}
                />
              </>
            )}
            {onUploadMany && (
              <span className={cn('text-xs text-muted-foreground', !examples && 'ml-3')}>
                {examples
                  ? t('addSheet.dropHint', 'eller släpp filer och mappar här')
                  : t('floormap.underlayPicker.dropHint', 'Flera ritningar? Välj alla, eller släpp hela mappen här.')}
              </span>
            )}
            <input
              ref={localInputRef}
              type="file"
              accept={pdfOnly ? 'application/pdf' : examples ? `${UNDERLAY_ACCEPT},.heic,.heif,.zip` : UNDERLAY_ACCEPT}
              multiple={!!onUploadMany}
              className="hidden"
              data-testid="underlay-picker-file"
              onChange={(e) => {
                const files = pickedFiles(e.target.files);
                e.target.value = '';
                if (onUploadMany && (files.length > 1 || (files[0] && isZip(files[0].file)))) onUploadMany(files);
                else if (files[0]) onUploadLocal(files[0].file);
              }}
            />
          </div>
        )}

        {linkRow && !pending && !preview && linkRow}

        {preview ? (
          <div className="space-y-3" data-testid="underlay-preview">
            <div className="flex h-[60dvh] items-center justify-center rounded-lg border bg-white">
              {preview.url ? (
                <img src={preview.url} alt={shownName(preview.file.name)} className="max-h-full max-w-full object-contain" />
              ) : preview.url === '' ? (
                <p className="text-sm text-muted-foreground">{t('floormap.underlayPicker.previewFailed', 'Ritningen gick inte att visa stor. Du kan välja den ändå.')}</p>
              ) : (
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              )}
            </div>
            <div className="flex items-center justify-between gap-2">
              <p className="min-w-0 truncate text-sm font-medium">{shownName(preview.file.name)}</p>
              <div className="flex shrink-0 gap-2">
                <Button variant="ghost" onClick={() => setPreview(null)} data-testid="underlay-preview-back">
                  {t('floormap.underlayPicker.previewBack', 'Tillbaka')}
                </Button>
                <Button
                  onClick={() => {
                    const file = preview.file;
                    setPreview(null);
                    void choose(file);
                  }}
                  data-testid="underlay-preview-choose"
                >
                  {t('floormap.underlayPicker.previewChoose', 'Välj den här')}
                </Button>
              </div>
            </div>
          </div>
        ) : pending ? (
          <PageChoice
            name={pending.file.name}
            pageCount={pending.pageCount}
            onPick={(page) => onPick(pending.file, page)}
            onCancel={() => setPending(null)}
          />
        ) : examples && !showStored ? (
          <button
            type="button"
            className="self-start border-t pt-4 text-left text-sm text-muted-foreground hover:text-foreground"
            onClick={() => setShowStored(true)}
            data-testid="add-show-stored"
          >
            {loading
              ? t('addSheet.storedLoading', 'Välj bland projektets filer')
              : t('addSheet.stored', 'Välj bland projektets filer ({{count}})', { count: files.length })}
          </button>
        ) : loading ? (
          <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            {t('common.loading', 'Laddar…')}
          </div>
        ) : files.length === 0 ? (
          <p className="py-8 text-sm text-muted-foreground">
            {pdfOnly
              ? t('floormap.underlayPicker.emptyPdf', 'Inga PDF:er i projektet ännu.')
              : isPlannerHome()
                ? t(
                    'floormap.underlayPicker.emptyDemo',
                    'I demot sparas ritningarna bara på planen, inte i projektets filer, så här finns inget att välja. Ladda upp en från datorn med knappen ovanför.'
                  )
                : t(
                    'floormap.underlayPicker.empty',
                    'Projektet har inga ritningar ännu. Ladda upp en från datorn med knappen ovanför.'
                  )}
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
            {files.map((file) => (
              <div key={file.path} className="relative">
              <button
                type="button"
                data-testid="underlay-candidate"
                className={cn(
                  'flex w-full flex-col overflow-hidden rounded-lg border text-left transition-colors hover:border-primary',
                  checkingPages === file.path && 'opacity-60'
                )}
                onClick={() => void choose(file)}
              >
                <div className="flex h-24 items-center justify-center bg-muted/40">
                  {checkingPages === file.path ? (
                    <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                  ) : file.thumbnailUrl ? (
                    <img
                      src={file.thumbnailUrl}
                      alt={file.name}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : file.isPdf ? (
                    <FileText className="h-6 w-6 text-muted-foreground" />
                  ) : (
                    <ImageIcon className="h-6 w-6 text-muted-foreground" />
                  )}
                </div>
                <div className="px-2 py-1.5">
                  <p className="truncate text-xs font-medium">{shownName(file.name)}</p>
                  <p className="truncate text-[11px] text-muted-foreground">{file.folder}</p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => void showLarge(file)}
                title={t('floormap.underlayPicker.previewHint', 'Visa ritningen stor innan du väljer')}
                aria-label={t('floormap.underlayPicker.previewHint', 'Visa ritningen stor innan du väljer')}
                className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-md border bg-white/90 text-gray-600 hover:text-gray-900"
                data-testid="underlay-candidate-preview"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
