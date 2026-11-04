-- Free text the worker reads (the firm's greeting, messages, notes, surfaces) was translated anew on every page
-- load: three different versions of the same greeting, "/Marek" signed as "/Марк", and a model call per opening
-- (nattprov 3 nov, kortet nattprov-oversattning-om-varje-laddning). One row per source text and language, keyed
-- on the hash of the words (with the glossary version), like task_translations. Written and read only by the
-- translate-comments function with the service role: no policy, so no client reads it.
CREATE TABLE IF NOT EXISTS public.text_translations (
  source_hash text NOT NULL,
  language text NOT NULL,
  translated text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (source_hash, language)
);

ALTER TABLE public.text_translations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.text_translations FROM anon, authenticated;
