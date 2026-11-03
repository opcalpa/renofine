import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Loader2, MessageCircleQuestion, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { displayFileName } from "@/lib/fileDisplayName";
import type { DocumentIndexState } from "./hooks/useDocumentIndex";

/**
 * "Fråga dina projektdokument" in Filer (docs/rag-projektdokument-2026-11.md § 6).
 *
 * One row above the files: a question field, and on the right how many files can be
 * asked (click = which cannot, and why). The answer comes in one card under it, with
 * its sources as rows that open the PDF on the cited page. "Not in the documents" is a
 * real answer, shown in the same card.
 *
 * Not shown at all when there is nothing to ask (no file read yet and none being read):
 * a field you cannot use is a dead button.
 */

interface Citation {
  n: number;
  file_path: string;
  file_name: string;
  page: number;
  quote: string;
}

interface AskResult {
  found: boolean;
  answer: string;
  hint: string | null;
  citations: Citation[];
}

interface AskDocumentsPanelProps {
  projectId: string;
  index: DocumentIndexState;
  onOpenCitation: (filePath: string, page: number) => void;
}

export function AskDocumentsPanel({ projectId, index, onOpenCitation }: AskDocumentsPanelProps) {
  const { t, i18n } = useTranslation();
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [result, setResult] = useState<AskResult | null>(null);
  const [failed, setFailed] = useState(false);

  if (index.askable === 0 && index.reading === 0) return null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    if (!q || asking) return;
    setAsking(true);
    setFailed(false);
    setResult(null);
    const { data, error } = await supabase.functions.invoke("ask-documents", {
      body: { projectId, question: q, language: i18n.language?.slice(0, 2) || "sv" },
    });
    setAsking(false);
    if (error || !data || typeof data.found !== "boolean") {
      console.error("ask-documents failed:", error);
      setFailed(true);
      return;
    }
    setResult(data as AskResult);
  };

  const clear = () => {
    setResult(null);
    setFailed(false);
    setQuestion("");
  };

  return (
    <section className="space-y-2" data-testid="ask-documents">
      <form onSubmit={submit} className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <MessageCircleQuestion className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={t("files.ask.placeholder")}
            aria-label={t("files.ask.placeholder")}
            maxLength={500}
            className="h-9 pl-8"
          />
        </div>
        <Button type="submit" variant="outline" size="sm" className="h-9 shrink-0" disabled={!question.trim() || asking}>
          {asking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : t("files.ask.submit")}
        </Button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span>{asking ? t("files.ask.thinking", { count: index.askable }) : t("files.ask.footnote")}</span>
        <CoverageLine index={index} />
      </div>

      {failed && (
        <p className="border-t pt-2 text-sm text-muted-foreground">{t("files.ask.error")}</p>
      )}

      {result && (
        <div className="space-y-3 border-t pt-3" data-testid="ask-documents-answer">
          <div className="flex items-start justify-between gap-3">
            {result.found ? (
              <p className="text-sm leading-relaxed">{result.answer}</p>
            ) : (
              <div className="space-y-1">
                <p className="text-sm">{t("files.ask.notFound")}</p>
                {result.hint && <p className="text-xs text-muted-foreground">{result.hint}</p>}
              </div>
            )}
            <Button type="button" variant="ghost" size="sm" className="h-7 w-7 shrink-0 p-0" onClick={clear} aria-label={t("files.ask.clear")}>
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>

          {result.citations.length > 0 && (
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">{t("files.ask.sources")}</p>
              <ol className="divide-y border-y">
                {result.citations.map((c) => (
                  <li key={c.n}>
                    <button
                      type="button"
                      onClick={() => onOpenCitation(c.file_path, c.page)}
                      className="flex w-full flex-col gap-0.5 py-2 text-left hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none"
                    >
                      <span className="text-sm">
                        <span className="tabular-nums text-muted-foreground">[{c.n}]</span>{" "}
                        {displayFileName(c.file_name)}, {t("files.ask.page", { page: c.page })}
                      </span>
                      <span className="text-xs italic text-muted-foreground">“{c.quote}”</span>
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function CoverageLine({ index }: { index: DocumentIndexState }) {
  const { t } = useTranslation();
  if (index.reading > 0) return <span>{t("files.ask.reading", { count: index.reading })}</span>;
  const label = t("files.ask.coverage", { askable: index.askable, total: index.total });
  if (index.notAskable.length === 0) return <span>{label}</span>;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className="underline decoration-dotted underline-offset-2 hover:text-foreground">
          {label}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-3">
        <p className="mb-2 text-xs font-medium">{t("files.ask.notAskableTitle")}</p>
        <ul className="max-h-60 space-y-1.5 overflow-y-auto">
          {index.notAskable.map((f) => (
            <li key={f.path} className="text-xs">
              <span className="block truncate">{displayFileName(f.name)}</span>
              <span className="text-muted-foreground">{t(`files.ask.reasons.${f.reason}`, f.reason)}</span>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
