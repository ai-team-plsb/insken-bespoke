#!/usr/bin/env python3
"""Build the SEMy2030 prototype site from the page snapshots.

Input:  prototype/snapshot/*.html  (pages fetched from https://semy.com.my/)
        prototype/src/**            (SEMY 2030 agent + prototype helpers)
Output: prototype/site/            (static site, serve with `python3 -m http.server`)

The snapshots keep their absolute https://semy.com.my/wp-content/... asset URLs,
so the browser loads the original CSS, JS, fonts and images and the pages look
identical to the live site. Only page links, trackers, reCAPTCHA and
Cloudflare's email obfuscation are rewritten.
"""
import hashlib
import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SNAP = ROOT / "snapshot"
SRC = ROOT / "src"
OUT = ROOT / "site"

LIVE = "https://semy.com.my"

# Live page path -> local path
PAGE_MAP = {
    "log-masuk": "/log-masuk/",
    "permohonan": "/permohonan/",
    "pendaftaran": "/pendaftaran/",
    "lupa-kata-laluan": "/lupa-kata-laluan/",
    # Logged-in area of the live site: send to the SEMY 2030 agent in the prototype
    "komuniti/dashboard-saringan": "/semy-2030/",
    "komuniti/senarai-permohonan": "/semy-2030/",
}

def v(name: str) -> str:
    """Content fingerprint for cache-busting: any change to the file gives it a new URL,
    so browsers (and the Codespaces proxy) never reuse an old copy after an update."""
    return hashlib.sha1((SRC / "semy-360" / name).read_bytes()).hexdigest()[:10]


HEAD_INJECT = (
    '<meta name="robots" content="noindex, nofollow">\n'
    f'<link rel="stylesheet" href="/assets/proto/semy360.css?v={v("semy360.css")}">\n'
)
BODY_INJECT = (
    f'<script src="/assets/proto/mock-forms.js?v={v("mock-forms.js")}"></script>\n'
    f'<script src="/assets/proto/launcher.js?v={v("launcher.js")}"></script>\n'
)

# reCAPTCHA v3 stand-in so the original form scripts keep working offline
RECAPTCHA_STUB = (
    "<script>window.grecaptcha={ready:function(f){f()},"
    "execute:function(){return Promise.resolve('prototype-token')}};</script>"
)


def cf_decode(hexstr: str) -> str:
    """Decode a Cloudflare email-protection string."""
    key = int(hexstr[:2], 16)
    return "".join(chr(int(hexstr[i:i + 2], 16) ^ key) for i in range(2, len(hexstr), 2))


def transform(html: str) -> str:
    # 1. Google Tag Manager (script + noscript iframe)
    html = re.sub(r"<!-- Google Tag Manager -->.*?<!-- End Google Tag Manager -->", "", html, flags=re.S)
    html = re.sub(r"<!-- Google Tag Manager \(noscript\) -->.*?<!-- End Google Tag Manager \(noscript\) -->", "", html, flags=re.S)
    html = re.sub(r"<noscript><iframe src=\"https://www\.googletagmanager\.com/.*?</noscript>", "", html, flags=re.S)

    # 2. reCAPTCHA -> stub
    html = re.sub(r'<script src="https://www\.google\.com/recaptcha/api\.js[^"]*"></script>', RECAPTCHA_STUB, html)

    # 3. Cloudflare email obfuscation -> plain mailto links
    html = re.sub(
        r'<span class="__cf_email__" data-cfemail="([0-9a-f]+)">\[email&#160;protected\]</span>',
        lambda m: cf_decode(m.group(1)), html)
    html = re.sub(r'href="/cdn-cgi/l/email-protection#([0-9a-f]+)"',
                  lambda m: f'href="mailto:{cf_decode(m.group(1)).replace("mailto:", "")}"', html)
    html = re.sub(r'<script data-cfasync="false" src="/cdn-cgi/scripts/[^"]*email-decode\.min\.js"></script>', "", html)

    # 4. Page links -> local pages (asset URLs under wp-content / wp-includes stay absolute)
    for live_path, local in PAGE_MAP.items():
        html = re.sub(rf'href="{re.escape(LIVE)}/{re.escape(live_path)}/?"', f'href="{local}"', html)
    html = html.replace(f'href="{LIVE}/#', 'href="/#')
    html = re.sub(rf'href="{re.escape(LIVE)}/?"', 'href="/"', html)

    # 5. Prototype assets
    html = html.replace("</head>", HEAD_INJECT + "</head>", 1)
    idx = html.rfind("</body>")
    html = html[:idx] + BODY_INJECT + html[idx:]
    return html


def semy360_page(home_html: str) -> str:
    """SEMY 2030 page: homepage header/footer around the agent app."""
    start_marker = '<main id="main" class="site-main">'
    end_marker = "</main><!-- #main -->"
    a = home_html.index(start_marker) + len(start_marker)
    b = home_html.index(end_marker)
    app = (SRC / "semy-360" / "app.html").read_text(encoding="utf-8")
    html = home_html[:a] + "\n" + app + "\n" + home_html[b:]

    # No "Permohonan Kini Percuma" popup on the agent page
    html = re.sub(r'<div id="sgm-announcement-popup-overlay".*?</style>', "", html, count=1, flags=re.S)

    html = re.sub(r"<title>.*?</title>", "<title>SEMY 2030 &#8211; SEMy2030</title>", html, count=1, flags=re.S)
    html = html.replace('class="home page-template-default', 'class="semy360-page page-template-default', 1)
    html = html.replace(
        BODY_INJECT,
        f'<script src="/assets/proto/semy360-agent.js?v={v("semy360-agent.js")}"></script>\n'
        f'<script src="/assets/proto/semy360-cases.js?v={v("semy360-cases.js")}"></script>\n'
        f'<script src="/assets/proto/semy360-app.js?v={v("semy360-app.js")}"></script>\n' + BODY_INJECT)
    return html


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")
    print(f"  wrote {path.relative_to(ROOT)}")


def main() -> None:
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir()

    pages = {
        "index.html": "index.html",
        "log-masuk.html": "log-masuk/index.html",
        "pendaftaran.html": "pendaftaran/index.html",
        "lupa-kata-laluan.html": "lupa-kata-laluan/index.html",
    }
    built = {}
    for snap, dest in pages.items():
        built[snap] = transform((SNAP / snap).read_text(encoding="utf-8"))
        write(OUT / dest, built[snap])

    # /permohonan/ redirects to /log-masuk/ on the live site
    write(OUT / "permohonan" / "index.html",
          '<!DOCTYPE html><meta charset="utf-8"><meta http-equiv="refresh" content="0; url=/log-masuk/">'
          '<title>Permohonan</title><a href="/log-masuk/">Log Masuk</a>')

    write(OUT / "semy-2030" / "index.html", semy360_page(built["index.html"]))
    # Old address from earlier builds: keep shared links working (query string kept, e.g. ?mode=pegawai)
    write(OUT / "semy-360" / "index.html",
          '<!DOCTYPE html><meta charset="utf-8"><title>SEMY 2030</title>'
          '<script>location.replace("/semy-2030/" + location.search + location.hash)</script>'
          '<meta http-equiv="refresh" content="0; url=/semy-2030/"><a href="/semy-2030/">SEMY 2030</a>')

    assets = OUT / "assets" / "proto"
    assets.mkdir(parents=True, exist_ok=True)
    for f in (SRC / "semy-360").iterdir():
        if f.suffix in (".js", ".css"):
            shutil.copy(f, assets / f.name)
            print(f"  copied {f.name}")
    print("Done. Serve with: python3 -m http.server 8080 -d prototype/site")


if __name__ == "__main__":
    main()
