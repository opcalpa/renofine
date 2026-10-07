# Filer + Granska import — byggplan och bevarandekontrakt (2026-10-07)

Beslutad av Carl på Fable-session 2026-10-07 efter designgenomgång av Filer-fliken
och granskningsflödet. Ritning: Claude Design-canvas "Översikt som brickor",
artboards "Filer desktop" och "Filer mobil" (https://claude.ai/artifact/WRB6eCG4i4NjigRYW38NnE).
Taxonomin för dokumenttyper är beslutad i `docs/dokumenttyper-2026-09.md` och
ändras inte här. Modulreglerna i CLAUDE.md gäller brickorna.

Det här dokumentet är kontraktet bygget mäts mot: **del 1 listar allt som finns i
dag och ska överleva**, del 2 vad som ändras och varför, del 3 byggskivorna i
ordning. Opus exekverar; en punkt i del 1 som inte går att hitta i den nya koden
är en regression, inte en förenkling.

---

## Del 1 · Bevarandekontrakt: det som finns i dag

Radreferenser gäller koden 2026-10-07 (`PFT` = `src/components/project/ProjectFilesTab.tsx`).

### 1A. Filer-fliken

**Vyer och navigation**
- [ ] Mappvy med utfällbara mappar (lat listning, cache i `folderContents`, PFT:201-241) — blir gruppvyn.
- [ ] Klick på mappnamn öppnar mappen; brödsmulor "Hem › mapp › undermapp", varje smula klickbar och släppyta för flytt (PFT:1072-1106, 773-782). Undermappar finns (attachments/room m.fl.) och måste gå att nå.
- [ ] "Alla filer" (platt, rekursiv lista med kolumnen Mapp och sidfot "N filer totalt", PFT:1163-1262) — blir ett filter på samma lista, inte en egen tabell.
- [ ] Rutnät med miniatyrer, typbadge och storlek (`FilesGridView.tsx`) — visas inne i bildmappar/-grupper, inte som globalt läge.
- [ ] Kompakta rader (`files_compact`, useFilesView.ts:183-192).
- [ ] Fäst kolumn (`pinnedCol`, bara namn fungerar i dag — se Del 2 §buggar).
- [ ] Kategorifilter tvingar platt vy och kommer ihåg föregående läge (`preFilterViewMode`, useFilesView.ts:113-141) + chip "Tillbaka till mappar" — ersätts av gruppfilter, men beteendet "ett klick tillbaka" ska finnas.
- [ ] Persisterade nycklar: `files_view_mode`, `files_compact`, `files_hidden_cols`, `files_cat_overrides`, `files_custom_cats`. Kolumnval och kompakt läge behålls per webbläsare; kategori-override migreras till DB (Del 2).

**Kolumner** (`FileColKey`, types.ts:61-90) — alla 13 ska finnas kvar i kolumnväljaren:
- [ ] category (popover, Offert/Faktura/Kvitto/Ritning/Kontrakt/Specifikation + egna).
- [ ] task / purchase(=materials) / room — multiväljare som skapar/tar bort `task_file_links`-rader (FileColumnCell.tsx:94-184), cellen visar 2 namn + "+N".
- [ ] vendor (text), invoiceDate (datum), invoiceAmount, rotAmount (tal) — skriver `task_file_links.vendor_name/invoice_date/invoice_amount/rot_amount` på blur, skapar länkrad via `ensureFileLink` om ingen finns (PFT:418-431).
- [ ] summary (ai_summary, trunkerad med tooltip), type, size, uploaded (läs-bara).
- [ ] Kolumnväljaren (`ColumnToggle`, PFT:1339-1353). Standardkolumner ändras (Del 2), men valet är användarens.

**Statistikkort** (`FileStatsStrip.tsx`) — innehållet överlever som brickor/gruppsummor:
- [ ] Antal per kategori över ALLA projektfiler (override → länktyp → sökvägsgissning).
- [ ] Summa `invoice_amount` för Offert/Faktura/Kvitto.
- [ ] "N saknar belopp" som filter (kategori + saknat belopp, useFilesView.ts:127-132).
- [ ] "Oklassificerade / att tolka" som filter (`__unclassified__`) — blir brickan *Att tolka*.
- [ ] Aktivt filter som borttagbar chip (PFT:1045-1069).

**Åtgärder per fil** (`FileActionMenu.tsx`) — alla ska finnas i radmenyn i ALLA vyer (i dag saknar platt vy och rutnät flera):
- [ ] Förhandsgranska, Ladda ner (blob-anchor, PFT:644-674), Smart tolk.
- [ ] Använd som planritning (bilder, kräver `onUseAsBackground`).
- [ ] Koppla till arbete (LinkFileToTaskDialog) — canEdit.
- [ ] Kommentarer (CommentsSection `entityType="file"`, PFT:1602-1626).
- [ ] Flytta till bostaden (MoveFileToPropertyDialog, när `getManageablePropertyForProject` ger mål).
- [ ] Ta bort med bekräftelse; rensar storage-objekt, `purchase_orders.receipt_file_path`, `task_file_links`, `photos` (PFT:683-728).
- [ ] Flytt med dra-och-släpp till mapprad, mappkort eller brödsmula; skriver om `task_file_links.file_path`, `purchase_orders.receipt_file_path`, `photos.url` (PFT:247-359). NYTT: flytt via meny också (Del 2).
- [ ] Smart tolk: edge function `classify-document`, sätter kategori vid confidence > 0.6, skriver invoice_date/amount/vendor/ai_summary, öppnar AIFloorPlanImport eller AIDocumentImportModal (PFT:435-483); spinner i stället för ikon under körning.
- [ ] Namn/miniatyr klick öppnar förhandsvisning.

**Bulk**
- [ ] Kryssrutor i alla vyer; markera alla.
- [ ] Batchrad "N valda · Smart tolk (N) · Avbryt" → BatchSmartTolkDialog (klassificera, koppla, föreslå namnbyte via `batchRenameService`). Ska finnas i alla vyer (i dag bara mappvy).

**Uppladdning** — alla fyra vägar:
- [ ] Ladda upp ▾: Vanlig (multi, `image/*,.pdf,.doc,.docx,.txt`), Smart uppladdning (SmartUploadDialog → extract_tasks/extract_purchase/import_to_canvas/store_only), Ta foto (`capture="environment"`).
- [ ] Efter vanlig uppladdning: förslag om AI-extraktion (dokument) eller planritningsimport (bild).
- [ ] Extern dra-och-släpp med overlay "Släpp filer här" → BatchSmartUploadDialog → `uploadToCategoryFolder` (kategorimappar /Offerter … /Bilder).
- [ ] Tom-läge med "Skapa mapp" + "Ladda upp fil".
- [ ] Rättigheter: canUpload = upload|edit; canManage = edit (PFT:120-121).

**Mappar**
- [ ] Skapa mapp (`.emptyFolderPlaceholder`), canManage.
- [ ] Appens egna mappar finns och får inte bli oåtkomliga: attachments/, inspiration/, before-after/, comment-images/, dm-images/, external-quotes/, quote-imports/, quotes/, underlag/, kvitton/, worker-instructions/, floor-plans/, uploads/.

**Sök, filter, sortering**
- [ ] Sök på filnamn, kategori, kopplat arbete/inköp/rum (useFilesView.ts:269-314).
- [ ] Sortering per kolumn asc/desc (mappvy). Ska gälla i alla vyer och sortera tal som tal (Del 2).

**Förhandsvisning**
- [ ] Bilder: `ImageLightbox` med alla bilder i listan, zoom 25–400 %, rotera, ladda ner, tangentbord (pilar, +/−, R, Esc), kommentarer i sidopanel.
- [ ] PDF/övrigt: `FilePreviewDialog` med zoom, rotera (ej PDF), kommentarer, ladda ner, föregående/nästa över `allPreviewableFiles` inkl. utfällda mappar, "i / N".
- [ ] PDF via lazy `PdfCanvasPreview` (pdfjs): sidbläddring "Sida x/y", fit-to-width, felfallback.
- [ ] Mobil: nästan helskärm, pinch-zoom styr appens zoom och blockerar iOS-sidzoom.

**Data**
- [ ] Bucket `project-files`, prefix `projects/{projectId}/`; signerade URL:er 1 h, förnyas vid 80 % (fileUrl.ts).
- [ ] Metadata per fil enbart i `task_file_links` (file_path, file_name, task_id, material_id, room_id, file_type, invoice_date, invoice_amount, rot_amount, vendor_name, ai_summary, file_size, mime_type, linked_by_user_id).
- [ ] i18n: `files.*`, `fileStats.*`, `smartUpload.*`, `batchTolk.*`, `files.moveToProperty.*`.

### 1B. Granska import

Radreferenser: `IRP` = `import-review/ImportReviewPage.tsx`, `IPT` = `ImportPurchasesTab.tsx`, `PRM` = `purchaseRowModel.ts`, `PD` = `pages/ProjectDetail.tsx`.

**Ingångar och beständighet**
- [ ] Mappsläpp på projektsidan (`FolderDropZone`, PD:1826) → valdialog → `runIngestIntoProject` (PD:1432); mappsläpp på projektlistan via `?ingest=folder` (PD:739-753). Bara ägare.
- [ ] Inläsning: hoppar över redan lästa filer (fingerprint + partials, toast "Fortsätter där läsningen avbröts"), sparar partial per fil, arkiverar original till kategorimapp eller daterad importmapp, toasts för HEIC/trunkerat/kvot/throttling, noll förslag = bara toast.
- [ ] `buildImportSession` → Zustand → IndexedDB-journal (`renofine-import-journal`, en per projekt, blobbar ≤150 MB, omsparas 1,2 s efter varje ändring) → `import_runs` (skrivs vid släpp, Avbryt/stäng och delvis Genomför).
- [ ] "Importer · N väntar" (`ImportRunsEntry`) överst i Filer; dold utan körningar; primär med badge när någon körning är `reviewing`.
- [ ] Körningshistorik (`ImportRunsPage`): kort per körning med datum, status (Väntar på dig / Genomförd / Kastad), "N filer lästa · N inköp · N ändringar", "N genomförda", amber "N rader behöver din blick", "Filerna ligger i {mapp}", Fortsätt granska / Öppna, papperskorg Kasta (bara reviewing).
- [ ] Återupptagningsbanner "Du har en oavslutad import" med Öppna granskningen / Kasta; undertext när bilder saknas lokalt eller tappades för storlek.
- [ ] Toast "Kvittobilderna finns inte på den här datorn" när `!receiptImagesAreLocal` (PD:1043-1050).
- [ ] `beforeunload`-skydd under läsning/granskning. Dev-harness `/dev/import-review`.

**Sidhuvud och flikar** (IRP:761-782, 943-995)
- [ ] "N filer lästa · N AI-anrop" med tooltip-uppdelning; "N filer kände jag igen"; varning för trunkerade; röd "N filer gick inte att läsa".
- [ ] Flikar Inköp (antal + behöver-blick-prick), Rum & arbeten (rum + arbeten + skisser; prick vid dubblett), Filer (antal; prick vid oläsbara).
- [ ] Filer-fliken (`ImportFilesPane`): högar Gav projektet något / Fanns redan / Bara sparade i Filer / Hör till bostaden / Kunde inte läsas; klick på rad förhandsvisar och markerar raderna den gav (streckad ram i Inköp, ring i Rum/Arbeten); mappchip per fil = flytta-till-mapp; kryssrutor + klistrig "N valda · Flytta till mapp"; "Lägg till som inköp" skapar tomt förslag `lift-{id}`; sidfot "Hamnar i: Kvitton 12 · …".
- [ ] Mobil: förhandsvisning som bottom sheet (84vh); desktop 47/53.

**Inköpsrader** (IPT:598-702)
- [ ] Kryssruta Ta med; klick-redigera Leverantör, Belopp, Datum, Moms, Faktura-/kvittonr (första klick väljer raden, Enter/blur sparar, Esc avbryter); "N rader"; källfil; rumsväljare (Inget rum / befintligt / "Skapa nytt rum…" → `create_room`-förslag).
- [ ] Validering (IRP:579-606): tomt leverantör/datum behåller gammalt; belopp > 0; moms ≥ 0 eller null; fakturanr tomt = null.
- [ ] Chips: "N sidor"; "Sparas som dokument"; "Redan bokförd / Finns redan i projektet" (startar urbockad); "Trolig dubblett · Troligen samma kvitto som {fil}" med hopp till partnern (regel: samma leverantör lowercase + samma öre, PRM:99-144; paren sitter ihop).
- [ ] Issue-chips från `verifyReceipt` (PRM:154-164): line_sum_mismatch, printed_total_differs, vat_rate_off, total_looks_net, vat_exceeds_total, missing_total, missing_vendor, missing_date, date_in_future, date_implausible, invoice_number_on_receipt, low_confidence. Röd vid blocking, annars amber.
- [ ] `needsLook` = ej bekräftad, ej dokument, och (issue ELLER dubblett av befintlig ELLER par i batchen). Gruppering "Behöver din blick" / "Ser bra ut".
- [ ] Åtgärder: Sätt till X kr (total_looks_net); Slå ihop till ett underlag (par → primär överlever, `merged[from]=into`, bilaga + sidor till `extraPages`); Slå ihop med… (popover med sök >6); Läs om (`captureDocument` igen, behåller attachmentKey/extraPages/userNote/rum, spinner, toasts); ÄTA-frågan från `suggestAta` ("Tar projektet X över … Är det extra arbete?" → Bokför som ÄTA / Ingår i avtalet, dismissal minns); ÄTA-toggle på varje behållen rad → `bookAsAta` → `materials.exclude_from_budget`; Det stämmer / Godkänd — ångra (`acknowledged`); Inte ett inköp — spara som dokument (typväljare Vet inte / Ekonomi / Juridik & ansvar / Teknik, Övrigt först) med ångra; Ta inte med; återbockning rensar `rejected` + `savedAsDocument`.
- [ ] Kommentar i förhandsvisningen → `action.userNote` → `purchase_orders.notes`.

**Filter, bulk, sidfot**
- [ ] Sök på leverantör, källfil, fakturanr. Chips Alla / Behöver blick / Utan rum / Urbockade med antal (dolda vid 0 eller = totalen).
- [ ] "Åtgärda de N som visas" → Bocka i alla / Bocka ur alla (bara synliga rader).
- [ ] Sidfot "N av M inköp tas med · N sparas som dokument · summa kr"; tomt filter-meddelande.
- [ ] Klistrig rad: Avbryt (= stäng och spara, INTE kasta; toast "Importen är sparad · Du hittar den under Filer › Importer") + Genomför (N) (disabled vid 0/pågående). N = `changeCount`.
- [ ] Second opinion (≥20 rader): "Jämför med en fil" → CSV/TSV/TXT, kolumnmappning, matchar/skiljer/bara i filen, "Använd filens" per fält, "Lägg till som inköp" för rader bara i filen (`csv-{rad}`). Inga modellanrop.

**Förhandsvisning** (`ImportPreview.tsx`)
- [ ] Källprioritet: inköpsradens minnesbilaga (`peekAttachment`) → inköpets bytes för fil med samma `sourceFileName` → `storagePath` via signerad URL.
- [ ] PDF i iframe; bild i `ImageViewer`: rotera 90° (per-förhandsvisning, sessionen), liggande auto-roteras 270°, zoom 50–300 % i 6 steg, panorering >100 %, beskärning (view-only), kommentar (bara bildbilagor till inköp), helskärm (behåller rotation), reset vid bildbyte; stale-image-skydd (objekt-URL paras med sin File).
- [ ] Rum & arbeten: rum med namnredigering, "Skapa som nytt" / "= {namn} (finns redan)" → `mergeIntoRoomId`, förslagschip "Är det här X?", ta bort/ta med; arbeten med rumsval (befintliga + nya "(nytt)") och av/på; ritningar med Lägg som lager / Rita ut åt mig / Bara spara i Filer + målplan (befintlig / ny), defaults per `buildImportSession.ts:43-51`.

**Genomför** (`applyImportSession.ts:233`, i ordning — inget här får ändras utan skäl)
- [ ] 1 mappflyttar (`ensureFolder`, `moveToFolder`, nya sökvägar i map). 2 urval: hoppa över `appliedProposalIds` + `rejected`; ritning bara vid `trace`. 3 `applyProposals`: rum först, sedan arbeten (hoppar över arbete vars nya rum misslyckades), planskisser (plan raderas om shapes misslyckas), inköp via `importPurchaseOrder` (purchase_orders delivered, source ai_invoice/ai_receipt, total = brutto − ROT, moms, ROT, fakturanr/OCR/förfallodatum bara faktura, notes; materials-rader eller fallback "Kvitto - Vendor", room_id, exclude_from_budget; order raderas om materials misslyckas; kvittosökväg `projects/{pid}/{Kvitton|Fakturor}/{generateDocumentFilename}_{uuid8}.{jpg|pdf}`, tak 10 MB; task_file_links + photos (bild) ; extra sidor "{namn} - sida N" med `purchase_order_id`; activity_log). 4 lager (`addDrawingAsLayer`, ny plan vid 'new', bildshape 10 m, opacity 0.5, zIndex −100). 5 placerbara rum. 6 spara-som-dokument via `uploadToCategoryFolder`. 7 retry-session vid fel (genomförda ids avbockade, lager → fileOnly, flyttade sökvägar invikta).
- [ ] Efter: vid retry förblir körningen reviewing; annars session + journal rensas, `finishImportRun('applied', n)`, rum uppdateras, kombinerad toast, `setPendingPlaceRooms`, navigering till planritning om rum ska placeras.
- [ ] i18n: `importReview.*`, `importRuns.*`, `secondOpinion.*`, `smartUpload.groups.*`, `folderDrop.*`, `renaidaFlow.folder.*`.

---

## Del 2 · Vad som ändras och varför

### 2A. Buggar som rättas oavsett design (ingår i buggpasset)
1. **Miniatyrer 403.** `transform` i signerade URL:er kräver Supabase Pro (`FeatureNotEnabled`). Byt till originalbilden skalad i klienten (`loading="lazy"`, `object-fit: cover`), reservikon vid `onError`. Rutnätets 320 px-variant samma väg. (useFilesData.ts:97-100, FilesGridView.tsx:64-69, PFT:732-741.)
2. **Namnkolumnen växer.** `max-w` på `<td>` är odefinierat; mapprader obegränsade. → `table-layout: fixed`, namn ~40 %, trunkering på inre `<span>` med `title`. Tidsstämpelprefixet `^\d{13}-` strippas i VISNING (aldrig i lagringsnyckeln); understreck → mellanslag i visning.
3. **Kategori sparas bara lokalt.** `files_cat_overrides` i localStorage (useFilesView.ts:215-221) → skriv `task_file_links.file_type` (via `ensureFileLink`) och flytta filen till typens mapp när den ligger i rot/Uppladdade filer; misslyckad flytt ändrar typen ändå (invariant från dokumenttyper-doc). Smart tolk skriver samma fält. Befintliga overrides migreras en gång vid första laddning (läs localStorage → skriv DB → rensa nyckeln).
4. **Inaktuell data.** Uppladdning/radering/flytt anropar bara `fetchFiles`; stats/platt lista går stale (PFT:304-307, 582, 718). → en `refresh()` som gör båda.
5. **Sortering.** Belopp/ROT sorteras som text; platt vy saknar sortering. → numerisk sort, sort i alla vyer.
6. **Fäst kolumn** gör bara rubriken sticky (PFT:1321). → antingen sticky på cellerna också eller ta bort pin för andra kolumner än namn (beslut: ta bort, namn är alltid fäst).
7. **Rättigheter.** Rutnätets "Länka fil" ogrindad; Smart tolk och cellredigering ogrindade. → samma grind som radmenyn (canEdit för skrivande åtgärder).
8. **Dött/halvfärdigt.** `toggleFileCol`, `hiddenFileCols`, `fetchFileLinks`, `checkIsDocumentFile`, `checkIsImageFile`, `FILE_TYPE_LABELS`-import, `Card`-subkomponenter, `supabase`-import i FileActionMenu, `customCategories` utan UI, `preFilterViewMode`/`setSelectedFiles` utanför `FilesViewResult`. Tas bort eller typas rätt. Infotexten "JPEG, PNG, GIF, WebP, PDF" ska stämma med `accept`. `ensureFileLink` ska sätta `linked_by_user_id`. Andra typer än bild/PDF ska inte öppnas i `<img>` (visa ikon + ladda ner).
9. **Granska import:** fel text "Filen kunde inte sparas i Filer" när bilden bara finns lokalt (ImportPreview.tsx:411-419) → tre ärliga lägen (bild finns / bild finns i annan webbläsare / arkiverad i Filer med länk). Sidfoten "Filerna är redan sparade i Filer" bara när det är sant för alla. Horisontellt överflöde i högerkanten (status, second-opinion-banner, Genomför-knapp klipps) rättas; sidan ska följa `container`-ramen.

### 2B. Strukturella ändringar (brickor och en lista)
1. **Brickrad** överst, samma komponentfamilj som översiktens (registret i `overviewModules.ts` eller en syskonregistrering `filesModules.ts` med samma tre frågor: finns / visas / rang):
   - *Att stämma av* (väntar, varm) — öppen importkörning: antal kvitton, summa, antal frågor. Fälls ut på plats till granskningen. Försvinner när ingen körning väntar.
   - *Att tolka* (väntar, varm) — oklassificerade + saknar belopp. Klick = filter + bulk Smart tolk. Försvinner vid 0.
   - *Offerter & fakturor* (läget, neutral) — antal + offererad summa. Klick = filter.
   - Statistikkortens övriga siffror (Kvitton 12, Kontrakt 2, Ritningar 3) lever i gruppraderna, inte som kort.
2. **En lista med grupper.** Grupp = mapp (typens hem). Rubrikrad: chevron, namn, antal, storlek, summa för ekonomimappar. Fakturor öppen som standard (mest använd), övriga stängda; öppet läge minns per webbläsare. Rader: ikon/miniatyr, visningsnamn, datum (dokumentdatum om satt, annars uppladdat), belopp (ekonomimappar), ⋯. Standardkolumner: Namn, Datum, Belopp; allt annat i kolumnväljaren. "Belopp saknas" per rad som amber länk som öppnar beloppsredigeraren.
3. **Rutnät inne i bildgrupper** (Bilder, Rumsbilder, Inspiration): miniatyrer 8/rad desktop, 3/rad mobil, "+N".
4. **"Alla filer" = filter** (chip bredvid sök) som plattar listan med kolumnen Mapp; sortering fungerar där.
5. **Appens mappar** samlas under rubriken *Från arbeten och rum* med läsbara namn: attachments/room → Rumsbilder, attachments/task → Arbetsbilagor, receipts/worker → Hantverkarnas kvitton, inspiration → Inspiration, underlag → Underlag, floor-plans → Planritningar, övriga → sitt mappnamn. Mappningen är en tabell i kod (`folderLabels.ts`), inte if-satser.
6. **Rotfiler** utan mapp = gruppen *Utan mapp* med "Sortera →" (bulk-typning = Smart tolk-batch).
7. **Mobil:** rader (ikon, namn, mapp · datum, belopp), inga sidledes tabeller; brickor 2 i bredd; granskningen en fråga i taget.
8. **Mapp: döp om, radera (tom), flytta via meny** — saknas helt i dag.

### 2C. Granska import — buggar som rättas (ingår i buggpasset)
10. **Rum från kvittoradens väljare når aldrig inköpet.** Väljaren sätter `action.roomName`, men `importPurchaseOrder` läser bara `roomId` (importPurchaseOrder.ts:118,129) och `applyProposals` löser `roomName` bara för arbeten. → lös `roomName` mot rum skapade i batchen även för inköp.
11. **Misslyckad kvittouppladdning vid Genomför rapporteras inte** (`filePath: null` ignoreras, importPurchaseOrder.ts:165-178). → räknas som fel i retry-sessionen med namn i toasten. Extra sidor saknar 10 MB-kontroll och contentType.
12. **Filterantal ≠ filter:** `noRoom` räknar `!roomId` men filtret utesluter även `roomName`; `dropped` räknar dokument-rader som filtret utesluter (IRP:514-522 vs PRM:216-219).
13. **Kasta från körningslistan rensar inte journalen** → bannern "oavslutad import" kommer tillbaka för en kastad körning (ImportRunsPage.tsx:78-84 vs PD:1055).
14. **ÄTA-frågan räknar urbockade och dokument-rader** i löpsumman (IRP:497-510). → bara behållna inköpsrader.
15. `'unreadable'`-högen skapas aldrig (buildImportSession.ts:116-127); oanvända `sumMismatch/blocking/dueDate` (PRM); `ImportFilingSection` 'section'-variant död; rotation tappas vid stängning; serverkopian av sessionen skrivs inte per ändring (annan webbläsare ser inaktuell granskning) → skriv `import_runs.session` debounced som journalen.

### 2D. Granska import — en fråga per rad (strukturellt)
1. **Arkivera kvittofoton vid inläsning**, i samma steg som dokumenten redan arkiveras (PD:1527-1560), till `projects/{pid}/Kvitton/{ts}-{namn}` eller importmappen. Förslaget får `storagePath`; `importPurchaseOrder` FLYTTAR/döper om till `generateDocumentFilename`-namnet i stället för att ladda upp, och faller tillbaka till uppladdning från journalen om sökvägen saknas (gamla körningar). Då fungerar förhandsvisning i alla webbläsare, `receiptImagesAreLocal` blir ointressant för nya körningar, och Genomför kan inte tappa bilder.
2. **Raden visar sin fråga, inte sin verktygslåda.** Per rad en primär fråga härledd i prioritet: trolig dubblett → `total_looks_net` → blocking issue → övriga issues → ÄTA-frågan. Frågan renderas som text + två svar (Ja, slå ihop / Nej, båda; Sätt X kr / Behåll; Visa bilden / Läs om; Bokför som ÄTA / Ingår i avtalet). Alla övriga åtgärder från 1B (Slå ihop med…, Läs om, ÄTA-toggle, Det stämmer, Spara som dokument, Ta inte med, rum, kommentar) ligger i radens ⋯-meny. Rader utan fråga visar kryssruta, fält och ⋯. Inga chips försvinner; de blir frågans etikett.
3. **"N kvitton utan fråga"** = gruppen "Ser bra ut" ihopfälld till en rad med summa och leverantörer; Visa alla fäller ut.
4. **Kvittofotot som miniatyr i raden** (48×60), klick öppnar `ImageViewer` i dialog med samma verktyg (rotera, zoom, beskär, kommentar, helskärm). Desktop-panelen 47/53 tas bort; mobilens bottom sheet blir samma dialog.
5. **Brickan Att stämma av** fälls ut till granskningen på plats i Filer (samma `ImportReviewPage`, utan sidhuvudets tre stycken; nyckeltalen "47 foton lästa · 8 dokument redan i Fakturor" i brickan). "Öppna hela granskningen →" leder till `subtab=import` som i dag. Importer-knappen och körningslistan finns kvar bakom brickans ⋯ ("Tidigare importer").
6. **Avbryt behåller sin betydelse** (stäng och spara). Kasta ligger i brickans ⋯ och på körningslistan, med bekräftelse, och rensar journalen (bugg 13).
7. **Second opinion** flyttar från en egen banner till ⋯ ("Jämför med en fil"), erbjuds fortfarande vid ≥20 rader som en rad i panelens sidhuvud.
8. **Rum & arbeten, Filer-högarna, ritningsvalen** behålls oförändrade som flikar i den utfällda panelen.

---

## Del 3 · Byggskivor (Opus)

0. **Buggpass** (2A.1–2A.9 och 2C.10–2C.15). Ingen designändring. Verifieras i Chrome på testprojektet (Worker Invite Test, Pro-kontot) desktop + mobil. Två commits: Filer / Granska.
1. **Visningsnamn + fast tabell + grupper.** `displayName()` (strip prefix, understreck), `table-fixed`, gruppvyn ersätter mappvyn, "Alla filer" som filter, rutnät i bildgrupper. Alla åtgärder från 1A i radmenyn i alla vyer.
2. **Kategori → DB** (2A.3) + typväljare på rad/förhandsvisning + flytt till typens mapp + migrering av localStorage-overrides.
3. **Brickrad** enligt 2B.1 med registret.
4. **Från arbeten och rum** + Utan mapp + mappåtgärder (2B.5–2B.8).
5. **Granska import** (2D.1–2D.8): arkivering vid inläsning först (egen commit, bakåtkompatibel med gamla körningar), sedan frågeraden, miniatyr + dialog, brickan som fälls ut, ⋯-menyn. Bevarandekontraktet 1B bockas av punkt för punkt innan commit.
6. **Mobil** över alltihop; e2e på: uppladdning → syns i rätt grupp; typändring → flytt; dubblett-svar; Genomför med arkiverade foton.

Varje skiva: `npm run build` grönt, inga nya tsc/eslint-fel jämfört med baseline, i18n en+sv.

## Öppna frågor till Carl
- Ny inläsning av de 47 fotona från 3 sep-importen (rekommenderas) eller Genomför utan bild? Den gamla körningen (`82d370c6`, status reviewing) kastas av Carl, inte av kod.
- Ska egna kategorier (`files_custom_cats`, utan UI i dag) finnas kvar? Förslag: nej, taxonomin är beslutad.
