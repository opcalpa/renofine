import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FileText, ImageOff } from 'lucide-react';
import { peekAttachment } from '@/services/agent/documentCapture';
import { useFileUrl } from '@/lib/fileUrl';
import type { PurchaseRow } from './purchaseRowModel';

/**
 * The receipt photo on its own row (48×60), a click from the full image.
 *
 * The review used to keep a fixed preview panel beside the list: half the
 * screen spent on one image, and every row click repainted it. The photo now
 * sits where the numbers are, so "does 1 177 match the paper" is a glance,
 * and the full image opens on demand (2D.4).
 *
 * Bytes in this browser first; otherwise the copy filed at read time.
 */
export function ReceiptThumb({ row, onOpen }: { row: PurchaseRow; onOpen: () => void }) {
  const { t } = useTranslation();
  const local = peekAttachment(row.action.attachmentKey);
  const [localUrl, setLocalUrl] = useState<string | null>(null);
  const isPdf = local
    ? (local.type || '').includes('pdf')
    : (row.action.storagePath ?? '').toLowerCase().endsWith('.pdf');
  const remoteUrl = useFileUrl(!local && !isPdf ? row.action.storagePath : null);

  useEffect(() => {
    if (!local || isPdf) return;
    const url = URL.createObjectURL(local);
    setLocalUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [local, isPdf]);

  const src = localUrl ?? remoteUrl;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onOpen();
      }}
      className="flex h-[60px] w-12 shrink-0 items-center justify-center overflow-hidden rounded border bg-muted/40 hover:ring-2 hover:ring-primary/40"
      aria-label={t('importReview.question.showImage', 'Visa bilden')}
    >
      {src ? (
        <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" />
      ) : isPdf ? (
        <FileText className="h-5 w-5 text-muted-foreground" />
      ) : (
        <ImageOff className="h-4 w-4 text-muted-foreground/60" />
      )}
    </button>
  );
}
