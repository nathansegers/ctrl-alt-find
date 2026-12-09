#!/usr/bin/env python3
"""Hash en base64 voor een opdrachtcode, zoals /opdrachten/assets/opdracht.js ze controleert.

  python3 tools/opdracht-hash.py mct4 4719          → hash + beloning (base64)
  python3 tools/opdracht-hash.py mct4 4719 --json   → {"hash": …, "beloning": …}

De repository is publiek: zet nooit de code zelf in een bestand, alleen deze waarden.
"""
import base64, hashlib, json, sys

def hash_code(opdracht_id: str, code: str) -> str:
    return hashlib.sha256(f"ctrl-alt-find/{opdracht_id}/{code.strip().upper()}".encode()).hexdigest()

def b64(text: str) -> str:
    return base64.b64encode(text.encode()).decode()

if __name__ == "__main__":
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    oid, code = sys.argv[1], sys.argv[2]
    out = {"hash": hash_code(oid, code), "beloning": b64(code.strip().upper())}
    print(json.dumps(out) if "--json" in sys.argv else f"hash:     {out['hash']}\nbeloning: {out['beloning']}")
