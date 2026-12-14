// Build the public GitHub Pages copy of the demo into publish/dist (same pattern as D:\Pepperlabs\KBS\publish\build_pages.py).
//
// Starts server.mjs on a spare port and crawls it from /home/: every page already opened locally (so it is in
// site-cache/) plus every asset those pages load. The public copy is a clearly labelled demo:
// - "not an official site" bar on every page, [Prototaip] titles, noindex
// - the site lives under /insken-prototype-demo/, so root-absolute URLs get that prefix
// - /__ai/* calls go to the public backend tunnel set in __ai/config.js (written by publish/start-public.ps1)
// Nothing local is copied except widget.js: no server code, .env, coaches.json or directory.json.
//
// Run:  node publish/build-pages.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = path.resolve(import.meta.dirname, '..');
const DIST = path.join(ROOT, 'publish', 'dist');
const REPO = 'insken-prototype-demo', BASE = `/${REPO}/`;
const PORT = 3999, LOCAL = `http://localhost:${PORT}`;
const VERSION = Date.now(); // cache-bust: Pages caches files for 10 min
try { process.loadEnvFile(path.join(ROOT, '.env')); } catch {}

const DEMO_JS = `// Public demo mode (added by publish/build-pages.mjs).
(() => {
  const BASE = '${BASE}';
  const API = (window.INSKEN_API || '').replace(/\\/$/, '');
  const css = document.createElement('style');
  css.textContent = '.demo-bar{position:relative;z-index:100000;background:#b02a2a;color:#fff;text-align:center;padding:8px 12px;font:13px/1.4 Poppins,system-ui,sans-serif}.demo-ai{margin-left:10px;opacity:.85}.demo-ai.on{opacity:1}';
  document.head.append(css);
  document.body.insertAdjacentHTML('afterbegin', '<div class="demo-bar" role="note"><b>PROTOTAIP DEMO</b> — bukan laman rasmi INSKEN. Jangan masukkan maklumat peribadi sebenar. <span class="demo-ai"></span></div>');

  // Site links are root-absolute (/biskaunselor/), including the ones the AI returns; on Pages the site lives under BASE.
  const fix = () => document.querySelectorAll('a[href^="/"]').forEach(a => {
    const h = a.getAttribute('href');
    if (!h.startsWith('//') && !h.startsWith(BASE)) a.setAttribute('href', BASE + h.slice(1));
  });
  fix(); new MutationObserver(fix).observe(document.body, { childList: true, subtree: true });

  // GitHub Pages is static: send /__ai/* to the public backend tunnel. If it is not set or not reachable
  // (ngrok answers with an HTML error page), answer with a clear message instead.
  const offline = () => new Response(JSON.stringify({ error: 'Ciri AI sedang luar talian. Cuba lagi nanti.' }), { status: 503, headers: { 'content-type': 'application/json' } });
  const realFetch = window.fetch.bind(window);
  window.fetch = (url, opts = {}) => {
    const u = String(url), i = u.indexOf('/__ai/');
    if (i < 0) return realFetch(url, opts);
    if (!API) return Promise.resolve(offline());
    const headers = { ...(opts.headers || {}), 'ngrok-skip-browser-warning': '1' }; // skip ngrok's interstitial page
    return realFetch(API + u.slice(i), { ...opts, headers }).then(r => /json/.test(r.headers.get('content-type')) ? r : offline(), offline);
  };
  const status = document.querySelector('.demo-ai');
  fetch('/__ai/status').then(r => r.ok, () => false).then(on => { status.textContent = on ? '● AI dalam talian' : '○ AI luar talian'; status.classList.toggle('on', on); });
})();
`;

const NOT_FOUND = `<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex, nofollow"><meta name="viewport" content="width=device-width">
<title>[Prototaip] Tiada dalam demo</title>
<style>body{font:16px/1.6 system-ui,sans-serif;max-width:560px;margin:15vh auto;padding:0 20px;color:#013238}a{color:#8a6d3b}</style>
<h1>Halaman ini tiada dalam demo</h1>
<p>Prototaip ini hanya memuatkan sebahagian halaman INSKEN. <a href="${BASE}home/">Kembali ke laman utama demo</a> atau <a id="real" href="https://www.insken.gov.my/">buka halaman sebenar di insken.gov.my</a>.</p>
<script>document.getElementById('real').href = 'https://www.insken.gov.my' + location.pathname.replace(/^\\/${REPO}/, '') + location.search;</script>
`;

const README = `# INSKEN AI prototype (demo)

A design prototype of an AI layer on top of insken.gov.my: a chat assistant, BisKaunselor matching,
a business health check, program suggestions and a partner finder over the Direktori Usahawan.

**This is not an official site and is not affiliated with INSKEN.** Only some pages are included.
AI features work only while the demo backend is online.
`;

// ---- start a private copy of the proxy and wait for it ----
const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), PUBLIC_MODE: '' }, stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let i = 0; ; i++) {
  try { if ((await fetch(LOCAL + '/__ai/widget.js')).ok) break; } catch {}
  if (i > 50) throw new Error('server.mjs did not start on port ' + PORT);
  await new Promise(r => setTimeout(r, 200));
}

// ---- crawl ----
const cached = u => fs.existsSync(path.join(ROOT, 'site-cache', crypto.createHash('sha1').update(u).digest('hex')));
const isAsset = p => /\.\w{1,5}$/.test(p);
const files = new Map(); // served path -> { type, body }
const seen = new Set(['/home/']), queue = ['/home/'];
const add = u => {
  u = u.replace(/&amp;/g, '&');
  const p = new URL(u, LOCAL).pathname;
  if (seen.has(p) || !(isAsset(p) || cached(u))) return; // pages: only ones opened locally; assets: all
  seen.add(p); queue.push(u);
};
const REF = /(?<=[\s"'(=,])\/(?![/\\])[^\s"'()<>,\\]*/g; // root-absolute paths, not //host
while (queue.length) {
  const u = queue.shift();
  const r = await fetch(LOCAL + u, { redirect: 'manual' });
  if (r.status !== 200) { console.warn(`skip ${r.status} ${u}`); continue; }
  const type = r.headers.get('content-type') || '';
  const body = Buffer.from(await r.arrayBuffer());
  const p = decodeURIComponent(new URL(u, LOCAL).pathname);
  files.set(p.endsWith('/') ? p + 'index.html' : /html/.test(type) && !isAsset(p) ? p + '/index.html' : p, { type, body });
  if (!/html|css/.test(type)) continue;
  const text = body.toString('utf8');
  for (const [m] of text.matchAll(REF)) add(m);
  if (/css/.test(type)) for (const [, m] of text.matchAll(/url\(\s*['"]?(?!data:|https?:|\/|#)([^'")]+)/g)) { const x = new URL(m, LOCAL + u); add(x.pathname + x.search); }
}
server.kill();

// ---- rewrite for the /insken-prototype-demo/ base ----
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const SEGS = [...new Set([...files.keys()].map(f => f.split('/')[1]))];
// "/wp-content/..." and JSON-escaped "\/wp-content\/..." -> with the base; only first segments we actually publish
const PATHS = new RegExp(`(?<=^|[\\s"'(=,])(\\\\?/)(${SEGS.map(esc).join('|')})(?=[\\\\/"'?#)\\s,]|$)`, 'gm');
const WIDGET = '<script src="/__ai/widget.js" defer></script>';
for (const [f, x] of files) {
  if (!/html|css|javascript/.test(x.type)) continue;
  let t = x.body.toString('utf8');
  if (/html/.test(x.type)) {
    if (!t.includes(WIDGET)) throw new Error('widget tag missing in ' + f);
    t = t.replace(/<head[^>]*>/i, '$&<meta name="robots" content="noindex, nofollow">')
      .replace(/<title>/i, '$&[Prototaip] ')
      .replace(WIDGET, ['config', 'demo'].map(n => `<script src="/__ai/${n}.js?v=${VERSION}"></script>`).join('') + WIDGET.replace('.js', `.js?v=${VERSION}`))
      .replace(/((?:href|action)=["'])\/(?=["'])/g, `$1${BASE}`);
  }
  x.body = Buffer.from(t.replace(PATHS, (m, sl, seg) => `${sl}${REPO}${sl}${seg}`));
}

// ---- write ----
const cfg = path.join(DIST, '__ai', 'config.js'); // keep the tunnel address written by start-public.ps1
const config = fs.existsSync(cfg) ? fs.readFileSync(cfg) : "window.INSKEN_API = '';  // set by publish/start-public.ps1\n";
fs.mkdirSync(DIST, { recursive: true });
for (const e of fs.readdirSync(DIST)) if (e !== '.git') fs.rmSync(path.join(DIST, e), { recursive: true, force: true }); // keep the publishing repo
files.set('/__ai/config.js', { body: config });
files.set('/__ai/demo.js', { body: DEMO_JS });
files.set('/index.html', { body: `<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex, nofollow"><meta http-equiv="refresh" content="0; url=home/"><a href="home/">INSKEN prototaip</a>\n` });
files.set('/404.html', { body: NOT_FOUND });
files.set('/README.md', { body: README });
files.set('/robots.txt', { body: 'User-agent: *\nDisallow: /\n' });
files.set('/.nojekyll', { body: '' }); // Jekyll would drop the __ai folder
const key = process.env.OMNIROUTE_API_KEY;
for (const [f, x] of files) {
  // guard: the API key never ships in the public copy
  if (key && String(x.body).includes(key)) throw new Error('API key found in ' + f);
  const dest = path.join(DIST, f);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, x.body);
}
const pages = [...files.keys()].filter(f => f.endsWith('/index.html'));
console.log(`built ${DIST}: ${files.size} files, ${pages.length} pages\n  ${pages.map(f => f.slice(0, -10)).join(' ')}\n  prefixed: ${SEGS.join(' ')}`);
