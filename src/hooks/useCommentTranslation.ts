import { useState, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface CommentInput {
  id: string;
  content: string;
}

// One translation per text and language, shared by every list on the page: two cards showing the same words must not
// ask twice, and coming back to a page asks for nothing (the function stops answering after too many calls).
const cache = new Map<string, string>();
const asked = new Map<string, Promise<void>>();

/**
 * Translates comment content on demand, from a cache shared by all mounts.
 *
 * Default is "translations enabled" so workers and project members land
 * on content in their UI language without an extra click. Consumers
 * trigger `ensureTranslations(comments)` (typically in an effect) when
 * the comment list changes to populate the cache; `toggleTranslations`
 * flips visibility between translated and original.
 */
export function useCommentTranslation() {
  const { t, i18n } = useTranslation();
  const [translationsEnabled, setTranslationsEnabled] = useState(true);
  const [translating, setTranslating] = useState(false);

  const targetLang = i18n.language;

  /**
   * Idempotent loader. Filters out already-cached entries before calling
   * the edge function. Safe to call repeatedly with the same input — only
   * uncached ids hit the API.
   */
  const ensureTranslations = useCallback(
    async (comments: CommentInput[]) => {
      const uncached = comments.filter(
        (c) => !cache.has(`${c.id}:${targetLang}`)
      );
      if (uncached.length === 0) return;

      setTranslating(true);
      const key = (id: string) => `${id}:${targetLang}`;
      const fresh = uncached.filter((c) => !asked.has(key(c.id)));
      const translate = async () => {
        if (fresh.length === 0) return;
        const { data, error } = await supabase.functions.invoke(
          "translate-comments",
          {
            body: {
              comments: fresh.map((c) => ({ id: c.id, content: c.content })),
              targetLanguage: targetLang,
            },
          }
        );
        if (error) throw error;
        const translations: { id: string; translatedContent: string }[] =
          data?.translations ?? [];
        for (const item of translations) {
          cache.set(key(item.id), item.translatedContent);
        }
      };
      const mine = translate().catch((err) => console.error("Translation error:", err));
      for (const c of fresh) asked.set(key(c.id), mine);
      await Promise.all(uncached.map((c) => asked.get(key(c.id))));
      for (const c of fresh) asked.delete(key(c.id));
      setTranslating(false);
    },
    [targetLang]
  );

  /**
   * Flip the visibility toggle. When re-enabling, ensure translations
   * exist first so the toggle feels instant.
   */
  const toggleTranslations = useCallback(
    async (comments: CommentInput[]) => {
      if (translationsEnabled) {
        setTranslationsEnabled(false);
        return;
      }
      try {
        await ensureTranslations(comments);
        setTranslationsEnabled(true);
      } catch {
        toast.error(t("comments.translationError", "Could not translate comments"));
      }
    },
    [translationsEnabled, ensureTranslations, t]
  );

  const getTranslatedContent = useCallback(
    (id: string, original: string): string => {
      if (!translationsEnabled) return original;
      return cache.get(`${id}:${targetLang}`) ?? original;
    },
    [translationsEnabled, targetLang]
  );

  return {
    translationsEnabled,
    translating,
    toggleTranslations,
    ensureTranslations,
    getTranslatedContent,
    targetLang,
  };
}
