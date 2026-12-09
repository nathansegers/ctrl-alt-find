#!/usr/bin/env python3
"""Lokale proefserver met dezelfde paden als op Rancher.

  python3 tools/serve.py [poort]   → http://localhost:8741/opdrachten/

  /opdrachten/banners/...  -> general/banner/...
  /opdrachten/...          -> opdrachten/...

Alleen voor schermproeven: hier is er geen login, ook niet op beheer/.
"""
import http.server, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MAP = [("/opdrachten/banners/", ROOT / "general/banner"), ("/opdrachten/", ROOT / "opdrachten")]

class Handler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        path = path.split("?", 1)[0].split("#", 1)[0]
        for prefix, base in MAP:
            if path.startswith(prefix):
                target = (base / path[len(prefix):]).resolve()
                if target == base.resolve() or base.resolve() in target.parents:
                    return str(target)
        return str(ROOT / "__niet_gevonden__")

    def do_GET(self):
        if self.path.split("?")[0] in ("/", "/opdrachten"):
            self.send_response(302)
            self.send_header("Location", "/opdrachten/")
            self.end_headers()
            return
        super().do_GET()

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

Handler.extensions_map[".js"] = "text/javascript"
port = int(sys.argv[1]) if len(sys.argv) > 1 else 8741
print(f"http://localhost:{port}/opdrachten/")
http.server.ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
