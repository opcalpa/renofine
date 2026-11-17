# Bildatlas

En remsa skärmbilder per väg in i appen, tagna i en riktig webbläsare. Kort: `bildatlas-onboarding-2026-11-17` i BACKLOG.md.

Körningar sparas utanför repot: `~/PA/Documents/Projekt/Renofine/Design/Atlas/<datum>/`.

1. Starta styrningen mot debug-Chrome (:9002), en mapp per väg:
   `ATLAS_OUT=<körning>/<n-väg> [ATLAS_VIEW=phone] node scripts/atlas/driver.mjs`
2. Gå vägen med kommandon över HTTP (varje kommando sparar en bild + räkning i `journal.json`):
   `curl "localhost:5092/goto?url=https://renofine.com/&note=Startsidan"`
   `curl "localhost:5092/click?role=button&text=Prova%20Renofine&note=…"`
   Övriga: `fill`, `type`, `press`, `drag`, `tap`, `upload`, `wait`, `look`, `quit`.
3. Skriv `atlas.json` i körningsmappen (vilka bilder, bildtext, fynd; mönster: förra körningen).
4. `node scripts/atlas/build.mjs <körning>` skriver `<körning>/web/index.html`, publiceras som artifact
   (samma länk: https://claude.ai/artifact/WxBKnm58h7zsbsbNTKVBfb).

Vägarna kör mot renofine.com och skapar testkonton i prod (`carl.palmquist+atlas…@gmail.com`); radera dem efteråt.
