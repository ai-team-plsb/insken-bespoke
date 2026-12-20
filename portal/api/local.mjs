// Local server (CONTRACT 11): real handler, file store, fake Bedrock and Quick, and the web pages as static files.
// Binds 127.0.0.1 only. Auth: "Bearer local:<email>" (pemohon) or "Bearer local-staf:<email>" (staff).
import http from 'node:http';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHandler } from './src/index.mjs';
import { createFileStore } from './src/store.mjs';
import { createFakeAi, createFakeQuick, createFakeCognito } from './src/fakes.mjs';

const HOST = '127.0.0.1';
const PORT = Number(process.env.PORT || 8787);
const here = path.dirname(fileURLToPath(import.meta.url));
// The built React pages (portal/web-app/dist, after `npm run build` there) when they exist, otherwise the old static pages.
// WEB_DIR picks another folder.
const DIST = path.resolve(here, '..', 'web-app', 'dist');
const WEB = process.env.WEB_DIR ? path.resolve(process.env.WEB_DIR) : existsSync(path.join(DIST, 'index.html')) ? DIST : path.resolve(here, '..', 'web');
const SAMPLES = path.resolve(here, '..', 'samples');
const MAX_BODY = 5 * 1024 * 1024;
const BASE = `http://${HOST}:${PORT}`;

const store = createFileStore(process.env.LOCAL_DATA_DIR || path.join(here, '.local-data'), BASE);
const handler = createHandler({
  store, ai: createFakeAi(), quick: createFakeQuick({ embedUrl: `${BASE}/_local/quick` }), cognito: createFakeCognito({ lenient: true }),
  local: true, env: { ENV_NAME: 'test', DATA_BUCKET: 'local', AWS_REGION: 'ap-southeast-2', USER_POOL_ID: 'local', USER_POOL_CLIENT_ID: 'local' },
  invokeSelf: async (payload) => { setImmediate(() => handler(payload).catch(() => {})); }
});

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.webp': 'image/webp', '.woff2': 'font/woff2', '.pdf': 'application/pdf' };
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,200}$/;

function claimsFrom(auth) {
  const m = /^Bearer (local|local-staf):(.+)$/.exec(auth || '');
  if (!m || !EMAIL_RE.test(m[2])) return null;
  return { sub: `local-${m[2]}`, email: m[2], 'cognito:groups': m[1] === 'local-staf' ? '[staf]' : '' };
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []; let n = 0;
    req.on('data', (c) => { n += c.length; if (n > MAX_BODY) { reject(Object.assign(new Error('besar'), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

// Minimal multipart/form-data parser: text fields and one file part.
function parseMultipart(buf, contentType) {
  const m = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType || '');
  if (!m) return null;
  const sep = Buffer.from('--' + (m[1] || m[2]));
  const fields = {}; let file = null;
  let pos = buf.indexOf(sep);
  while (pos >= 0) {
    const start = pos + sep.length;
    if (buf.slice(start, start + 2).toString() === '--') break;
    const next = buf.indexOf(sep, start);
    if (next < 0) break;
    const part = buf.slice(start + 2, next - 2); // strip CRLF after boundary and before next
    const hEnd = part.indexOf('\r\n\r\n');
    if (hEnd >= 0) {
      const head = part.slice(0, hEnd).toString('utf8');
      const body = part.slice(hEnd + 4);
      const name = /name="([^"]*)"/.exec(head)?.[1];
      if (/filename="/.test(head)) { if (name === 'file') file = body; } else if (name) fields[name] = body.toString('utf8');
    }
    pos = next;
  }
  return { fields, file };
}

async function serveStatic(urlPath, res, root = WEB) {
  let rel = decodeURIComponent(urlPath);
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.resolve(root, '.' + rel);
  if (file !== root && !file.startsWith(root + path.sep)) { res.writeHead(403).end('Dilarang'); return; }
  try {
    const data = await readFile(file);
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' }).end(data);
  } catch { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Tidak dijumpai'); }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, BASE);
    if (url.pathname === '/_local/upload' && req.method === 'POST') {
      const mp = parseMultipart(await readBody(req), req.headers['content-type']);
      const r = mp ? await store.acceptUpload(mp.fields, mp.file) : { ok: false, status: 400, message: 'Format tidak sah.' };
      res.writeHead(r.status, { 'content-type': 'text/plain; charset=utf-8' }).end(r.ok ? undefined : r.message);
      return;
    }
    if (url.pathname === '/_local/get' && req.method === 'GET') {
      const f = await store.readSigned(url.searchParams);
      if (!f) { res.writeHead(403).end('Pautan tidak sah atau tamat tempoh.'); return; }
      res.writeHead(200, {
        'content-type': f.type || 'application/octet-stream',
        ...(f.filename ? { 'content-disposition': `attachment; filename="${f.filename.replace(/[^\w.-]/g, '_')}"` } : {})
      }).end(f.buffer);
      return;
    }
    if (url.pathname === '/_local/quick') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end('<p>Papan pemuka Quick (tiruan, mod tempatan).</p>');
      return;
    }
    if (url.pathname.startsWith('/api/')) {
      const body = req.method === 'GET' || req.method === 'HEAD' ? undefined : (await readBody(req)).toString('utf8');
      const claims = claimsFrom(req.headers.authorization);
      const out = await handler({
        rawPath: url.pathname, rawQueryString: url.search.slice(1), headers: req.headers, body,
        requestContext: { http: { method: req.method }, ...(claims ? { authorizer: { jwt: { claims } } } : {}) }
      });
      res.writeHead(out.statusCode, out.headers).end(out.body);
      return;
    }
    // Dokumen Contoh (CONTRACT 13): the deploy copies portal/samples to /samples/ on the test site.
    if (req.method === 'GET' && url.pathname.startsWith('/samples/')) { await serveStatic(url.pathname.slice('/samples'.length), res, SAMPLES); return; }
    if (req.method === 'GET') { await serveStatic(url.pathname, res); return; }
    res.writeHead(404).end();
  } catch (e) {
    res.writeHead(e?.status || 500, { 'content-type': 'application/json' }).end(JSON.stringify({ error: e?.status === 413 ? 'Data terlalu besar.' : 'Ralat dalaman.' }));
  }
});

// `npm run local -- --seed`: load the test seed data first (skipped when the data folder already holds applications).
if (process.argv.includes('--seed')) {
  const r = await handler({ action: 'seed-test' });
  console.log(r.skipped
    ? ('Data seed dilangkau: ' + r.applications + ' permohonan sedia ada (padam portal/api/.local-data untuk mula semula).')
    : ('Data seed dimuatkan: ' + r.applications + ' permohonan.'));
}

server.listen(PORT, HOST, () => console.log(`SEMy Portal POC tempatan: ${BASE}  (data: portal/api/.local-data)`));
