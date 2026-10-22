/**
 * Krockfrågan in the wall view's import (BACKLOG twin-drawings-accumulate): the
 * view draws the wall 3 800 long, the plan has it 3 500. Four answers, the one
 * chosen for the person marked and said why, and a line saying what the
 * answer will change before anything is laid in.
 */
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Input } from '@/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { answeredLength, lengthQuestionText, type LengthAnswer, type LengthQuestion } from '../editor/lengthConflict';

const mmText = (mm: number) => Math.round(mm).toLocaleString('sv-SE');

export function LengthChoice({
  question,
  answer,
  onAnswer,
  typed,
  onTyped,
}: {
  question: LengthQuestion;
  answer: LengthAnswer;
  onAnswer: (a: LengthAnswer) => void;
  typed: string;
  onTyped: (v: string) => void;
}) {
  const { t } = useTranslation();
  const words = lengthQuestionText(question);
  const becomes = answeredLength(question, answer, typed);
  const option = (value: LengthAnswer, label: string, extra?: ReactNode) => (
    <label className="flex min-h-7 items-center gap-2 text-sm">
      <RadioGroupItem value={value} data-testid={`elevation-length-${value}`} />
      <span>{label}</span>
      {value === question.preferred && (
        <span className="text-xs text-muted-foreground">{t('elevationImport.lengthPreferred', '(förvald)')}</span>
      )}
      {extra}
    </label>
  );
  return (
    <div className="space-y-2" data-testid="elevation-length-question">
      <p className="sr-only">{words.question}</p>
      <RadioGroup value={answer} onValueChange={(v) => onAnswer(v as LengthAnswer)} className="gap-1">
        {option('view', words.view)}
        {option('plan', words.plan)}
        {option(
          'type',
          words.type,
          answer === 'type' && (
            <span className="flex items-center gap-1">
              <Input
                autoFocus
                inputMode="numeric"
                value={typed}
                onChange={(e) => onTyped(e.target.value)}
                className="h-7 w-24 text-sm"
                aria-label={t('elevationImport.lengthTypeLabel', 'Väggens längd i mm')}
                data-testid="elevation-length-typed"
              />
              <span className="text-xs text-muted-foreground">mm</span>
            </span>
          ),
        )}
        {option('skip', words.skip)}
      </RadioGroup>
      {answer === question.preferred && <p className="text-xs text-muted-foreground">{words.why}</p>}
      {/* Kontroll på plats, avskalad: where to measure and what the two say, never a form (Carl 22 okt). */}
      <div className="rounded-md bg-gray-50 px-3 py-2 text-xs leading-snug text-gray-700" data-testid="elevation-length-check">
        <p>
          {t('elevationImport.checkYourself', 'Så kollar du själv: mät väggen från hörn till hörn vid golvet, utan list. Vyn säger {{view}}, planen {{plan}}: skiljer {{off}} mm.', {
            view: mmText(question.view),
            plan: mmText(question.plan),
            off: mmText(Math.abs(question.view - question.plan)),
          })}
        </p>
        {answer !== 'type' && (
          <button
            type="button"
            className="mt-1 font-medium text-gray-900 underline decoration-gray-300 underline-offset-2 hover:decoration-gray-900"
            onClick={() => {
              onTyped('');
              onAnswer('type');
            }}
            data-testid="elevation-length-measured"
          >
            {t('elevationImport.typeMeasured', 'Skriv in det jag mätte')}
          </button>
        )}
      </div>
      <p className="text-xs text-muted-foreground" data-testid="elevation-length-effect">
        {becomes !== null
          ? t('elevationImport.lengthWillChange', 'Väggen blir {{mm}} mm lång och rummen intill följer med. Skåpen läggs där väggvyn ritar dem.', { mm: mmText(becomes) })
          : `${t('elevationImport.lengthKeep', 'Väggen står kvar på {{mm}} mm.', { mm: mmText(question.plan) })}${
              question.view > question.plan ? ` ${t('elevationImport.lengthOverhang', 'Skåpen läggs där väggvyn ritar dem, så de kan sticka ut förbi väggens ände.')}` : ''
            }`}
      </p>
    </div>
  );
}
