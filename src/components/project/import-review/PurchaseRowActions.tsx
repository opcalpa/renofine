import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Eye, FileText, Layers, MoreHorizontal, RefreshCw, Split, Undo2, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { PICKABLE_DOCUMENT_TYPES, type DocumentType } from '@/services/smartUploadService';
import { kr, type PurchaseQuestion } from './purchaseQuestion';
import type { PurchaseRow } from './purchaseRowModel';


/**
 * The "not a purchase" picker, grouped, straight off the catalog. Övrigt sits
 * FIRST here: the whole point of the action is that the person does not have
 * to know what the paper is called to keep it (Carl, 2026-09-03).
 */
const TYPE_GROUPS: Array<{ key: string; fallback: string; types: typeof PICKABLE_DOCUMENT_TYPES }> = [
  { key: 'smartUpload.groups.fallback', fallback: 'Vet inte', types: PICKABLE_DOCUMENT_TYPES.filter((d) => d.group === 'fallback') },
  { key: 'smartUpload.groups.economy', fallback: 'Ekonomi', types: PICKABLE_DOCUMENT_TYPES.filter((d) => d.group === 'economy') },
  { key: 'smartUpload.groups.legal', fallback: 'Juridik & ansvar', types: PICKABLE_DOCUMENT_TYPES.filter((d) => d.group === 'legal') },
  { key: 'smartUpload.groups.technical', fallback: 'Teknik', types: PICKABLE_DOCUMENT_TYPES.filter((d) => d.group === 'technical') },
].filter((g) => g.types.length > 0);

export interface PurchaseRowHandlers {
  onToggle: () => void;
  onField: (field: 'total', value: string) => void;
  onMerge: (fromId: string, intoId: string) => void;
  onAcknowledge: (ack: boolean) => void;
  onBookAsAta: (ata: boolean) => void;
  onDismissAta: () => void;
  onReread: () => void;
  onSaveAsDocument: (type: DocumentType | null) => void;
  /** Show the row's image — the answer to "is this field right?". */
  onShowImage: () => void;
}

/** One answer button. The first answer of a question is the primary one. */
function Answer({
  icon: Icon,
  children,
  onClick,
  primary,
  busy,
}: {
  icon: typeof Check;
  children: React.ReactNode;
  onClick: () => void;
  primary?: boolean;
  busy?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={busy}
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors disabled:opacity-50',
        primary
          ? 'border-primary/40 bg-primary text-primary-foreground hover:bg-primary/90'
          : 'border-border bg-background text-foreground hover:bg-muted',
      )}
    >
      <Icon className={cn('h-3 w-3 shrink-0', busy && 'animate-spin')} />
      <span className="whitespace-normal">{children}</span>
    </button>
  );
}

/**
 * The row's question as a sentence and two answers.
 *
 * The chips above it stay — they are the question's label. What goes is the
 * toolbar of every possible action, which made a flagged row look like work
 * even when the answer was one click.
 */
export function PurchaseQuestionBox({
  question,
  issueText,
  fieldLabel,
  onJumpTo,
  row,
  rereading,
  handlers,
}: {
  question: PurchaseQuestion;
  issueText: (issue: PurchaseRow['issues'][number]) => string;
  /** The flag the question is about ("Moms", "Belopp"), shown as its label. */
  fieldLabel: string | null;
  /** Scroll to and select the partner of a suspected duplicate. */
  onJumpTo: (id: string) => void;
  row: PurchaseRow;
  rereading: boolean;
  handlers: PurchaseRowHandlers;
}) {
  const { t, i18n } = useTranslation();
  const blocking = question.kind === 'issue' && question.blocking;
  const tone = question.kind === 'pair' || question.kind === 'existing' || blocking
    ? 'border-red-300/60 bg-red-50/60 text-red-900 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200'
    : 'border-amber-300/60 bg-amber-50/60 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200';

  let text: React.ReactNode;
  let answers: React.ReactNode;
  switch (question.kind) {
    case 'pair':
      // The named file is the evidence; it has to be one click from the question.
      text = (
        <>
          {t('importReview.question.pairPrefix', 'Samma kvitto som')}{' '}
          <button
            type="button"
            className="font-mono underline decoration-dotted underline-offset-2"
            onClick={() => onJumpTo(question.partnerId)}
          >
            {question.partnerFile}
          </button>
          {t('importReview.question.pairSuffix', '? Då blir det ett inköp med två sidor.')}
        </>
      );
      answers = (
        <>
          <Answer
            primary
            icon={Layers}
            onClick={() =>
              row.pairPrimary ? handlers.onMerge(question.partnerId, row.id) : handlers.onMerge(row.id, question.partnerId)
            }
          >
            {t('importReview.question.pairYes', 'Ja, slå ihop')}
          </Answer>
          <Answer icon={Check} onClick={() => handlers.onAcknowledge(true)}>
            {t('importReview.question.pairNo', 'Nej, två inköp')}
          </Answer>
        </>
      );
      break;
    case 'existing':
      text = t('importReview.question.existing', 'Det här inköpet finns redan i projektet. Ta med det en gång till?');
      answers = (
        <>
          <Answer primary icon={Check} onClick={() => handlers.onAcknowledge(true)}>
            {t('importReview.question.existingNo', 'Nej, hoppa över')}
          </Answer>
          <Answer
            icon={Undo2}
            onClick={() => {
              handlers.onAcknowledge(true);
              if (!row.kept) handlers.onToggle();
            }}
          >
            {t('importReview.question.existingYes', 'Ja, ta med ändå')}
          </Answer>
        </>
      );
      break;
    case 'net':
      text = t('importReview.question.net', 'Beloppet ser ut att vara utan moms. Med moms blir det {{gross}}.', {
        gross: kr(question.gross, i18n.language),
      });
      answers = (
        <>
          <Answer primary icon={Check} onClick={() => handlers.onField('total', String(question.gross))}>
            {t('importReview.question.netYes', 'Sätt {{amount}}', { amount: kr(question.gross, i18n.language) })}
          </Answer>
          <Answer icon={X} onClick={() => handlers.onAcknowledge(true)}>
            {t('importReview.question.netNo', 'Behåll {{amount}}', { amount: kr(row.total, i18n.language) })}
          </Answer>
        </>
      );
      break;
    case 'issue':
      text = issueText(question.issue);
      answers = (
        <>
          <Answer primary icon={question.blocking ? Eye : Check} onClick={question.blocking ? handlers.onShowImage : () => handlers.onAcknowledge(true)}>
            {question.blocking
              ? t('importReview.question.showImage', 'Visa bilden')
              : t('importReview.purchases.acknowledge', 'Det stämmer')}
          </Answer>
          {row.action.attachmentKey && (
            <Answer icon={RefreshCw} busy={rereading} onClick={handlers.onReread}>
              {t('importReview.purchases.reread', 'Läs om')}
            </Answer>
          )}
        </>
      );
      break;
    case 'ata':
      text = t('importReview.purchases.ataAsk', {
        over: kr(question.suggestion.overBy, i18n.language),
        contract: kr(question.suggestion.contractValue, i18n.language),
        defaultValue: 'Tar projektet {{over}} över det ni kom överens om ({{contract}}). Är det extra arbete?',
      });
      answers = (
        <>
          <Answer primary icon={Split} onClick={() => handlers.onBookAsAta(true)}>
            {t('importReview.purchases.ataYes', 'Bokför som ÄTA')}
          </Answer>
          <Answer icon={Check} onClick={handlers.onDismissAta}>
            {t('importReview.purchases.ataNo', 'Ingår i avtalet')}
          </Answer>
        </>
      );
      break;
  }

  return (
    <div
      className={cn('mt-2 flex flex-wrap items-center gap-1.5 rounded-md border px-2 py-1.5 text-[11px]', tone)}
      onClick={(e) => e.stopPropagation()}
    >
      <span className="min-w-0 flex-1 basis-48 whitespace-normal">
        {fieldLabel && <span className="font-semibold">{fieldLabel}: </span>}
        {text}
      </span>
      {answers}
    </div>
  );
}

/**
 * Everything else a row can do, in one menu: what used to be a row of
 * buttons under every flagged receipt (bevarandekontraktet 1B — none of it is
 * gone, it moved).
 */
export function PurchaseRowMenu({
  row,
  mergeCandidates,
  rereading,
  handlers,
}: {
  row: PurchaseRow;
  mergeCandidates: PurchaseRow[];
  rereading: boolean;
  handlers: PurchaseRowHandlers;
}) {
  const { t, i18n } = useTranslation();
  const [mergeOpen, setMergeOpen] = useState(false);
  // The picker opens once the menu has CLOSED: opened from inside it, the
  // menu handing focus back to its trigger reads as an outside click and the
  // picker shuts the moment it appears.
  const openMergeAfterClose = useRef(false);
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const shown = q
    ? mergeCandidates.filter((c) => `${c.action.vendorName} ${c.sourceFile ?? ''}`.toLowerCase().includes(q))
    : mergeCandidates;

  return (
    <span onClick={(e) => e.stopPropagation()} className="shrink-0">
      <Popover open={mergeOpen} onOpenChange={setMergeOpen}>
        <PopoverAnchor asChild>
          <span className="inline-flex">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                  aria-label={t('importReview.purchases.more', 'Fler åtgärder')}
                >
                  <MoreHorizontal className="h-4 w-4" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="w-60"
                onCloseAutoFocus={(e) => {
                  if (!openMergeAfterClose.current) return;
                  openMergeAfterClose.current = false;
                  e.preventDefault();
                  setMergeOpen(true);
                }}
              >
                <DropdownMenuItem className="text-xs" onSelect={handlers.onShowImage}>
                  <Eye className="mr-2 h-3.5 w-3.5" />
                  {t('importReview.question.showImage', 'Visa bilden')}
                </DropdownMenuItem>
                {row.action.attachmentKey && (
                  <DropdownMenuItem className="text-xs" disabled={rereading} onSelect={handlers.onReread}>
                    <RefreshCw className={cn('mr-2 h-3.5 w-3.5', rereading && 'animate-spin')} />
                    {t('importReview.purchases.reread', 'Läs om')}
                  </DropdownMenuItem>
                )}
                {mergeCandidates.length > 0 && !row.savedAsDocument && (
                  <DropdownMenuItem
                    className="text-xs"
                    onSelect={() => {
                      openMergeAfterClose.current = true;
                    }}
                  >
                    <Layers className="mr-2 h-3.5 w-3.5" />
                    {t('importReview.purchases.mergeWith', 'Slå ihop med…')}
                  </DropdownMenuItem>
                )}
                {row.kept && !row.savedAsDocument && (
                  <DropdownMenuItem className="text-xs" onSelect={() => handlers.onBookAsAta(!row.bookAsAta)}>
                    <Split className="mr-2 h-3.5 w-3.5" />
                    {row.bookAsAta
                      ? t('importReview.purchases.ataOff', 'Inte ÄTA — inom budget')
                      : t('importReview.purchases.ata', 'Bokför som ÄTA')}
                  </DropdownMenuItem>
                )}
                {!row.savedAsDocument && (
                  <DropdownMenuItem className="text-xs" onSelect={() => handlers.onAcknowledge(!row.acknowledged)}>
                    <Check className="mr-2 h-3.5 w-3.5" />
                    {row.acknowledged
                      ? t('importReview.purchases.acknowledged', 'Godkänd — ångra')
                      : t('importReview.purchases.acknowledge', 'Det stämmer')}
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                {row.savedAsDocument ? (
                  <DropdownMenuItem className="text-xs" onSelect={() => handlers.onSaveAsDocument(null)}>
                    <Undo2 className="mr-2 h-3.5 w-3.5" />
                    {t('importReview.purchases.savedAsDocumentUndo', 'Sparas som dokument — ångra')}
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger className="text-xs">
                      <FileText className="mr-2 h-3.5 w-3.5" />
                      {t('importReview.purchases.notAPurchase', 'Inte ett inköp — spara som dokument')}
                    </DropdownMenuSubTrigger>
                    <DropdownMenuSubContent className="max-h-72 overflow-y-auto">
                      {TYPE_GROUPS.map((group, i) => (
                        <div key={group.key}>
                          {i > 0 && <DropdownMenuSeparator />}
                          <DropdownMenuLabel className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                            {t(group.key, group.fallback)}
                          </DropdownMenuLabel>
                          {group.types.map((doc) => (
                            <DropdownMenuItem key={doc.value} className="text-xs" onSelect={() => handlers.onSaveAsDocument(doc.value)}>
                              {t(doc.labelKey, doc.fallback)}
                            </DropdownMenuItem>
                          ))}
                        </div>
                      ))}
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>
                )}
                <DropdownMenuItem className="text-xs" onSelect={handlers.onToggle}>
                  {row.kept ? <X className="mr-2 h-3.5 w-3.5" /> : <Undo2 className="mr-2 h-3.5 w-3.5" />}
                  {row.kept
                    ? t('importReview.purchases.drop', 'Ta inte med')
                    : t('importReview.purchases.include', 'Ta med')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </span>
        </PopoverAnchor>
        {/* "Slå ihop med…": the row the menu is on SURVIVES and keeps its
            amount; the one picked becomes a page of it. Written out, because
            getting the direction backwards books the wrong total. */}
        <PopoverContent align="end" className="w-72 p-1">
          <p className="px-2 py-1.5 text-[11px] leading-snug text-muted-foreground">
            {t('importReview.purchases.mergeWithHint', {
              amount: kr(row.action.total, i18n.language),
              defaultValue: 'Raden du väljer blir en sida av den här. Beloppet som gäller blir {{amount}}.',
            })}
          </p>
          {mergeCandidates.length > 6 && (
            <div className="px-1 pb-1">
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('importReview.purchases.search', 'Sök leverantör eller fil')}
                className="h-7 text-xs"
              />
            </div>
          )}
          <div className="max-h-64 overflow-y-auto">
            {shown.length === 0 && (
              <p className="px-2 py-3 text-center text-[11px] text-muted-foreground">
                {t('importReview.purchases.mergeWithNone', 'Ingen rad matchar')}
              </p>
            )}
            {shown.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  handlers.onMerge(c.id, row.id);
                  setMergeOpen(false);
                  setQuery('');
                }}
                className="w-full rounded px-2 py-1.5 text-left text-xs hover:bg-muted"
              >
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate font-medium">{c.action.vendorName}</span>
                  <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground">
                    {kr(c.action.total, i18n.language)}
                  </span>
                </span>
                {c.sourceFile && <span className="block truncate text-[11px] text-muted-foreground">{c.sourceFile}</span>}
              </button>
            ))}
          </div>
        </PopoverContent>
      </Popover>
    </span>
  );
}
