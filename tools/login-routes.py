#!/usr/bin/env python3
"""Schrijft de Caddy-loginregels voor alle opdrachten, uit de manifests.

  python3 tools/login-routes.py > login-routes.caddy

Vaste regel: elke /opdrachten/<opleiding>/<id>/beheer/ vraagt een admin-login.
Per opdracht met "login": {"spel": "howest"} vraagt /spel/ een Howest-login.
De uitrol (zie deploy/OPDRACHTEN.md) importeert dit bestand in de Caddyfile.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
howest = []
for m in sorted((ROOT / "opdrachten").glob("*/*/opdracht.json")):
    data = json.loads(m.read_text())
    if data.get("login", {}).get("spel") == "howest":
        base = f"/opdrachten/{data['opleiding']}/{data['id']}/spel"
        howest += [base, base + "/*"]

print("# gegenereerd door tools/login-routes.py: niet met de hand aanpassen")
print("@caf_admin path_regexp caf_admin ^/opdrachten/[a-z]+/[a-z]+[0-9]+/beheer(/.*)?$")
print("@caf_howest path " + (" ".join(howest) if howest else "/__geen_howest_routes__"))
