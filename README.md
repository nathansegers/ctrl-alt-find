# ctrl · alt · find: banner-AR

Web-AR voor de Howest-opleidingsbanners (SEM, MCT, CTAI, IOT, WDD). De QR-code op de voet
(rechtsonder) opent de pagina én is het AR-anker: de pagina herkent de QR in het camerabeeld,
berekent daaruit de positie van de banner (1 m × 2 m) en tekent de 3D-inhoud erop en errond.
De QR moet maar één keer gescand worden:

- **Android (Chrome, WebXR `immersive-ar`):** de pagina leest de QR uit het camerabeeld
  (`camera-access`), neemt 10 scans terwijl je hand licht beweegt en fit daaruit samen de positie
  en draaiing van een rechtopstaande banner (zwaartekracht = verticaal). Daarna staat de banner vast
  in de wereldruimte (XR-anker) en kun je vrij rondlopen. Zonder `camera-access` richt je een ring
  op de voet van de banner en tik je om te plaatsen (`hit-test`).
- **iPhone / zonder WebXR:** de QR wordt via de camera gescand en daarna vastgehouden met de
  gyroscoop. Draaien wordt gevolgd, stappen niet.

`?noxr` forceert de camera-modus, ook op Android.

Elke banner toont onder het Howest-logo één cijfer (`digit` in de bannerpagina). Na de vijfde
gescande opleiding verschijnt daaronder de hint in welke volgorde de 5 cijfers moeten staan.
Die volgorde staat licht versleuteld in `ORDER_HINT` in `general/banner/ar.js`; aanmaken in de
browserconsole met `btoa(['ctai','mct','iot','sem','wdd'].reverse().join(','))`.
De voortgang staat in `localStorage` van het toestel; `?reset` wist ze.

## Opdrachten toevoegen

Elke opdracht staat onder `opdrachten/<opleiding>/<id>/` en heeft altijd drie delen: een
**beschrijving** (`index.html`), een **spel** (`spel/`) en een **beheerpagina met printables**
(`beheer/`, enkel na admin-login). Alle pagina's gebruiken één huisstijl:
`opdrachten/assets/huisstijl.css`.

Met Claude Code doet de skill [`nieuwe-opdracht`](.claude/skills/nieuwe-opdracht/SKILL.md) het
hele traject, van skelet tot pull request. Zonder Claude:

```sh
python3 tools/nieuwe-opdracht.py --opleiding mct --id mct4 --titel "…" --samenvatting "…" --code 1234
python3 tools/check-opdrachten.py   # ook in GitHub Actions bij elke PR
python3 tools/serve.py              # http://localhost:8741/opdrachten/
```

De repository is publiek: codes alleen als hash (`tools/opdracht-hash.py`). Uitrol en login:
[deploy/OPDRACHTEN.md](deploy/OPDRACHTEN.md).

## Structuur

| Pad | Wat |
| --- | --- |
| `general/banner/<id>/` | bannerpagina met config (naam, kleuren, eilanden, codefragment) |
| `general/banner/ar.js` | gedeelde engine: QR-tracking, pose, three.js-scène |
| `general/banner/qr.html` | printbare QR-codes, basis-URL instelbaar |
| `index.html` | overzicht van de voortgang op dit toestel |

| `general/banner/vendor/` | three.js 0.169.0, jsQR 1.4.0, qrcode-generator 1.4.4 (gelijk aan npm) en de fonts: geen externe requests |

Live op **https://ctrl-alt-find.local.ai-lab.dev/general/banner/&lt;id&gt;/** (Kubernetes, AI Lab-cluster,
campusnetwerk) als onderdeel van de bredere ctrl-alt-find-site. GitHub Pages was de eerste testomgeving.
Alle paden zijn relatief (behalve de link "← Overzicht" naar `/#banners`).

## Maten afstellen

Standaard in `LAYOUT` (ar.js), per pagina via `layout`, of tijdelijk via de URL:

| Param | Standaard | Betekenis |
| --- | --- | --- |
| `laag` | alles | overlay: `alles` (tweeling op de banner + elementen rondom), `rondom` (echte banner zichtbaar, enkel de elementen ernaast), `uit` (niets). Ook via de knop *Overlay* in beeld; de keuze wordt onthouden. |
| `qrsize` | auto | zijde van de QR zonder witrand (m); `auto` = Brother-sticker op 24 mm TZe (128 dots @ 180 dpi), berekend uit de URL-lengte: 15,7 mm voor GitHub-URL's, 14,0 mm voor `mct.ctrl-alt-find.ai-lab.dev` |
| `qrx`, `qry` | 0.95, 0.04 | middelpunt QR vanaf linksonder banner (m) |
| `logox`, `logoy` | 0.5, 1.82 | middelpunt Howest-logo (m) |
| `codey` | logoy − 0.18 | hoogte van de codepanel (m) |
| `fov` | 66 | horizontale FOV camera (graden) |
| `calib` | – | toont 10 cm-raster, QR-kader en logo-ankerpunt |
| `preview` | – | start meteen de weergave zonder camera |
| `reset` | – | wist de voortgang op dit toestel |

## Beheer

- **Code** (`index.html`, `general/`): beheerd in de Claude-sessie van Nathan. Wijzigingen aan
  de AR-engine en de bannerpagina's gaan daar langs.
- **Deployment** (naar `ctrl-alt-find.local.ai-lab.dev`, namespace `shared-app-ctrl-alt-find-*`): door Codex. Zet deploymentbestanden
  (Dockerfile, Helm/Kubernetes-manifests, CI) in een eigen map zoals `deploy/` of in
  `.github/workflows/`, en wijzig de broncode niet. De site is volledig statisch zonder buildstap:
  serveer `general/banner/` zoals hij is; de vendor-bestanden staan al in de repo, dus
  vendoren tijdens de deploy is niet meer nodig. Alle paden zijn relatief, dus `/general/banner/<id>/` werkt
  op elk domein (let op de afsluitende `/`).

## Interactieve elementen

Elke banner heeft 6 tikbare eilanden (`islands` in `general/banner/<id>/index.html`, iconen in `general/banner/elements.js`). Elk icoon heeft een eigen tikanimatie; ontdekte eilanden krijgen een ✓ en tellen mee in *ontdekt x/6* (localStorage, gewist met `?reset`).
