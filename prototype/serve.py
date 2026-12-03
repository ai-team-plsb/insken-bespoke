#!/usr/bin/env python3
"""Serve the prototype (prototype/site) with no-cache headers.

`python3 -m http.server` sends no Cache-Control header, so browsers guess and can
keep showing an old page for hours after an update. This server tells them to
check with the server on every load (unchanged files still come back as a quick
304 Not Modified).

Usage:  python3 prototype/serve.py [port]      (default port 8080)
"""
import functools
import http.server
import pathlib
import sys

SITE = pathlib.Path(__file__).resolve().parent / "site"


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


def main() -> None:
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
    handler = functools.partial(NoCacheHandler, directory=str(SITE))
    with http.server.ThreadingHTTPServer(("", port), handler) as httpd:
        print(f"SEMY 2030 prototype: http://localhost:{port}/  (serving {SITE})", flush=True)
        httpd.serve_forever()


if __name__ == "__main__":
    main()
