#!/usr/bin/env python3
"""Controleert dat elke opdracht volledig is en de huisstijl volgt.

  python3 tools/check-opdrachten.py            (exit 1 bij fouten)

Per opdracht (opdrachten/<opleiding>/<id>/):
  - opdracht.json met de verplichte velden, id en opleiding gelijk aan de mappen;
  - index.html  = beschrijvingspagina, linkt naar spel/;
  - spel/index.html = spelpagina;
  - beheer/index.html = beheerpagina (altijd achter de admin-login, login.beheer = "admin");
  - minstens één printable onder beheer/, en elke printable in het manifest bestaat;
  - een kaart op opdrachten/<opleiding>/index.html.
Huisstijl, voor elk HTML- en CSS-bestand onder opdrachten/ (behalve assets/ en banners/):
  - elke pagina laadt /opdrachten/assets/huisstijl.css, lang="nl-BE", viewport;
  - geen andere lettertypes of externe stylesheets;
  - kleuren in CSS alleen uit het palet van huisstijl.css of via var(--…).
Draait in GitHub Actions bij elke PR (.github/workflows/opdrachten.yml); alleen standaardbibliotheek.
"""
import base64, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OPD = ROOT / "opdrachten"
SHARED = {"assets", "banners"}          # geen opleiding
SHARED_IN_OPLEIDING = {"assets", "lib", "vendor"}  # gedeelde code binnen een opleiding
HUISSTIJL = "/opdrachten/assets/huisstijl.css"
TINTS = {"lime", "lilac", "coral", "sky", "sand"}

errors, warnings = [], []
err = lambda p, m: errors.append(f"{p.relative_to(ROOT)}: {m}")
warn = lambda p, m: warnings.append(f"{p.relative_to(ROOT)}: {m}")

def meta_pagina(text):
    m = re.search(r'<meta\s+name="ctrl-alt-find:pagina"\s+content="([a-z]+)"', text)
    return m.group(1) if m else None

def palette():
    css = (OPD / "assets/huisstijl.css").read_text()
    cols = {c.lower() for c in re.findall(r"#[0-9a-fA-F]{3,8}\b", css)}
    return cols | {"#fff", "#ffffff", "#000", "#000000"}

PALET = palette() if (OPD / "assets/huisstijl.css").exists() else set()

def check_css(path, css):
    for m in re.finditer(r"#[0-9a-fA-F]{3,8}\b", css):
        c = m.group(0).lower()
        if c not in PALET and c[:7] not in PALET:  # alfavarianten van paletkleuren mogen
            err(path, f"kleur {c} zit niet in het palet van huisstijl.css (gebruik var(--…))")
    if re.search(r"\b(rgb|hsl)a?\(", css):
        err(path, "rgb()/hsl() in CSS: gebruik de paletkleuren uit huisstijl.css")
    for m in re.finditer(r"font-family\s*:\s*([^;}\"]+)", css):
        if not re.fullmatch(r"\s*(var\(--font-[a-z]+\)|inherit)\s*", m.group(1)):
            err(path, f"font-family '{m.group(1).strip()}': gebruik var(--font-body|display|mono)")
    if re.search(r"@import|@font-face", css):
        err(path, "@import/@font-face: lettertypes komen enkel uit huisstijl.css")

def check_html(path, text, verwacht=None):
    if HUISSTIJL not in text:
        err(path, f"laadt {HUISSTIJL} niet")
    if 'lang="nl-BE"' not in text:
        err(path, 'mist <html lang="nl-BE">')
    if 'name="viewport"' not in text:
        err(path, "mist de viewport-meta")
    for href in re.findall(r'<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"', text):
        if href.startswith(("http:", "https:", "//")) or "fonts." in href:
            err(path, f"externe stylesheet {href}")
    for block in re.findall(r"<style[^>]*>(.*?)</style>", text, re.S):
        check_css(path, block)
    for st in re.findall(r'style="([^"]*)"', text):
        check_css(path, st)
    if verwacht and meta_pagina(text) != verwacht:
        err(path, f'mist <meta name="ctrl-alt-find:pagina" content="{verwacht}">')

def check_manifest(d, opl):
    p = d / "opdracht.json"
    try:
        m = json.loads(p.read_text())
    except Exception as e:
        err(p, f"geen geldige JSON ({e})"); return None
    for k in ("id", "opleiding", "titel", "samenvatting", "tint", "duur_min", "teamgrootte", "materiaal", "login", "code", "printables", "status"):
        if k not in m: err(p, f"veld '{k}' ontbreekt")
    if m.get("id") != d.name: err(p, f"id '{m.get('id')}' ≠ mapnaam '{d.name}'")
    if m.get("opleiding") != opl: err(p, f"opleiding '{m.get('opleiding')}' ≠ map '{opl}'")
    if m.get("tint") not in TINTS: err(p, f"tint moet een van {sorted(TINTS)} zijn")
    if m.get("status") not in ("concept", "klaar"): err(p, "status: concept of klaar")
    login = m.get("login") or {}
    if login.get("beheer") != "admin": err(p, 'login.beheer moet "admin" zijn')
    if login.get("spel") not in ("geen", "howest"): err(p, 'login.spel: "geen" of "howest"')
    code = m.get("code") or {}
    if not re.fullmatch(r"[0-9a-f]{64}", str(code.get("hash", ""))):
        err(p, "code.hash moet een SHA-256 zijn (tools/opdracht-hash.py)")
    try:
        base64.b64decode(code.get("beloning", ""), validate=True)
    except Exception:
        err(p, "code.beloning moet base64 zijn (tools/opdracht-hash.py)")
    for k, v in m.items():  # niets dat op een leesbare code lijkt
        if k in ("code",): continue
        if isinstance(v, str) and re.search(r"\b(code|wachtwoord|oplossing)\s*[:=]\s*\S+", v, re.I):
            err(p, f"veld '{k}' lijkt een leesbare code te bevatten; de repo is publiek")
    pr = m.get("printables") or []
    if not pr: err(p, "minstens één printable nodig (beheer/…)")
    for f in pr:
        fp = d / f
        if not f.startswith("beheer/"): err(p, f"printable {f} moet onder beheer/ staan (admin-login)")
        elif not fp.exists(): err(p, f"printable {f} bestaat niet")
        else: check_html(fp, fp.read_text(), "printable")
    return m

def main():
    if not OPD.exists():
        print("geen map opdrachten/"); return 0
    if not (OPD / "assets/huisstijl.css").exists():
        err(OPD, "assets/huisstijl.css ontbreekt")
    n = 0
    for opl_dir in sorted(p for p in OPD.iterdir() if p.is_dir() and p.name not in SHARED):
        opl = opl_dir.name
        index = opl_dir / "index.html"
        page = index.read_text() if index.exists() else ""
        if not page: err(opl_dir, "index.html (overzicht van de opleiding) ontbreekt")
        else: check_html(index, page, "opleiding")
        for d in sorted(p for p in opl_dir.iterdir() if p.is_dir() and p.name not in SHARED_IN_OPLEIDING):
            n += 1
            if not (d / "opdracht.json").exists():
                err(d, "geen opdracht.json: elke map onder een opleiding is een opdracht (of zet gedeelde code in assets/ of lib/)")
                continue
            check_manifest(d, opl)
            for rel, soort in (("index.html", "beschrijving"), ("spel/index.html", "spel"), ("beheer/index.html", "beheer")):
                f = d / rel
                if not f.exists(): err(d, f"{rel} ({soort}pagina) ontbreekt"); continue
                text = f.read_text()
                check_html(f, text, soort)
                if soort == "beschrijving" and 'href="spel/"' not in text:
                    err(f, 'de beschrijving linkt niet naar de spelpagina (href="spel/")')
                if soort in ("beschrijving", "spel") and "beheer/" in text:
                    warn(f, "linkt naar beheer/; spelers hebben daar geen toegang")
            if page and f'href="{d.name}/"' not in page:
                err(index, f'geen kaart voor {d.name} (href="{d.name}/")')
    # huisstijl in alle overige bestanden van de opdrachten
    for f in OPD.rglob("*"):
        rel = f.relative_to(OPD).parts
        if not f.is_file() or rel[0] in SHARED or "vendor" in rel: continue
        if f.suffix == ".css": check_css(f, f.read_text())
        elif f.suffix == ".html" and not meta_pagina(f.read_text()): check_html(f, f.read_text())
    for w in warnings: print("let op:", w)
    for e in errors: print("FOUT:", e)
    print(f"{n} opdracht(en) gecontroleerd, {len(errors)} fout(en), {len(warnings)} waarschuwing(en)")
    return 1 if errors else 0

if __name__ == "__main__":
    sys.exit(main())
