# Dela ritningen som en länk (omdömesmodellen 2026-12-14 natt)

- **Action:** en länk per projekt, `renofine.com/r/<kod>`, som öppnar ritningen för den som inte har konto: plan,
  vägg, 3D och gå, zooma, klicka och läsa detaljer. Inget går att ändra.
- **Goal:** Carl kan skicka Gotlandsgatan till sin syster i ett sms, och hon står i hallen i 3D efter ett tryck.
  För Renofine: den som får en länk ser det fina innan hen har gjort något själv.
- **Evidence:** min bedömning. Stöd: gästtratten 813 → 36 → 0 konton (28 aug) säger att "rita själv först" är för
  lång väg; en bostad man bryr sig om är kortare. Ej uppmätt.
- **Measure:** systern öppnar länken på telefonen och går runt utan att fråga hur. Inom en vecka: `plan_link_opened`
  och `plan_link_cta_clicked` i PostHog är över noll från andra än Carl.
- **Plan B:** öppnas länken men ingen trycker vidare: flytta knappen "Rita din egen" till efter första rumsbytet.
  Öppnas den inte alls: felet är förhandsbilden i sms:et, bygg steg 2 (bild per ritning) före allt annat.

## 1. Vad koden redan har (läst 14 dec)

- `project_shares` har rätt per modul (`space_planner_access`, `tasks_access`, `budget_access` …), `source` och
  `expires_at`. `user_has_project_access()` läser den, och ritningens fyra tabeller släpper in den som har en rad.
- Anonym inloggning är på i prod (gästritningen, 14 okt), med nattlig städning och spärr mot inbjudningar.
- `FloorMapEditor` har `isReadOnly`: alla vyer och detaljpaneler finns i ett läge som inte sparar.
- Arbetarlänken (`get-worker-data`) är förlagan för "en länk är inte ett konto".
- Ingen delningslänk finns. Ingen sida under Cloudflare Pages kan i dag ge en egen förhandsbild per adress.

## 2. Beslutet: länken ger en gäst en vanlig läsrätt, inte en ny väg in i databasen

Två vägar prövades.

| | A. Länken löser in en läsrätt (vald) | B. En funktion lämnar ut en ögonblicksbild |
|---|---|---|
| Hur | Sidan loggar in besökaren anonymt, `redeem_plan_link(kod)` lägger en rad i `project_shares` med bara Ritning = titta | Ingen inloggning; planeraren matas med ett JSON-paket |
| Befintlig RLS | Rörs inte | Rörs inte |
| Planeraren | Körs som för en inbjuden med titträtt, redan byggt | Måste läras leva utan databas i varje panel: okänd mängd arbete |
| Efter konto | Samma användare blir permanent, ritningen ligger kvar bland hens projekt | Måste byggas |
| Svaghet | Projektraden (namn, adress, budgetsumma) går att läsa för den som kan API:t; en anonym användare per besökare | Minst data ut, men flest okända fel |

A väljs för att allt den vilar på redan är provat, och för att kontot efteråt blir samma person. Svagheten sägs i
dialogen i klartext ("alla med länken") och lagas i steg 2 genom att gästens vy läser projektets namn ur
funktionens svar i stället för ur `projects`.

## 3. Bygget, steg 1 (i natt)

**Databas (ny migration, inget befintligt ändras utom en ny kolumn):**
- `plan_share_links`: id, token (unik, 16 tecken a–z0–9, slumpad i databasen), project_id, created_by, created_at,
  revoked_at, start_view, start_room, opened_count, last_opened_at. RLS: bara den som äger projektet.
- `project_shares.plan_link_id` (nullbar, `on delete cascade`): vilken länk raden kom ur.
- `redeem_plan_link(p_token)` SECURITY DEFINER: kräver inloggad (anonym räcker), nekar stängd länk, gör inget för
  ägaren eller den som redan har en rad, annars en rad med `space_planner_access = 'view'`, ALLA andra `none`,
  `source = 'plan_link'`. Räknar öppningen. Svarar projekt-id, projektnamn, start_view, start_room.
- `close_plan_link(id)`: sätter revoked_at och tar bort alla rader som kom ur länken.
- Bevis före klart, mot tabellerna (inte funktionen): gäst med länk läser shapes och plans, läser INTE tasks,
  materials, task_costs, comments, files, och kan inte skriva en shape; utomstående utan länk läser inget; efter
  Stäng läser gästen inget; ägarens och en vanlig inbjudens läsning är oförändrad.

**Sidan `/r/:token`:** utan `RequireAuth`. Saknas session: `signInAnonymously()`. Löser in koden, visar
`FloorMapEditor` med `isReadOnly`, utan projektets flikar. Överst en smal rad: bostadens namn, "Titta runt. Inget du
gör här ändrar ritningen." och en knapp **Rita din egen bostad** (till gästritningen som finns). Stängd eller okänd
kod: "Länken är stängd. Be den som skickade den om en ny."

**Adressen styr var man börjar:** `?view=plan|wall|3d|walk` och `&room=<rummets namn>`. Okänt värde = plan.
`walk` utan rum börjar i hallen om den finns, annars i största rummet.

**Dela-knappen** (ägaren, planerarens översta rad, bredvid Skicka till hantverkare): dialog "Dela ritningen".
- "Alla som har länken kan titta på ritningen: plan, väggar, 3D och gå runt. De kan inte ändra något och ser inte
  priser, arbeten, filer eller samtal."
- "Börja i:" Plan · Väggar · 3D · Gå runt, och "I rummet:" (lista). Valen skrivs i adressen direkt.
- **Kopiera länken** (primär). "Öppnad 3 gånger, senast i går."
- "Stäng länken": "Alla som kom in via den tappar åtkomsten. Du kan skapa en ny."
- Teamlistor visar aldrig rader med `source = 'plan_link'`.

**Mätning:** `plan_link_created`, `plan_link_opened` (view, telefon eller dator), `plan_link_cta_clicked`.

**Prov:** e2e som skapar länk på testkontot, öppnar den i ett tomt webbläsarfönster i 390 px och 1360 px, byter
mellan alla vyer, klickar på ett rum och en möbel, försöker dra en vägg (ska stå kvar), stänger länken och ser
att sidan säger stängd. Blind granskning: "Du fick den här länken av din bror. Titta på lägenheten."

## 4. Steg 2 (inte i natt)

1. Förhandsbild per ritning när länken klistras in (Pages Function för `/r/*` + sparad planbild).
2. Projektraden stängs för länkgäster.
3. "Spara som min" efter konto: kopia att rita i.
4. Länk per planritning eller per version, när någon ber om det.

## 5. Det Carl ska veta

- Länken fungerar för systern först när koden är pushad. Migrationen är tillägg och kan ligga i prod innan.
- Den som har länken kan skicka den vidare. Det är meningen, och Stäng länken är bromsen.
