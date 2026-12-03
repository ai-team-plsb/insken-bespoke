#!/usr/bin/env python3
"""Build the SEMy2030 prototype site from the page snapshots.

Input:  prototype/snapshot/*.html  (pages fetched from https://semy.com.my/)
        prototype/src/**            (SEMY 2030 agent + prototype helpers)
Output: prototype/site/            (static site, serve with `python3 prototype/serve.py`)

Usage:
  python3 prototype/build.py                              # site served at the domain root (local, Codespaces)
  python3 prototype/build.py --base /insken-bespoke --out _site   # GitHub Pages project site

The snapshots keep their absolute https://semy.com.my/wp-content/... asset URLs,
so the browser loads the original CSS, JS, fonts and images and the pages look
identical to the live site. Only page links, trackers, reCAPTCHA and
Cloudflare's email obfuscation are rewritten. Every page gets a "PROTOTAIP"
bar so the copy cannot be mistaken for the official site.
"""
import argparse
import hashlib
import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SNAP = ROOT / "snapshot"
SRC = ROOT / "src"

LIVE = "https://semy.com.my"

# Set by main(): URL prefix the site is served under ("" or e.g. "/insken-bespoke")
BASE = ""

# Live page path -> local path (before BASE is added)
PAGE_MAP = {
    "log-masuk": "/log-masuk/",
    "permohonan": "/permohonan/",
    "pendaftaran": "/pendaftaran/",
    "lupa-kata-laluan": "/lupa-kata-laluan/",
    # Logged-in area of the live site: send to the SEMY 2030 agent in the prototype
    "komuniti/dashboard-saringan": "/semy-2030/",
    "komuniti/senarai-permohonan": "/semy-2030/",
}

PROTO_BAR = (
    '<div class="s360-protobar" role="note"><strong>PROTOTAIP</strong> — bukan laman rasmi SEMy2030 / INSKEN. '
    'Untuk tujuan demonstrasi sahaja; jangan masukkan maklumat sebenar.</div>'
)

# reCAPTCHA v3 stand-in so the original form scripts keep working offline
RECAPTCHA_STUB = (
    "<script>window.grecaptcha={ready:function(f){f()},"
    "execute:function(){return Promise.resolve('prototype-token')}};</script>"
)


def u(path: str) -> str:
    """Site URL for a root-relative path, e.g. u('/semy-2030/') -> '/insken-bespoke/semy-2030/'."""
    return BASE + path


def v(name: str) -> str:
    """Content fingerprint for cache-busting: any change to the file gives it a new URL,
    so browsers never reuse an old copy after an update."""
    return hashlib.sha1((SRC / "semy-360" / name).read_bytes()).hexdigest()[:10]


def asset(name: str) -> str:
    return f'{u("/assets/proto/" + name)}?v={v(name)}'


def head_inject() -> str:
    return (
        '<meta name="robots" content="noindex, nofollow">\n'
        f'<script>window.SEMY_BASE = "{BASE}";</script>\n'
        f'<link rel="stylesheet" href="{asset("semy360.css")}">\n'
    )


def body_inject() -> str:
    return (
        f'<script src="{asset("mock-forms.js")}"></script>\n'
        f'<script src="{asset("launcher.js")}"></script>\n'
    )


def redirect_page(target: str, title: str, keep_query: bool = False) -> str:
    js = f'<script>location.replace("{target}"{" + location.search + location.hash" if keep_query else ""})</script>'
    return (f'<!DOCTYPE html><meta charset="utf-8"><title>{title}</title>{js}'
            f'<meta http-equiv="refresh" content="0; url={target}"><a href="{target}">{title}</a>')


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
        html = re.sub(rf'href="{re.escape(LIVE)}/{re.escape(live_path)}/?"', f'href="{u(local)}"', html)
    html = html.replace(f'href="{LIVE}/#', f'href="{u("/")}#')
    html = re.sub(rf'href="{re.escape(LIVE)}/?"', f'href="{u("/")}"', html)

    # 5. Prototype bar + assets
    html = re.sub(r"(<body[^>]*>)", lambda m: m.group(1) + "\n" + PROTO_BAR, html, count=1)
    html = html.replace("</head>", head_inject() + "</head>", 1)
    idx = html.rfind("</body>")
    html = html[:idx] + body_inject() + html[idx:]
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
        body_inject(),
        f'<script src="{asset("semy360-agent.js")}"></script>\n'
        f'<script src="{asset("semy360-cases.js")}"></script>\n'
        f'<script src="{asset("semy360-app.js")}"></script>\n' + body_inject())
    return html


def main() -> None:
    global BASE
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--base", default="", help='URL prefix the site is served under, e.g. "/insken-bespoke" (default: none)')
    ap.add_argument("--out", default=str(ROOT / "site"), help="output folder (default: prototype/site)")
    args = ap.parse_args()
    BASE = "/" + args.base.strip("/") if args.base.strip("/") else ""
    out = Path(args.out).resolve()

    def write(path: Path, text: str) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")
        print(f"  wrote {path.relative_to(out)}")

    if out.exists():
        shutil.rmtree(out)
    out.mkdir(parents=True)

    pages = {
        "index.html": "index.html",
        "log-masuk.html": "log-masuk/index.html",
        "pendaftaran.html": "pendaftaran/index.html",
        "lupa-kata-laluan.html": "lupa-kata-laluan/index.html",
    }
    built = {}
    for snap, dest in pages.items():
        built[snap] = transform((SNAP / snap).read_text(encoding="utf-8"))
        write(out / dest, built[snap])

    # /permohonan/ redirects to /log-masuk/ on the live site
    write(out / "permohonan" / "index.html", redirect_page(u("/log-masuk/"), "Log Masuk"))

    write(out / "semy-2030" / "index.html", semy360_page(built["index.html"]))
    # Old address from earlier builds: keep shared links working (query string kept, e.g. ?mode=pegawai)
    write(out / "semy-360" / "index.html", redirect_page(u("/semy-2030/"), "SEMY 2030", keep_query=True))
    # Unknown addresses go to the homepage (GitHub Pages serves 404.html for them)
    write(out / "404.html", redirect_page(u("/"), "SEMy2030"))

    assets = out / "assets" / "proto"
    assets.mkdir(parents=True, exist_ok=True)
    for f in (SRC / "semy-360").iterdir():
        if f.suffix in (".js", ".css"):
            shutil.copy(f, assets / f.name)
            print(f"  copied {f.name}")
    print(f"Done (base: '{BASE or '/'}'). Serve with: python3 prototype/serve.py")


if __name__ == "__main__":
    main()
