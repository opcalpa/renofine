# Levande tester från granskningen 2026-10-20

Playwright-specar som kördes mot en fryst worktree (commit c1a07647) på port 5012.
Körs om så här (byt port i playwright.config.ts om dev-servern står på 5002):

    cd docs/granskning-2026-10-20-tester
    ln -sfn ../../node_modules node_modules
    ln -sfn ../../e2e/lib lib
    npx playwright test --config playwright.config.ts

- 00-smoke: demot öppnas, figurer räknas
- 01-topology / 01b-undo-ui: väggkedja → rum → area, flytt, dörr, radera, ångra
- 02-crossview: plan → väggvy → dörrbredd → väggvy; 3D
- 03-takeoff: mängder före/efter väggflytt
- 04-3d: 3D med mjukvaru-GL, scenräkning
- 05-persistence: inloggad spar → ladda (kräver testkontot och projektet AUDIT 2026-10-20 persistens)
- 06-twin-link: släpp ett uttag i ett länkat rum → room_items

05 och 06 skriver i testkontots AUDIT-projekt. Lösenordet läses ur E2E_S2_PASSWORD i .env.local (testkontot s2hemagare).
Skärmbilder: 3d-demo.png, twin-after-drop.png. Väggvy-bilderna finns i rapporten som siffror.
