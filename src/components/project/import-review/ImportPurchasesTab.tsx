import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Copy, FileText, Home, Layers, Search, Split } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import type { ImportSession } from '@/services/agent/importSession';
import {
  DOCUMENT_TYPE_CATALOG,
  type DocumentType,
} from '@/services/smartUploadService';
import type { PurchaseFilter, PurchaseRow } from './purchaseRowModel';
import type { AtaSuggestion } from '@/services/agent/ataSuggestion';
import { purchaseQuestion } from './purchaseQuestion';
import { PurchaseQuestionBox, PurchaseRowMenu, type PurchaseRowHandlers } from './PurchaseRowActions';
import { kr } from './purchaseQuestion';
import { ReceiptThumb } from './ReceiptThumb';

export const NO_ROOM = '__none__';


function fmtDate(d: string | null, locale: string): string {
  if (!d) return '';
  const date = new Date(`${d}T12:00:00`);
  if (Number.isNaN(date.getTime())) return d;
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString(locale, {
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}

/** A small coloured chip that names why a row needs a second look. */
function Flag({
  tone,
  icon: Icon,
  children,
}: {
  // 'ok' is not a warning — it states a fact the person created by merging.
  tone: 'warn' | 'dup' | 'ok';
  icon: typeof AlertTriangle;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium',
        tone === 'warn'
          ? 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200'
          : tone === 'ok'
            ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200'
            : 'bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-200'
      )}
    >
      <Icon className="h-3 w-3" />
      {children}
    </span>
  );
}


/**
 * A value you correct by clicking it.
 *
 * The full form was a modal-in-a-row: to fix one wrong date you opened four
 * fields and pressed Save. Carl, 2026-09-02: "istället för att trycka upp
 * maximerad edit version, kanske man kan hovra över detaljerna och klicka på
 * dom för att enablea edit direkt på värdet". So each value edits where it
 * stands — Enter or blur commits, Escape abandons.
 */
function EditableValue({
  value,
  display,
  label,
  type,
  mono,
  className,
  onSave,
  armed,
  onArm,
}: {
  value: string;
  display: string;
  label: string;
  type?: string;
  mono?: boolean;
  className?: string;
  onSave: (next: string) => void;
  /**
   * Whether this row is the selected one. Values on an UNSELECTED row are not
   * editable: the first click anywhere on a row means "show me this receipt",
   * and with fields packed into the row it was far too easy to open an editor
   * when all you wanted was to look at the next document (Carl, 2026-09-02).
   */
  armed: boolean;
  /** Select the row instead of editing, when the row is not armed yet. */
  onArm: () => void;
}) {
  const { t } = useTranslation();
  const hint = t('importReview.purchases.clickToEdit', 'klicka för att rätta');
  const [editing, setEditing] = useState(false);

  if (editing) {
    return (
      <Input
        autoFocus
        type={type}
        defaultValue={value}
        aria-label={label}
        onClick={(e) => e.stopPropagation()}
        onBlur={(e) => {
          setEditing(false);
          if (e.target.value !== value) onSave(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            e.currentTarget.blur();
          }
          if (e.key === 'Escape') {
            e.preventDefault();
            setEditing(false);
          }
        }}
        className={cn('h-6 w-auto min-w-[7ch] max-w-[22ch] px-1.5 py-0 text-[11px]', mono && 'font-mono', className)}
      />
    );
  }

  return (
    <button
      type="button"
      title={armed ? `${label} — ${hint}` : label}
      onClick={(e) => {
        e.stopPropagation();
        // Not selected yet → this click selects the row and shows its image.
        if (!armed) {
          onArm();
          return;
        }
        setEditing(true);
      }}
      className={cn(
        'rounded px-1 -mx-1 text-left transition-colors',
        armed && 'hover:bg-muted hover:ring-1 hover:ring-border',
        mono && 'font-mono',
        !display && 'italic text-muted-foreground/70',
        className
      )}
    >
      {display || '—'}
    </button>
  );
}

/** The fields a person may correct on a purchase row, one at a time. */
export type PurchaseField =
  | 'vendorName'
  | 'total'
  | 'documentDate'
  | 'invoiceNumber'
  | 'vatAmount';


/**
 * Pick a room for a purchase — or name a new one right here.
 *
 * Every other room picker in the app offers "create new" at the bottom of the
 * list (AIDocumentImportModal, PropertyPicker), and this one silently did not:
 * a receipt for a room the project has never heard of had nowhere to go
 * (Carl, 2026-09-02). The new room is only a PROPOSAL until Genomför, like
 * everything else on this screen.
 */
function RoomPicker({
  rooms,
  value,
  pendingName,
  onPick,
  onCreate,
}: {
  rooms: Array<{ id: string; name: string }>;
  value: string | null;
  /** A room this batch will create — shown as the current pick before it exists. */
  pendingName: string | null;
  onPick: (value: string) => void;
  onCreate: (name: string) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const current = rooms.find((r) => r.id === value);
  const label = current?.name ?? pendingName ?? null;

  const create = () => {
    const name = draft.trim();
    if (!name) return;
    onCreate(name);
    setDraft('');
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="h-7 w-[130px] shrink-0 justify-start gap-1 px-2 text-xs">
          <Home className="h-3 w-3 shrink-0 text-muted-foreground" />
          <span className={cn('truncate', !label && 'text-muted-foreground')}>
            {label ?? t('importReview.purchases.noRoom', 'Välj rum')}
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="max-h-72 w-56 overflow-y-auto p-1">
        <button
          type="button"
          onClick={() => {
            onPick(NO_ROOM);
            setOpen(false);
          }}
          className={cn(
            'w-full rounded px-2 py-1.5 text-left text-xs hover:bg-muted',
            !label && 'bg-primary/5 font-medium'
          )}
        >
          {t('importReview.purchases.noRoomOption', 'Inget rum')}
        </button>
        {rooms.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => {
              onPick(`existing:${r.id}`);
              setOpen(false);
            }}
            className={cn(
              'w-full truncate rounded px-2 py-1.5 text-left text-xs hover:bg-muted',
              current?.id === r.id && 'bg-primary/5 font-medium'
            )}
            title={r.name}
          >
            {r.name}
          </button>
        ))}
        <div className="mt-1 border-t pt-1">
          <div className="flex gap-1 px-1">
            <Input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={t('importReview.purchases.createRoom', 'Skapa nytt rum…')}
              className="h-7 text-xs"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  create();
                }
              }}
            />
            <Button
              size="sm"
              variant="outline"
              className="h-7 shrink-0 px-2 text-xs"
              disabled={!draft.trim()}
              onClick={create}
            >
              +
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/**
 * Where a rescued document is filed.
 *
 * The app's own document vocabulary, not a new one — the same `DocumentType`
 * every other filing path uses, so a följesedel saved here lands in the same
 * place the batch upload would have put it. Övrigt is first and is the default
 * (Carl, 2026-09-03): a delivery note is not a receipt, and inventing a folder
 * for it would be a category nobody else in the app knows about.
 */
/** The i18n key + Swedish fallback for one document type, for the caller's `t`. */
function documentTypeLabel(type: DocumentType): { key: string; fallback: string } {
  const entry = DOCUMENT_TYPE_CATALOG.find((d) => d.value === type);
  return entry ? { key: entry.labelKey, fallback: entry.fallback } : { key: type, fallback: type };
}

interface PurchaseListProps {
  rows: PurchaseRow[];
  session: ImportSession;
  selectedId: string | null;
  linkedIds: Set<string>;
  onSelect: (id: string) => void;
  /** Open the row's document image. Selecting a row no longer does. */
  onShowImage: (id: string) => void;
  onToggle: (id: string, keep: boolean) => void;
  onRoom: (id: string, value: string) => void;
  /** One corrected field on one row. Nothing reaches the DB until Genomför. */
  onField: (id: string, field: PurchaseField, value: string) => void;
  /** Name a room that does not exist yet; becomes a create_room proposal. */
  onCreateRoom: (purchaseId: string, name: string) => void;
  /** Fold a duplicate reading into its partner as a further page. */
  onMerge: (fromId: string, intoId: string) => void;
  /** "I looked, it is right" — takes the row out of the queue. */
  onAcknowledge: (id: string, ack: boolean) => void;
  /** Book the cost outside the accepted budget (ÄTA). */
  onBookAsAta: (id: string, ata: boolean) => void;
  /** "Ingår i avtalet" — stop asking about this row. */
  onDismissAta: (id: string) => void;
  /** Rows budgetvakten wants a decision on, by proposal id. */
  ataSuggestions: Map<string, AtaSuggestion>;
  /** Read the same image again; a hard photo often lands better on try two. */
  onReread: (id: string) => void;
  /**
   * "This is not a purchase — keep the paper." `null` undoes it.
   *
   * Closes the hole where switching a row off lost the FILE as well as the
   * reading: the order owns the bytes until Genomför, so an unchecked row
   * never uploaded anywhere (Carl, 2026-09-03).
   */
  onSaveAsDocument: (id: string, type: DocumentType | null) => void;
  /** Rows with a re-read in flight. */
  rereading: Set<string>;
}

/**
 * The purchases, grouped so the rows that need a decision come first.
 *
 * With fifty receipts the difference between a scannable list and an
 * unreadable one is entirely this grouping: five rows with a warning, then
 * forty-five that look fine (Design handoff v2, 2026-09-01).
 */
export function PurchaseList({
  rows,
  session,
  selectedId,
  linkedIds,
  onSelect,
  onShowImage,
  onToggle,
  onRoom,
  onField,
  onCreateRoom,
  onMerge,
  onAcknowledge,
  onBookAsAta,
  onDismissAta,
  ataSuggestions,
  onReread,
  onSaveAsDocument,
  rereading,
}: PurchaseListProps) {
  const { t } = useTranslation();

  /**
   * Open the row a flag points at, wherever it sits.
   *
   * Selecting it shows its image in the preview — which is the actual
   * comparison — and scrolling centres it, because the partner may well have
   * been accepted already and moved down into "Ser bra ut".
   */
  const jumpTo = (id: string) => {
    onSelect(id);
    requestAnimationFrame(() => {
      document
        .querySelector(`[data-purchase-row="${id}"]`)
        ?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    });
  };

  /**
   * Seat the two halves of a suspected duplicate next to each other.
   *
   * "Troligen samma kvitto som IMG_4083.jpg" is unanswerable if IMG_4083 is
   * thirty rows away — the whole judgement is a comparison, and the person had
   * to scroll off and hunt for it (Carl, 2026-09-03). Stable otherwise: a row
   * only ever moves to sit beside its own partner.
   */
  const seatPairsTogether = (list: PurchaseRow[]): PurchaseRow[] => {
    const out: PurchaseRow[] = [];
    const placed = new Set<string>();
    for (const row of list) {
      if (placed.has(row.id)) continue;
      out.push(row);
      placed.add(row.id);
      if (!row.pairKey) continue;
      for (const other of list) {
        if (other.id === row.id || placed.has(other.id)) continue;
        if (other.pairKey === row.pairKey) {
          out.push(other);
          placed.add(other.id);
        }
      }
    }
    return out;
  };

  const groups = useMemo(() => {
    const look = seatPairsTogether(rows.filter((r) => r.needsLook));
    const fine = seatPairsTogether(rows.filter((r) => !r.needsLook));
    return [
      {
        key: 'look',
        label: t('importReview.purchases.groupNeedsLook', 'Behöver din blick'),
        hint: t('importReview.purchases.groupNeedsLookHint', 'varning eller dubblett'),
        rows: look,
      },
      {
        key: 'fine',
        label: t('importReview.purchases.groupFine', 'Ser bra ut'),
        hint: '',
        rows: fine,
      },
    ].filter((g) => g.rows.length > 0);
  }, [rows, t]);

  /**
   * "Ser bra ut" folds to one line: N receipts, their sum, who they are from.
   * Forty clean rows under five questions buried the questions; the clean
   * ones need a glance, not a scroll (2D.3). A row selected from elsewhere —
   * a duplicate's partner — opens the group so it is never hidden.
   */
  const [fineOpen, setFineOpen] = useState(false);
  const fineHasSelected = !!selectedId && rows.some((r) => r.id === selectedId && !r.needsLook);

  if (rows.length === 0) {
    return (
      <p className="p-6 text-center text-xs text-muted-foreground">
        {t('importReview.purchases.emptyFiltered', 'Inga inköp matchar det du filtrerat på.')}
      </p>
    );
  }

  return (
    <div>
      {groups.map((group) => (
        <div key={group.key}>
          <div className="sticky top-0 z-10 flex items-baseline gap-2 border-b bg-muted/70 px-3.5 py-1.5 backdrop-blur">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {group.label}
            </span>
            <span className="font-mono text-[11px] text-muted-foreground">{group.rows.length}</span>
            {group.hint && (
              <span className="truncate text-[11px] text-muted-foreground">· {group.hint}</span>
            )}
          </div>
          {group.key === 'fine' && !fineOpen && !fineHasSelected ? (
            <FineSummary rows={group.rows} onOpen={() => setFineOpen(true)} />
          ) : group.rows.map((row) => (
            <PurchaseRowView
              key={row.id}
              row={row}
              allRows={rows}
              session={session}
              selected={selectedId === row.id}
              linked={linkedIds.has(row.id)}
              onSelect={() => onSelect(row.id)}
              onShowImage={() => onShowImage(row.id)}
              onToggle={() => onToggle(row.id, !row.kept)}
              onRoom={(value) => onRoom(row.id, value)}
              onField={(field, value) => onField(row.id, field, value)}
              onCreateRoom={(name) => onCreateRoom(row.id, name)}
              onMerge={onMerge}
              onAcknowledge={(ack) => onAcknowledge(row.id, ack)}
              onBookAsAta={(ata) => onBookAsAta(row.id, ata)}
              onDismissAta={() => onDismissAta(row.id)}
              ataSuggestion={ataSuggestions.get(row.id) ?? null}
              onReread={() => onReread(row.id)}
              onSaveAsDocument={(type) => onSaveAsDocument(row.id, type)}
              rereading={rereading.has(row.id)}
              onJumpTo={jumpTo}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

function FineSummary({ rows, onOpen }: { rows: PurchaseRow[]; onOpen: () => void }) {
  const { t, i18n } = useTranslation();
  const kept = rows.filter((r) => r.kept);
  const sum = kept.reduce((s, r) => s + r.total, 0);
  const vendors = [...new Set(rows.map((r) => r.vendor))];
  const named = vendors.slice(0, 3).join(', ') + (vendors.length > 3 ? ` +${vendors.length - 3}` : '');
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full items-baseline gap-2 border-b px-3.5 py-2.5 text-left text-xs hover:bg-muted/40"
    >
      <span className="min-w-0 flex-1 truncate">
        <span className="font-medium">
          {t('importReview.purchases.fineSummary', '{{count}} inköp utan fråga', { count: rows.length })}
        </span>
        <span className="text-muted-foreground"> · {named}</span>
      </span>
      <span className="shrink-0 font-mono tabular-nums">{kr(sum, i18n.language)}</span>
      <span className="shrink-0 text-primary">{t('importReview.purchases.showAll', 'Visa alla')}</span>
    </button>
  );
}

function PurchaseRowView({
  row,
  allRows,
  session,
  selected,
  linked,
  onSelect,
  onShowImage,
  onToggle,
  onRoom,
  onField,
  onCreateRoom,
  onMerge,
  onAcknowledge,
  onBookAsAta,
  onDismissAta,
  ataSuggestion,
  onReread,
  onSaveAsDocument,
  rereading,
  onJumpTo,
}: {
  row: PurchaseRow;
  /** Every row in the batch — the pool "Slå ihop med…" chooses a partner from. */
  allRows: PurchaseRow[];
  session: ImportSession;
  selected: boolean;
  linked: boolean;
  onSelect: () => void;
  onShowImage: () => void;
  onToggle: () => void;
  onRoom: (value: string) => void;
  onField: (field: PurchaseField, value: string) => void;
  onCreateRoom: (name: string) => void;
  onMerge: (fromId: string, intoId: string) => void;
  onAcknowledge: (ack: boolean) => void;
  onBookAsAta: (ata: boolean) => void;
  onDismissAta: () => void;
  ataSuggestion: AtaSuggestion | null;
  onReread: () => void;
  onSaveAsDocument: (type: DocumentType | null) => void;
  rereading: boolean;
  onJumpTo: (id: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const off = !row.kept;
  /**
   * Rows that could be another sheet of this one.
   *
   * Everything except this row, rows already merged away, and the partner the
   * one-click button above already handles — offering it twice would give the
   * same action two different names.
   */
  const mergeCandidates = allRows.filter(
    (r) => r.id !== row.id && !r.savedAsDocument && r.id !== row.pairOfId
  );
  const question = purchaseQuestion(row, ataSuggestion);
  // The flag a question is about becomes the question's label, not a second
  // line saying the same thing above it.
  const showDupFlag = (row.duplicateOfExisting || !!row.pairOf) && question?.kind !== 'pair' && question?.kind !== 'existing';
  const questionIssue =
    question?.kind === 'issue' ? question.issue.code : question?.kind === 'net' ? 'total_looks_net' : null;
  const flagIssues = row.issues.filter((i) => i.code !== questionIssue);
  const handlers: PurchaseRowHandlers = {
    onToggle,
    onField: (field, value) => onField(field, value),
    onMerge,
    onAcknowledge,
    onBookAsAta,
    onDismissAta,
    onReread,
    onSaveAsDocument,
    onShowImage,
  };

  /**
   * One line per thing the arithmetic could not reconcile, each naming the
   * FIELD to look at. "Check this row" is useless at fifty rows; "the VAT is
   * 19 %, not 25 %" sends the eye straight to the number (Carl, 2026-09-02).
   */
  const issueText = (issue: (typeof row.issues)[number]): string => {
    const d = issue.detail ?? {};
    switch (issue.code) {
      case 'line_sum_mismatch':
        return t('importReview.issues.lineSum', 'Raderna summerar till {{sum}} kr — inte till {{total}} kr', d);
      case 'printed_total_differs':
        return t('importReview.issues.printedTotal', 'Kvittot visar {{printed}} men tolken skrev {{parsed}}', d);
      case 'vat_rate_off':
        return t('importReview.issues.vatRate', 'Momsen blir {{rate}} % — förväntat {{expected}} %', d);
      case 'total_looks_net':
        return t('importReview.issues.totalLooksNet', 'Beloppet ser ut att vara exkl. moms — inkl. moms blir {{gross}} kr', d);
      case 'vat_exceeds_total':
        return t('importReview.issues.vatOverTotal', 'Momsen är större än totalbeloppet');
      case 'missing_total':
        return t('importReview.issues.missingTotal', 'Inget totalbelopp lästes');
      case 'missing_vendor':
        return t('importReview.issues.missingVendor', 'Ingen leverantör lästes');
      case 'missing_date':
        return t('importReview.issues.missingDate', 'Inget datum lästes');
      case 'date_in_future':
        return t('importReview.issues.dateFuture', 'Datumet ligger i framtiden');
      case 'date_implausible':
        return t('importReview.issues.dateOdd', 'Datumet ser orimligt ut');
      case 'invoice_number_on_receipt':
        return t('importReview.issues.invoiceNoOnReceipt', 'Ett kvitto med fakturanummer — är det en faktura?');
      case 'low_confidence':
        return t('importReview.issues.lowConfidence', 'Dokumentet var svårläst ({{confidence}} % säkerhet)', d);
      default:
        return '';
    }
  };

  return (
    <div
      onClick={onSelect}
      data-purchase-row={row.id}
      className={cn(
        'cursor-pointer border-b px-3 py-2.5 transition-colors',
        selected ? 'bg-primary/5 shadow-[inset_3px_0_0_hsl(var(--primary))]' : 'hover:bg-muted/40',
        linked && !selected && 'outline outline-[1.5px] -outline-offset-[3px] outline-dashed outline-primary/50',
        off && 'opacity-50'
      )}
    >
      <div className="flex items-start gap-2.5">
        <input
          type="checkbox"
          className="mt-1 shrink-0"
          checked={row.kept}
          onClick={(e) => e.stopPropagation()}
          onChange={onToggle}
          aria-label={t('importReview.purchases.keep', 'Ta med')}
        />
        <ReceiptThumb row={row} onOpen={onShowImage} />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2.5">
            <EditableValue
              value={row.vendor}
              display={row.vendor}
              label={t('importReview.purchases.fieldVendor', 'Leverantör')}
              onSave={(v) => onField('vendorName', v)}
              className={cn('min-w-0 flex-1 truncate text-sm font-semibold', off && 'line-through')}
                armed={selected}
                onArm={onSelect}
            />
            <EditableValue
              value={String(row.total)}
              display={kr(row.total, i18n.language)}
              label={t('importReview.purchases.fieldTotal', 'Belopp')}
              mono
              onSave={(v) => onField('total', v)}
              className={cn(
                'shrink-0 text-[13px] tabular-nums',
                off ? 'text-muted-foreground line-through' : 'text-foreground'
              )}
                armed={selected}
                onArm={onSelect}
            />
            <PurchaseRowMenu
              row={row}
              mergeCandidates={mergeCandidates}
              rereading={rereading}
              handlers={handlers}
            />
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            {/* Every field the person might have to correct, visible without
                opening anything — and each one edits where it stands. */}
            <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 text-[11px] text-muted-foreground">
              <EditableValue
                value={row.date ?? ''}
                display={fmtDate(row.date, i18n.language)}
                label={t('importReview.purchases.fieldDate', 'Datum')}
                type="date"
                mono
                onSave={(v) => onField('documentDate', v)}
                armed={selected}
                onArm={onSelect}
              />
              <span aria-hidden>·</span>
              <span className="whitespace-nowrap">
                {t('importReview.purchases.vat', 'Moms')}{' '}
                <EditableValue
                  value={row.vatAmount != null ? String(row.vatAmount) : ''}
                  display={row.vatAmount != null ? kr(row.vatAmount, i18n.language) : ''}
                  label={t('importReview.purchases.vat', 'Moms')}
                  mono
                  onSave={(v) => onField('vatAmount', v)}
                armed={selected}
                onArm={onSelect}
                />
              </span>
              <span aria-hidden>·</span>
              <span className="whitespace-nowrap">
                {t('importReview.purchases.docNo', 'Faktura-/kvittonr')}{' '}
                <EditableValue
                  value={row.invoiceNumber ?? ''}
                  display={row.invoiceNumber ?? ''}
                  label={t('importReview.purchases.docNo', 'Faktura-/kvittonr')}
                  mono
                  onSave={(v) => onField('invoiceNumber', v)}
                armed={selected}
                onArm={onSelect}
                />
              </span>
              {row.lineCount > 0 && (
                <>
                  <span aria-hidden>·</span>
                  <span className="whitespace-nowrap">
                    {t('importReview.purchases.lines', '{{count}} rader', { count: row.lineCount })}
                  </span>
                </>
              )}
              {/* The file it was read from. Without it, a row that disagrees
                  with the image beside it is unexplainable: you cannot tell a
                  misread document from a mispaired one (Carl, 2026-09-02). */}
              {row.sourceFile && (
                <>
                  <span aria-hidden>·</span>
                  <span className="truncate font-mono" title={row.sourceFile}>
                    {row.sourceFile}
                  </span>
                </>
              )}
            </span>
            <span onClick={(e) => e.stopPropagation()}>
              <RoomPicker
                rooms={session.existingRooms}
                value={row.roomId}
                pendingName={row.roomName}
                onPick={onRoom}
                onCreate={onCreateRoom}
              />
            </span>
          </div>

          {row.pageCount > 1 && (
            <div className="mt-1.5">
              <Flag tone="ok" icon={Layers}>
                {t('importReview.purchases.pages', '{{count}} sidor', { count: row.pageCount })}
              </Flag>
            </div>
          )}

          {/* Not a cost, but not thrown away either — say which, on the row. */}
          {row.savedAsDocument && (
            <div className="mt-1.5 flex items-center gap-2">
              <Flag tone="ok" icon={FileText}>
                {t('importReview.purchases.savedAsDocument', 'Sparas som dokument')}
              </Flag>
              <span className="min-w-0 flex-1 truncate text-[11px] text-muted-foreground">
                {t('importReview.purchases.savedAsDocumentBody', 'Filen läggs i {{folder}} — ingen kostnad bokförs', {
                  folder: t(
                    documentTypeLabel(row.savedAsDocument).key,
                    documentTypeLabel(row.savedAsDocument).fallback
                  ),
                })}
              </span>
            </div>
          )}

          {(flagIssues.length > 0 || showDupFlag) && (
            <div className="mt-1.5 space-y-1">
              {showDupFlag && (
                <div className="flex items-center gap-2">
                  <Flag tone="dup" icon={Copy}>
                    {row.duplicateOfExisting
                      ? t('importReview.purchases.dupExisting', 'Redan bokförd')
                      : t('importReview.purchases.pair', 'Trolig dubblett')}
                  </Flag>
                  <span className="min-w-0 flex-1 truncate text-[11px] text-muted-foreground">
                    {row.duplicateOfExisting ? (
                      t('importReview.purchases.dupExistingBody', 'Finns redan i projektet')
                    ) : (
                      <>
                        {t('importReview.purchases.pairBodyPrefix', 'Troligen samma kvitto som')}{' '}
                        {/* The named file is the answer to the question the flag
                            asks, so it has to be reachable from the question. */}
                        <button
                          type="button"
                          className="font-mono underline decoration-dotted underline-offset-2 hover:text-foreground"
                          onClick={(e) => {
                            e.stopPropagation();
                            onJumpTo(row.pairOfId!);
                          }}
                        >
                          {row.pairOf}
                        </button>
                      </>
                    )}
                  </span>
                </div>
              )}
              {flagIssues.map((issue) => (
                <div key={issue.code} className="flex items-center gap-2">
                  <Flag tone={issue.level === 'blocking' ? 'dup' : 'warn'} icon={AlertTriangle}>
                    {t(`importReview.issues.field.${issue.field}`, issue.field)}
                  </Flag>
                  <span className="min-w-0 flex-1 truncate text-[11px] text-muted-foreground">
                    {issueText(issue)}
                  </span>
                </div>
              ))}
            </div>
          )}

          {row.bookAsAta && row.kept && !row.savedAsDocument && (
            <div className="mt-1.5">
              <Flag tone="ok" icon={Split}>
                {t('importReview.purchases.ataOn', 'ÄTA — utanför budget')}
              </Flag>
            </div>
          )}

          {question && (
            <PurchaseQuestionBox
              question={question}
              issueText={issueText}
              fieldLabel={
                question.kind === 'issue'
                  ? t(`importReview.issues.field.${question.issue.field}`, question.issue.field)
                  : question.kind === 'net'
                    ? t('importReview.issues.field.total', 'Belopp')
                    : null
              }
              onJumpTo={onJumpTo}
              row={row}
              rereading={rereading}
              handlers={handlers}
            />
          )}

        </div>
      </div>
    </div>
  );
}

/** Search + filter chips + bulk menu — the toolbar that flips with this tab. */
export function PurchaseToolbar({
  query,
  onQuery,
  filter,
  onFilter,
  counts,
  shownCount,
  onBulk,
  onCompareWithFile,
}: {
  query: string;
  onQuery: (q: string) => void;
  filter: PurchaseFilter;
  onFilter: (f: PurchaseFilter) => void;
  counts: Record<PurchaseFilter, number>;
  shownCount: number;
  onBulk: (keep: boolean) => void;
  /** Second opinion — offered from ~20 rows, where a typo-level misread hides. */
  onCompareWithFile?: () => void;
}) {
  const { t } = useTranslation();
  const allChips: Array<{ id: PurchaseFilter; label: string }> = [
    { id: 'all', label: t('importReview.purchases.filterAll', 'Alla') },
    { id: 'needsLook', label: t('importReview.purchases.filterNeedsLook', 'Behöver blick') },
    { id: 'noRoom', label: t('importReview.purchases.filterNoRoom', 'Utan rum') },
    { id: 'dropped', label: t('importReview.purchases.filterDropped', 'Urbockade') },
  ];

  /**
   * Only chips that would actually change what is on screen.
   *
   * A fresh batch showed "Alla 39 · Behöver blick 14 · Utan rum 39 ·
   * Urbockade 0" — two of the four are noise the person still has to read past
   * every time (Carl, 2026-09-04). A chip whose count is 0 filters to an empty
   * list, and one whose count equals the total filters nothing away; neither
   * is a choice. `all` always stays, and so does whatever is selected, so the
   * row cannot drop the way out from under the person who clicked it.
   */
  const chips = allChips.filter(
    ({ id }) =>
      id === 'all' ||
      id === filter ||
      (counts[id] > 0 && counts[id] < counts.all)
  );

  return (
    <>
      <div className="relative min-w-[150px] flex-1">
        <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder={t('importReview.purchases.search', 'Sök leverantör eller fil')}
          className="h-7 pl-7 text-xs"
        />
      </div>
      {chips.map((chip) => (
        <button
          key={chip.id}
          type="button"
          onClick={() => onFilter(chip.id)}
          className={cn(
            'flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors',
            filter === chip.id
              ? 'border-primary bg-primary text-primary-foreground'
              : 'bg-background hover:bg-muted'
          )}
        >
          {chip.id === 'needsLook' && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />}
          {chip.label}
          <span className="font-mono text-[11px] tabular-nums opacity-70">{counts[chip.id]}</span>
        </button>
      ))}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" className="ml-auto h-7 text-xs">
            {/* Always names the ACTIVE filter's count, so a bulk action can
                never quietly touch rows that are scrolled out of view. */}
            {t('importReview.purchases.bulk', 'Åtgärda de {{count}} som visas', { count: shownCount })}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => onBulk(true)}>
            {t('importReview.purchases.bulkKeep', 'Bocka i alla')}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onBulk(false)}>
            {t('importReview.purchases.bulkDrop', 'Bocka ur alla')}
          </DropdownMenuItem>
          {onCompareWithFile && (
            <DropdownMenuItem onSelect={onCompareWithFile}>
              {t('secondOpinion.open', 'Jämför med en fil')}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {/* The offer stays visible as one line rather than a banner across the
          page: useful at fifty receipts, noise above the questions. */}
      {onCompareWithFile && (
        <button
          type="button"
          onClick={onCompareWithFile}
          className="basis-full text-left text-[11px] text-muted-foreground hover:text-foreground"
        >
          {t('secondOpinion.offerShort', 'Många kvitton — dubbelkolla mot en annan tolkning?')}{' '}
          <span className="text-primary">{t('secondOpinion.open', 'Jämför med en fil')} →</span>
        </button>
      )}
    </>
  );
}
