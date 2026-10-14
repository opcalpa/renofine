/**
 * The import confirmation's list: everything found, grouped like the sheets.
 * The frame of the home is listed without ticks (it always goes in);
 * furnishings carry a tick each, ticked by default (Carl 2026-10-14).
 * Rows come from the register in importFindings.ts; nothing here knows a kind.
 */
import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { FINDING_GROUPS, type ImportFinding } from './importFindings';

interface Props {
  findings: ImportFinding[];
  unticked: ReadonlySet<string>;
  onToggle: (id: string, included: boolean) => void;
  disabled?: boolean;
}

export const ImportFindingsList = ({ findings, unticked, onToggle, disabled }: Props) => {
  const { t } = useTranslation();
  return (
    <div className="space-y-3" data-testid="vector-import-findings">
      {FINDING_GROUPS.map((group) => {
        const rows = findings.filter((f) => f.group === group.id);
        if (!rows.length) return null;
        return (
          <section key={group.id}>
            <h3 className="mb-1 text-[11px] uppercase tracking-wide text-muted-foreground">{t(group.labelKey, group.label)}</h3>
            <ul className="divide-y border-y">
              {rows.map((f) => {
                const name = t(f.labelKey, f.label, f.params);
                const outcome = t(f.outcomeKey, f.outcome, f.params);
                const text = (
                  <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3">
                    <span className="text-sm">
                      {name}
                      {!f.presence && <span className="text-muted-foreground"> · {f.count}</span>}
                    </span>
                    <span className="text-xs text-muted-foreground">{outcome}</span>
                  </span>
                );
                return (
                  <li key={f.id} data-testid={`vector-import-finding-${f.id}`}>
                    {f.optional ? (
                      <label className="flex cursor-pointer items-center gap-2 py-1">
                        <Checkbox
                          className="shrink-0"
                          checked={!unticked.has(f.id)}
                          disabled={disabled}
                          onCheckedChange={(v) => onToggle(f.id, v === true)}
                        />
                        {text}
                      </label>
                    ) : (
                      <div className="flex items-center gap-2 py-1">
                        <Check className="h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.5} aria-hidden />
                        {text}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
};
