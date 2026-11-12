/**
 * Swedish trade words a general translator gets wrong ("halvförband" came out as "w półzłotym wzorze",
 * "golvbrunn" as "studzienka", nattprov 3 nov), and the rule that names stay names ("/Marek" became
 * "/Марк"). Used by every prompt that translates the firm's text for a worker. Bump the version when the
 * list changes: it is part of the source hash, so cached translations are made again.
 */
export const GLOSSARY_VERSION = "g2";

/** sv → the trade term per language. Languages without a column get the English meaning as a guide. */
const TERMS: Array<{ sv: string; en: string; pl: string; uk: string }> = [
  { sv: "förband", en: "laying pattern", pl: "wzór układania", uk: "схема укладання" },
  { sv: "halvförband", en: "half offset (running bond)", pl: "układ na mijankę (przesunięcie o 1/2)", uk: "укладання врозбіжку (зміщення на 1/2)" },
  { sv: "rakt förband", en: "straight lay (joint to joint)", pl: "układ prosty (fuga w fugę)", uk: "пряме укладання (шов у шов)" },
  { sv: "golvbrunn", en: "floor drain", pl: "odpływ podłogowy", uk: "трап (підлоговий злив)" },
  { sv: "tätskikt", en: "waterproofing membrane", pl: "hydroizolacja", uk: "гідроізоляція" },
  { sv: "fall (mot brunn)", en: "fall towards the drain", pl: "spadek w kierunku odpływu", uk: "ухил до трапу" },
  { sv: "fog", en: "grout joint", pl: "fuga", uk: "шов (затірка)" },
  { sv: "fogbredd", en: "joint width", pl: "szerokość fugi", uk: "ширина шва" },
  { sv: "kakel", en: "wall tiles", pl: "płytki ścienne", uk: "настінна плитка" },
  { sv: "klinker", en: "floor tiles", pl: "płytki podłogowe (gres)", uk: "підлогова плитка (керамограніт)" },
  { sv: "spackla", en: "fill and skim (filler)", pl: "szpachlować", uk: "шпаклювати" },
  { sv: "gipsskiva", en: "plasterboard", pl: "płyta gipsowo-kartonowa", uk: "гіпсокартон" },
  { sv: "golvvärme", en: "underfloor heating", pl: "ogrzewanie podłogowe", uk: "тепла підлога" },
  // Names on the drawing (kilen 12 nov: "Enkeluttag" came back as a product name, "Underskåp" as a pantry).
  { sv: "enkeluttag", en: "single socket", pl: "gniazdko pojedyncze", uk: "одинарна розетка" },
  { sv: "dubbeluttag", en: "double socket", pl: "gniazdko podwójne", uk: "подвійна розетка" },
  { sv: "strömbrytare", en: "light switch", pl: "włącznik światła", uk: "вимикач" },
  { sv: "underskåp", en: "base cabinet", pl: "szafka dolna", uk: "нижня шафа (тумба)" },
  { sv: "överskåp", en: "wall cabinet", pl: "szafka górna (wisząca)", uk: "верхня (навісна) шафа" },
  { sv: "högskåp", en: "tall cabinet", pl: "szafa wysoka (słupek)", uk: "висока шафа (пенал)" },
  { sv: "bänkskiva", en: "worktop", pl: "blat roboczy", uk: "стільниця" },
  { sv: "handfat", en: "washbasin", pl: "umywalka", uk: "умивальник" },
];

/** The lines to append to a translation system prompt for one target language. */
export function glossaryPrompt(targetLanguage: string): string {
  const col = targetLanguage === "pl" || targetLanguage === "uk" || targetLanguage === "en" ? targetLanguage : null;
  const rows = TERMS.map((t) => (col ? `${t.sv} = ${t[col]}` : `${t.sv} = ${t.en} (use the standard trade term)`));
  return [
    "- The source is Swedish building trade language. Use these terms:",
    ...rows.map((r) => `  ${r}`),
    "- NEVER translate or transliterate personal names, signatures (for example \"/Marek\"), company names or brand and model names (for example \"IKEA Metod\", \"Gustavsberg Nautic\"): copy them exactly as written.",
    "- The name of a room or an object on the drawing (\"Enkeluttag\", \"Underskåp\", \"Badrum\") is an ordinary word, not a brand: translate it.",
  ].join("\n");
}

/**
 * A signature ("/Marek") is the writer's name, and the model sometimes drops it (eval 12 nov, 1 of 4).
 * Put back every one the source has and the translation lost, at the end where signatures stand.
 */
export function keepSignatures(source: string, translated: string): string {
  const signatures = source.match(/(?<![\p{L}\d/:.])\/\p{Lu}[\p{L}-]*/gu) ?? [];
  const lost = signatures.filter((sig) => !translated.includes(sig));
  return lost.length ? `${translated.trimEnd()} ${lost.join(" ")}` : translated;
}
