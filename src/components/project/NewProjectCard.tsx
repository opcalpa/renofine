/**
 * "Nytt projekt" as a card, not a conversation (docs/beslut-fable-2026-11-01.md § 1). People start a
 * project with where, what in a line, and what they already have: the customer's mail, the photos from
 * the site visit, the broker's plan. So the card asks for exactly that, all of it optional:
 *
 * - the drop area first and largest (files, a folder, the camera on a phone); Renaida reads it, and
 *   what she understood shows up in the boxes below as the receipt of the document,
 * - Var (address), Vad (free text or points, voice works), Vem (customer, professionals only),
 * - Mer, folded: the budget.
 *
 * Skapa opens the project. The chat is still there for whoever wants it, one link away.
 */
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Camera, Check, ChevronDown, FolderOpen, Info, Loader2, MessageSquare, Sparkles, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DictationTextarea } from '@/components/shared/DictationTextarea';
import { cn } from '@/lib/utils';

export interface NewProjectValues {
  address: string;
  what: string;
  customer: string;
  budget: string;
}

interface Props {
  values: NewProjectValues;
  onChange: (values: NewProjectValues) => void;
  isContractor: boolean;
  isGuest: boolean;
  /** Reading files, reading the text, or creating: the card waits. */
  busy: boolean;
  /** "Läser 3 av 7 filer…" while files are read. */
  progress?: string | null;
  /** What Renaida has understood so far (from the files): the receipt under the boxes. */
  understood: { rooms: string[]; tasks: string[] };
  /** What Renaida said about the files just read ("Jag läste 1 fil …", "Hittade inget …"): never silence (blind review 1 nov). */
  note?: string | null;
  onFiles: (files: File[]) => void;
  onDrop: (e: React.DragEvent) => void;
  onCreate: () => void;
  onChat: () => void;
  /**
   * A guest's dropped files are kept only with an account (PLG-domen 1 nov): asked once, here, in the moment
   * it has an answer. `email` is set once they are a user and the files follow the project.
   */
  keep?: { files: number; email: string | null; onKeep: (email: string) => Promise<'saved' | 'taken-link' | 'taken' | 'failed'> };
}

export function NewProjectCard({ values, onChange, isContractor, isGuest, busy, progress, understood, note, onFiles, onDrop, onCreate, onChat, keep }: Props) {
  const { t } = useTranslation();
  const [drag, setDrag] = useState(false);
  const [more, setMore] = useState(!!values.budget);
  const files = useRef<HTMLInputElement>(null);
  const folder = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const set = (k: keyof NewProjectValues) => (v: string) => onChange({ ...values, [k]: v });
  const picked = (list: FileList | null) => {
    if (list?.length) onFiles(Array.from(list));
  };
  const read = understood.rooms.length + understood.tasks.length > 0;
  // A guest with files is asked for the address in the step where she wants them kept: Skapa itself
  // (atlas 17 nov, Carl: an account is made at the logical step, never before). Without it they are lost.
  const asking = !!keep && !keep.email && keep.files > 0;
  const [email, setEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [answer, setAnswer] = useState<'taken-link' | 'taken' | 'failed' | null>(null);
  const [createWhenUser, setCreateWhenUser] = useState(false);
  // The project is created once she is a user, so the files follow it instead of a guest's local copy.
  useEffect(() => {
    if (createWhenUser && keep?.email && !isGuest) {
      setCreateWhenUser(false);
      onCreate();
    }
  }, [createWhenUser, keep?.email, isGuest, onCreate]);
  const saveAndCreate = async () => {
    if (!keep || !email.trim() || saving) return;
    setSaving(true);
    const result = await keep.onKeep(email.trim());
    setSaving(false);
    setAnswer(result === 'saved' ? null : result);
    if (result === 'saved') setCreateWhenUser(true);
  };
  const waiting = busy || saving || createWhenUser;

  return (
    <div className="space-y-4" data-testid="new-project-card">
      <p className="flex items-start gap-2 text-sm text-gray-700">
        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <span className="flex-1">{t('newProject.lead', 'Har du något redan? Släpp det här, så läser jag. Annars berätta nedan.')}</span>
        {/* How it works lives behind ⓘ, not as three standing lines (ux-rond 13 nov, husregel 16). */}
        <span
          className="shrink-0 text-gray-400 hover:text-gray-600"
          title={`${t('newProject.dropCost', 'Renaida läser texten i filerna och fyller i rutorna nedan. Du ser vad hon fick ut innan något skapas.')} ${t('newProject.whatWhen', 'Renaida gör rum och arbeten av texten medan du skriver.')} ${t('newProject.createHint', 'Allt går att fylla i och ändra senare.')}`}
          aria-label={t('newProject.howItWorks', 'Så fungerar det')}
          data-testid="new-project-info"
        >
          <Info className="h-4 w-4" />
        </span>
      </p>

      <div
        className={cn(
          'flex flex-col items-center gap-2 rounded-lg border border-dashed px-4 py-6 text-center transition-colors',
          drag ? 'border-primary bg-primary/5' : 'border-gray-300 bg-white'
        )}
        onDragOver={(e) => {
          e.preventDefault();
          if (!busy) setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          setDrag(false);
          onDrop(e);
        }}
        data-testid="new-project-drop"
      >
        {busy && progress ? (
          <p className="flex items-center gap-2 text-sm text-gray-600">
            <Loader2 className="h-4 w-4 animate-spin" /> {progress}
          </p>
        ) : (
          <>
            <Upload className="h-5 w-5 text-gray-400" />
            <p className="text-sm text-gray-700">
              {isContractor
                ? t('newProject.dropWhat', 'Mejlet från kunden, offerter, ritningar, foton, en hel mapp')
                : t('newProject.dropWhatHome', 'Planritningen, offerter, foton, en hel mapp')}
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => files.current?.click()} data-testid="new-project-pick-files">
                {t('newProject.pickFiles', 'Välj filer')}
              </Button>
              <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => folder.current?.click()} className="hidden md:inline-flex">
                <FolderOpen className="mr-1 h-3.5 w-3.5" />
                {t('newProject.pickFolder', 'Välj mapp')}
              </Button>
              <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => camera.current?.click()} className="md:hidden">
                <Camera className="mr-1 h-3.5 w-3.5" />
                {t('newProject.camera', 'Fota')}
              </Button>
            </div>
          </>
        )}
        <input ref={files} type="file" multiple className="hidden" onChange={(e) => (picked(e.target.files), (e.target.value = ''))} />
        <input
          ref={folder}
          type="file"
          multiple
          className="hidden"
          {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
          onChange={(e) => (picked(e.target.files), (e.target.value = ''))}
        />
        <input ref={camera} type="file" accept="image/*" capture="environment" multiple className="hidden" onChange={(e) => (picked(e.target.files), (e.target.value = ''))} />
      </div>

      {note && !busy && (
        <p className="flex items-start gap-2 rounded-md bg-muted/40 px-3 py-2 text-xs text-gray-700" data-testid="new-project-note">
          <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
          <span className="whitespace-pre-line">{note}</span>
        </p>
      )}
      {read && (
        <div className="rounded-md bg-muted/40 px-3 py-2 text-xs text-gray-700" data-testid="new-project-understood">
          <span className="font-medium">{t('newProject.understood', 'Renaida fick ut:')}</span>{' '}
          {[...understood.rooms, ...understood.tasks].slice(0, 10).join(' · ')}
          {understood.rooms.length + understood.tasks.length > 10 && ' …'}
        </div>
      )}

      {keep && (
        <KeepFiles
          keep={keep}
          email={email}
          onEmail={setEmail}
          answer={answer}
          disabled={waiting}
          onSubmit={() => void saveAndCreate()}
        />
      )}

      <div className="space-y-3">
        <label className="block space-y-1">
          <span className="text-xs font-medium text-gray-600">{t('newProject.where', 'Var')}</span>
          <Input
            value={values.address}
            onChange={(e) => set('address')(e.target.value)}
            placeholder={t('newProject.wherePh', 'Adressen, t.ex. Odengatan 45, Stockholm')}
            disabled={busy}
            data-testid="new-project-address"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-medium text-gray-600">{t('newProject.what', 'Vad')}</span>
          <DictationTextarea
            hideVoice={isGuest}
            minHeightClass="min-h-[84px]"
            value={values.what}
            onChange={set('what')}
            disabled={busy}
            placeholder={t('newProject.whatPh', 'Med egna ord eller i punkter: nytt kök, flytta diskhon, måla väggarna')}
          />
        </label>
        {isContractor && (
          <label className="block space-y-1">
            <span className="text-xs font-medium text-gray-600">{t('newProject.who', 'Vem är kunden')}</span>
            <Input
              value={values.customer}
              onChange={(e) => set('customer')(e.target.value)}
              placeholder={t('newProject.whoPh', 'Namn, t.ex. Anna Andersson')}
              disabled={busy}
              data-testid="new-project-customer"
            />
          </label>
        )}
        <button type="button" className="flex items-center gap-1 text-xs font-medium text-gray-600 hover:text-gray-900" onClick={() => setMore((m) => !m)} data-testid="new-project-more">
          <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', more && 'rotate-180')} />
          {t('newProject.more', 'Mer: budget')}
        </button>
        {more && (
          <label className="block space-y-1">
            <span className="text-xs font-medium text-gray-600">{t('newProject.budget', 'Budget, ungefär (kr)')}</span>
            <Input
              type="number"
              inputMode="numeric"
              value={values.budget}
              onChange={(e) => set('budget')(e.target.value)}
              placeholder={t('newProject.budgetPh', 't.ex. 250 000')}
              disabled={busy}
              className="max-w-[12rem]"
              data-testid="new-project-budget"
            />
          </label>
        )}
      </div>

      {/* Pinned to the card's bottom edge: at 900 px the button showed only as an edge (ux-rond 13 nov). */}
      <div className="sticky bottom-0 -mb-1 flex flex-wrap items-center gap-3 border-t bg-card pb-1 pt-4">
        {asking ? (
          <>
            <Button onClick={() => void saveAndCreate()} disabled={waiting || !email.trim()} data-testid="new-project-create">
              {waiting && !progress ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
              {t('newProject.createKeep', 'Spara och skapa projektet')}
            </Button>
            <button type="button" className="text-xs text-gray-600 underline-offset-2 hover:underline" onClick={onCreate} disabled={waiting} data-testid="new-project-create-without">
              {t('newProject.createWithout', 'Skapa utan filerna')}
            </button>
          </>
        ) : (
          <Button onClick={onCreate} disabled={waiting} data-testid="new-project-create">
            {waiting && !progress ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
            {t('newProject.create', 'Skapa projektet')}
          </Button>
        )}
        <button type="button" className="ml-auto flex items-center gap-1 text-xs text-gray-600 underline-offset-2 hover:underline" onClick={onChat} disabled={busy} data-testid="new-project-chat">
          <MessageSquare className="h-3.5 w-3.5" />
          {t('newProject.chat', 'Hellre prata med Renaida, en fråga i taget')}
        </button>
      </div>
    </div>
  );
}

function KeepFiles({
  keep,
  email,
  onEmail,
  answer,
  disabled,
  onSubmit,
}: {
  keep: NonNullable<Props['keep']>;
  email: string;
  onEmail: (email: string) => void;
  answer: 'taken-link' | 'taken' | 'failed' | null;
  disabled: boolean;
  onSubmit: () => void;
}) {
  const { t } = useTranslation();
  if (keep.email) {
    return (
      <p className="flex items-start gap-2 rounded-md border border-primary/20 px-3 py-2 text-xs text-gray-700" data-testid="new-project-kept">
        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
        {t('newProject.kept', 'Filerna sparas när du skapar projektet. Länken tillbaka kommer till {{email}}.', { email: keep.email })}
      </p>
    );
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
      className="space-y-2 rounded-md border px-3 py-2.5"
      data-testid="new-project-keep"
    >
      <p className="text-xs text-gray-700">
        {t('newProject.keepAsk', { count: keep.files, defaultValue: 'Dina {{count}} filer sparas bara med ett konto. Mejl räcker, inget lösenord.' })}
      </p>
      <Input
        type="email"
        autoComplete="email"
        value={email}
        onChange={(e) => onEmail(e.target.value)}
        placeholder={t('newProject.keepEmailPh', 'din@mejl.se')}
        disabled={disabled}
        className="h-9 text-sm"
        data-testid="new-project-keep-email"
      />
      {answer && (
        <p className="text-xs text-gray-600" data-testid="new-project-keep-answer">
          {answer === 'taken-link'
            ? t('newProject.keepTakenLink', 'Den adressen har redan ett konto. Vi har mejlat en inloggningslänk, öppna den och släpp filerna igen.')
            : answer === 'taken'
              ? t('newProject.keepTaken', 'Den adressen har redan ett konto. Logga in med den och släpp filerna igen.')
              : t('newProject.keepFailed', 'Det gick inte att spara just nu. Projektet går ändå att skapa, utan filerna.')}
        </p>
      )}
    </form>
  );
}
