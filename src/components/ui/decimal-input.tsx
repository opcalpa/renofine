import { forwardRef, useState, type ComponentPropsWithoutRef } from "react";
import { Input } from "@/components/ui/input";
import { appLocale } from "@/lib/appLocale";

/**
 * A number field that takes "2,2" as well as "2.2". `type="number"` drops the
 * comma before the code sees it in some browsers, so a Swedish 2,2 m became
 * 22 m (card nattprov-decimalkomma-i-rummatt). While typing the field shows
 * what was typed; otherwise the value in the app's own number format.
 */
export function parseDecimal(raw: string): number | null {
  const cleaned = raw.trim().replace(/\s/g, "").replace(",", ".");
  if (cleaned === "") return null;
  const v = Number(cleaned);
  return Number.isFinite(v) ? v : null;
}

type DecimalInputProps = Omit<ComponentPropsWithoutRef<typeof Input>, "type" | "value" | "onChange" | "step"> & {
  value: number | null | undefined;
  onValueChange: (value: number | undefined) => void;
  maxDigits?: number;
};

export const DecimalInput = forwardRef<HTMLInputElement, DecimalInputProps>(
  ({ value, onValueChange, maxDigits = 2, min, max, onFocus, onBlur, ...rest }, ref) => {
    const [draft, setDraft] = useState<string | null>(null);
    const formatted =
      value == null
        ? ""
        : value.toLocaleString(appLocale(), { maximumFractionDigits: maxDigits, useGrouping: false });

    return (
      <Input
        {...rest}
        ref={ref}
        type="text"
        inputMode="decimal"
        value={draft ?? formatted}
        onFocus={(e) => {
          setDraft(formatted);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setDraft(null);
          onBlur?.(e);
        }}
        onChange={(e) => {
          const raw = e.target.value;
          setDraft(raw);
          if (raw.trim() === "") {
            onValueChange(undefined);
            return;
          }
          const v = parseDecimal(raw);
          if (v === null) return;
          if ((min != null && v < Number(min)) || (max != null && v > Number(max))) return;
          onValueChange(v);
        }}
      />
    );
  },
);
DecimalInput.displayName = "DecimalInput";
