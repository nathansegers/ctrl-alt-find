#!/usr/bin/env python3
"""Zet een nieuwe opdracht klaar vanuit de sjablonen van de skill nieuwe-opdracht.

  python3 tools/nieuwe-opdracht.py --opleiding mct --id mct4 --titel "Titel" \\
      --samenvatting "Eén of twee zinnen voor het team." --code 4719 [--tint sky] \\
      [--opleiding-naam "Multimedia & Creatieve Technologie"]

Maakt opdrachten/<opleiding>/<id>/ met opdracht.json, beschrijving (index.html),
spel/, beheer/ en een printable, en zet een kaart op opdrachten/<opleiding>/index.html.
De code komt alleen als hash en base64 in opdracht.json terecht.
"""
import argparse, html, json, re, shutil, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TPL = ROOT / ".claude/skills/nieuwe-opdracht/templates"
sys.path.insert(0, str(ROOT / "tools"))
from importlib import import_module
hashmod = import_module("opdracht-hash")

NAMEN = {"mct": "Multimedia & Creatieve Technologie", "ctai": "Creative Tech & AI"}
TINTS = ["lime", "lilac", "coral", "sky", "sand"]

def fill(text, v):
    for k, val in v.items():
        text = text.replace("{{" + k + "}}", val)
    left = re.findall(r"\{\{[A-Z_]+\}\}", text)
    if left:
        sys.exit(f"onvervangen plaatshouders: {sorted(set(left))}")
    return text

def main():
    a = argparse.ArgumentParser()
    a.add_argument("--opleiding", required=True)
    a.add_argument("--id", required=True)
    a.add_argument("--titel", required=True)
    a.add_argument("--samenvatting", required=True)
    a.add_argument("--code", required=True)
    a.add_argument("--tint", choices=TINTS)
    a.add_argument("--opleiding-naam")
    o = a.parse_args()
    opl, oid = o.opleiding.lower(), o.id.lower()
    if not re.fullmatch(r"[a-z]+", opl) or not re.fullmatch(r"[a-z]+\d+", oid):
        sys.exit("opleiding = letters (mct), id = letters + cijfer (mct4)")
    dest = ROOT / "opdrachten" / opl / oid
    if dest.exists():
        sys.exit(f"{dest.relative_to(ROOT)} bestaat al")
    naam = o.opleiding_naam or NAMEN.get(opl)
    odir = ROOT / "opdrachten" / opl
    if not naam and not (odir / "index.html").exists():
        sys.exit(f"geef --opleiding-naam voor de nieuwe opleiding '{opl}'")
    n_bestaand = len([p for p in odir.glob("*/opdracht.json")]) if odir.exists() else 0
    tint = o.tint or TINTS[n_bestaand % len(TINTS)]
    h = hashmod.hash_code(oid, o.code)
    esc = lambda s: html.escape(s, quote=True)
    v = {"ID": oid, "ID_UPPER": oid.upper(), "OPLEIDING": opl, "OPLEIDING_UPPER": opl.upper(),
         "OPLEIDING_NAAM": esc(naam or opl.upper()), "TITEL": esc(o.titel), "SAMENVATTING": esc(o.samenvatting),
         "TINT": tint, "CODE_HASH": h, "BELONING_B64": hashmod.b64(o.code.strip().upper())}

    for src in sorted((TPL / "opdracht").rglob("*")):
        if src.is_file():
            out = dest / src.relative_to(TPL / "opdracht")
            out.parent.mkdir(parents=True, exist_ok=True)
            text = src.read_text()
            if src.name == "opdracht.json":  # JSON: tekst met json.dumps, niet html-escaped
                jv = dict(v, TITEL=json.dumps(o.titel)[1:-1], SAMENVATTING=json.dumps(o.samenvatting)[1:-1])
                out.write_text(fill(text, jv))
            else:
                out.write_text(fill(text, v))

    index = odir / "index.html"
    if not index.exists():
        index.write_text(fill((TPL / "opleiding.html").read_text(), v))
    page = index.read_text()
    kaart = fill((TPL / "kaart.html").read_text(), v)
    if f'href="{oid}/"' not in page:
        if "</nav>" not in page:
            sys.exit(f"{index.relative_to(ROOT)} heeft geen <nav class=\"missions\">; voeg de kaart zelf toe")
        page = page.replace("    </nav>", kaart + "    </nav>", 1)
        index.write_text(page)

    print(f"klaar: {dest.relative_to(ROOT)}/  (+ kaart op {index.relative_to(ROOT)})")
    print("volgende stap: vul de SCHRIJF/BOUW-plekken in, dan python3 tools/check-opdrachten.py")

if __name__ == "__main__":
    main()
