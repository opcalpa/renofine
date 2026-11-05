/**
 * The values a Renaida proposal writes, as fields the user can change before
 * confirming ("80 %", not the 100 % Renaida heard). Only plain values are
 * editable; changing what KIND of change it is belongs in the app itself.
 */
import { useTranslation } from "react-i18next";
import type { ProposalAction } from "@/services/agent/types";
import type { ValueEdit } from "@/services/agent/valueEdit";

interface Props {
  action: ProposalAction;
  edit: ValueEdit | undefined;
  disabled?: boolean;
  onChange: (edit: ValueEdit) => void;
}

const field = "rounded border border-border bg-background px-2 py-2 text-sm md:py-1 md:text-xs";

export function ProposalValueEditor({ action, edit = {}, disabled, onChange }: Props) {
  const { t } = useTranslation();
  const set = (patch: ValueEdit) => onChange({ ...edit, ...patch });
  const num = (raw: string) => (raw.trim() === "" ? undefined : Number(raw.replace(",", ".")));
  const label = (key: string, fallback: string, input: React.ReactNode, grow = false) => (
    <label className={`flex flex-col gap-0.5 text-[11px] text-muted-foreground ${grow ? "min-w-0 flex-1" : ""}`}>
      {t(`helpBot.agent.${key}`, fallback)}
      {input}
    </label>
  );

  switch (action.type) {
    case "set_progress":
      return (
        <div className="mt-1 flex gap-2" data-testid="proposal-value-editor">
          {label("fieldProgress", "Klart (%)", (
            <input type="number" inputMode="numeric" min={0} max={100} disabled={disabled} className={`${field} w-20`}
              value={edit.progress ?? action.progress} onChange={(e) => set({ progress: num(e.target.value) })} />
          ))}
        </div>
      );
    case "log_time":
      return (
        <div className="mt-1 flex gap-2" data-testid="proposal-value-editor">
          {label("fieldHours", "Timmar", (
            <input type="number" inputMode="decimal" min={0} step={0.5} disabled={disabled} className={`${field} w-20`}
              value={edit.hours ?? action.hours} onChange={(e) => set({ hours: num(e.target.value) })} />
          ))}
        </div>
      );
    case "create_purchase":
      return (
        <div className="mt-1 flex flex-wrap gap-2" data-testid="proposal-value-editor">
          {label("fieldItem", "Vad", (
            <input type="text" disabled={disabled} className={`${field} w-full`}
              value={edit.item ?? action.item} onChange={(e) => set({ item: e.target.value })} />
          ), true)}
          {label("fieldQuantity", "Antal", (
            <input type="number" inputMode="decimal" min={0} disabled={disabled} className={`${field} w-20`}
              value={edit.quantity === undefined ? action.quantity ?? "" : edit.quantity ?? ""}
              onChange={(e) => set({ quantity: num(e.target.value) ?? null })} />
          ))}
          {label("fieldUnit", "Enhet", (
            <input type="text" disabled={disabled} className={`${field} w-20`} placeholder="st"
              value={edit.unit ?? action.unit ?? ""} onChange={(e) => set({ unit: e.target.value })} />
          ))}
        </div>
      );
    case "create_task":
      return (
        <div className="mt-1 flex" data-testid="proposal-value-editor">
          {label("fieldTitle", "Namn på arbetet", (
            <input type="text" disabled={disabled} className={`${field} w-full`}
              value={edit.title ?? action.title} onChange={(e) => set({ title: e.target.value })} />
          ), true)}
        </div>
      );
    case "add_note":
      return (
        <div className="mt-1 flex" data-testid="proposal-value-editor">
          {label("fieldText", "Anteckning", (
            <textarea rows={2} disabled={disabled} className={`${field} w-full resize-y`}
              value={edit.text ?? action.text} onChange={(e) => set({ text: e.target.value })} />
          ), true)}
        </div>
      );
    default:
      return null;
  }
}
