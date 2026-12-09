---
name: nieuwe-opdracht
description: Voegt een nieuwe opdracht (station, puzzel, escape-room-opdracht) toe aan Ctrl Alt Find en zet hem in een pull request op github.com/nathansegers/ctrl-alt-find. Elke opdracht krijgt een beschrijvingspagina, een spelpagina en een beheerpagina met printables achter de admin-login, allemaal in de gedeelde huisstijl. Gebruik deze skill wanneer iemand een opdracht, station of puzzel wil maken, toevoegen, ombouwen of indienen voor Ctrl Alt Find (MCT, CTAI, SEM, WDD, IoT of een andere opleiding), ook als het woord "PR" of "skill" niet valt.
---

# Nieuwe opdracht voor Ctrl Alt Find

Een opdracht is pas klaar als ze **drie pagina's** heeft, de **huisstijl** volgt en in een
**pull request** staat. `tools/check-opdrachten.py` controleert dat lokaal en in GitHub Actions.

```
opdrachten/<opleiding>/
  index.html                  overzicht met een kaart per opdracht
  <id>/
    opdracht.json             manifest: titel, samenvatting, duur, login, code (hash), printables
    index.html                BESCHRIJVING: wat, hoe lang, wat heb je nodig, wat leer je → "Start de opdracht"
    spel/index.html, spel.js  SPEL: het eigenlijke station + codeslot + "Start voor het volgende team"
    beheer/index.html         BEHEER: oplossing, reset tussen teams, links naar printables (admin-login)
    beheer/<printable>.html   PRINTABLES: A4-bladen (QR's, kaartjes, markers…), ook achter admin-login
opdrachten/assets/            gedeeld: huisstijl.css, opdracht.js (niet per opdracht kopiëren)
```

## Werkwijze

1. **Vraag wat ontbreekt** (één keer, kort): opleiding (`mct`, `ctai`, …), id (`mct4`: opleiding
   + volgnummer, kijk welke al bestaan), titel, samenvatting voor het team (1–2 zinnen), de
   code die het team op het einde krijgt, wat er geprint moet worden, en of de spelpagina een
   Howest-login vraagt. Bedenk niet zelf de code of de puzzel als de gebruiker die heeft.

2. **Werk op een eigen branch vanaf de laatste `main`**, nooit in een werkmap met andermans
   wijzigingen:
   ```sh
   git fetch origin
   git worktree add ../ctrl-alt-find-<id> -b opdracht/<id> origin/main
   cd ../ctrl-alt-find-<id>
   ```

3. **Zet het skelet klaar** met het script (vult de sjablonen uit `templates/` in, maakt de kaart
   en het opleidingsoverzicht indien nodig, en zet de code enkel als hash + base64 weg):
   ```sh
   python3 tools/nieuwe-opdracht.py --opleiding mct --id mct4 --titel "…" \
     --samenvatting "…" --code 4719 [--tint lime|lilac|coral|sky|sand] [--opleiding-naam "…"]
   ```

4. **Vul de pagina's in.** Zoek de commentaren `SCHRIJF:` en `BOUW:` en vervang ze.
   - *Beschrijving*: 3–5 stappen vanuit het team, zonder de oplossing; "Achter de schermen"
     legt de techniek uit. Pas `duur_min`, `teamgrootte` en `materiaal` aan in `opdracht.json`.
   - *Spel*: bouw het station in het linkerpaneel. Laat het codeslot en de resetknop staan.
     Gebruik `/opdrachten/assets/opdracht.js` (`checkCode`, `unveil`, `markSolved`, `whoami`).
     Camera-opdrachten: `.stage` met `video`, een `canvas` en `.hud`.
   - *Beheer*: de oplossing stap voor stap, wat je terugzet tussen twee teams, en elke
     printable in `opdracht.json → printables` (paden onder `beheer/`).
   - *Printables*: één `<section class="sheet">` per A4-blad, maten in mm, print op 100 %.
   - Spelers zien `beheer/` nooit: link er niet naar vanaf de beschrijving of het spel.
   - Moet de spelpagina een Howest-login hebben (bv. om een configuratie uit te lezen)? Zet
     `"login": {"spel": "howest"}`. Het beheer is altijd `"admin"`.

5. **Huisstijl, zonder uitzonderingen.**
   - Elke pagina laadt alleen `/opdrachten/assets/huisstijl.css` (die haalt ook de fonts op).
   - Kleuren via `var(--ink)`, `var(--accent)`, `var(--tint-…)` enz. Geen nieuwe hexkleuren,
     geen `rgb()`, geen eigen `font-family`. Een eigen `<style>` mag voor layout.
   - Bestaande bouwstenen: `.panel`, `.panel.dark`, `.board`, `.grid3`, `.steps`, `.facts`,
     `.cta`, `.action`, `.ghost`, `.chip`, `.stage`, `.hud`, `.note`, `.secret`, `.printables`, `.sheet`.
   - Ontbreekt er echt iets? Voeg het toe aan `huisstijl.css` (voor iedereen), niet aan één pagina.
   - Kleuren in canvas-JS (AR-overlays) mogen, maar haal ze uit hetzelfde palet.

6. **De repository is publiek.** Geen leesbare codes, oplossingen, e-mailadressen of sleutels
   in een bestand of commitboodschap. Codes: `python3 tools/opdracht-hash.py <id> <code>`.
   Andere geheime tekst (aanwijzingen, antwoorden) in base64 en met `unveil()` tonen.
   De adminlijst staat in een Kubernetes-Secret, niet hier.

7. **Controleer en bekijk.**
   ```sh
   python3 tools/check-opdrachten.py      # moet 0 fouten geven
   python3 tools/serve.py                 # http://localhost:8741/opdrachten/<opleiding>/<id>/
   ```
   Bekijk beschrijving, spel, beheer en printables, ook op gsm-breedte (375 px). Lokaal is
   er geen login; op de site wel.

8. **Pull request.** Commit alleen de bestanden van deze opdracht (en eventueel
   `huisstijl.css`), push en open de PR:
   ```sh
   git add opdrachten/<opleiding>/
   git commit -m "Opdracht <ID>: <titel>"
   git push -u origin opdracht/<id>
   gh pr create --fill --base main
   ```
   Vul de checklist uit het PR-sjabloon in. Merge niet zelf. De uitrol naar de Rancher-site
   staat in `deploy/OPDRACHTEN.md` en gebeurt na de merge door wie de site beheert.

## Bestaande opdracht ombouwen

Heeft een opdracht maar één pagina (beschrijving en spel samen)? Laat het script een skelet
maken onder een tijdelijke id, verhuis het spel naar `spel/`, schrijf de beschrijving en het
beheer, verplaats printables naar `beheer/`, en hernoem naar de echte id. Gedeelde code van
een opleiding hoort in `opdrachten/<opleiding>/lib/` of `assets/`.
