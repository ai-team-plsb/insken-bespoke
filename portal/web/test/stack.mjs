// Test servers for browser.mjs:
//  1. the real local API server (portal/api/local.mjs) on a free port with a fresh, empty data folder;
//  2. a tiny static + proxy server in front of it that serves portal/web, forwards /api and /_local to the API
//     and adds the Content-Security-Policy header of CONTRACT section 15 to every response.
import http from 'node:http';
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const WEB = path.resolve(here, '..');
export const PORTAL = path.resolve(WEB, '..');
const API = path.join(PORTAL, 'api');

export function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
  });
}

export function killTree(child) {
  if (!child || child.exitCode !== null || child.pid === undefined) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  else child.kill('SIGKILL');
}

// ---------------------------------------------------------------- 1. local API with a private data folder
// local.mjs fixes its data folder to portal/api/.local-data. If it does not read a data-folder variable, run a patched
// copy of its own source (read at run time, so it follows the real file): same code, other folder. portal/api is not edited.
export async function startApi() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'semy-web-test-'));
  const dataDir = path.join(tmp, 'data');
  fs.mkdirSync(dataDir);
  const port = await freePort();
  const src = fs.readFileSync(path.join(API, 'local.mjs'), 'utf8');
  const envName = /process\.env\.(DATA_DIR|LOCAL_DATA_DIR|LOCAL_DATA)\b/.exec(src)?.[1];
  let script = path.join(API, 'local.mjs'), patched = false;
  const env = { ...process.env, PORT: String(port) };
  if (envName) env[envName] = dataDir;
  else {
    let s = src;
    const must = (from, to) => { if (!s.includes(from)) throw new Error(`local.mjs changed: cannot find ${from}`); s = s.split(from).join(to); };
    must("path.join(here, '.local-data')", JSON.stringify(dataDir));
    must('import.meta.url', JSON.stringify(pathToFileURL(path.join(API, 'local.mjs')).href));
    must("from './", `from '${pathToFileURL(API).href}/`);
    script = path.join(tmp, 'local-test.mjs');
    fs.writeFileSync(script, s);
    patched = true;
  }
  const child = spawn(process.execPath, [script], { env, stdio: ['ignore', 'pipe', 'pipe'], cwd: API });
  let log = '';
  child.stdout.on('data', (d) => { log += d; });
  child.stderr.on('data', (d) => { log += d; });
  const base = `http://127.0.0.1:${port}`;
  const t0 = Date.now();
  for (;;) {
    if (child.exitCode !== null) throw new Error('local API exited early: ' + log);
    try { if ((await fetch(base + '/api/config')).ok) break; } catch { /* not up yet */ }
    if (Date.now() - t0 > 15000) { killTree(child); throw new Error('local API did not start: ' + log); }
    await new Promise((r) => setTimeout(r, 100));
  }
  return {
    base, port, dataDir, tmp, patched,
    async stop() {
      killTree(child);
      await new Promise((r) => (child.exitCode !== null ? r() : child.once('exit', r)));
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  };
}

// ---------------------------------------------------------------- 2. static + proxy with the CSP header
function contractCsp() {
  const md = fs.readFileSync(path.join(PORTAL, 'CONTRACT.md'), 'utf8');
  const m = /```\s*\n(default-src[^`]*?)```/.exec(md);
  if (!m) throw new Error('CONTRACT.md: CSP block (section 15) not found');
  return m[1].replace(/\s*\n\s*/g, ' ').trim();
}
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.pdf': 'application/pdf' };

// opts: sampleDirs = [dir, ...] searched in order for /samples/*.
export async function startProxy(apiBase, opts = {}) {
  const port = await freePort();
  const origin = `http://127.0.0.1:${port}`;
  const apiOrigin = new URL(apiBase).origin;
  // Uploads go to the local API's /_local/upload. The proxy rewrites the API origin to its own in /api JSON, so the pages
  // upload to `origin`, and that is what replaces <data bucket>.s3... in the header.
  const csp = contractCsp().replace('https://<data bucket>.s3.ap-southeast-2.amazonaws.com', origin);
  if (csp.includes('<') || /script-src[^;]*unsafe-/.test(csp) || !/script-src 'self'/.test(csp)) throw new Error('unexpected CSP: ' + csp);
  const state = { env: undefined, envAdded: false, samples: 'on', csp, origin, hits: {} };

  function send(res, code, headers, body) {
    res.writeHead(code, { 'content-security-policy': csp, 'cache-control': 'no-store', ...headers });
    res.end(body);
  }
  function sendFile(res, file) {
    let data; try { data = fs.readFileSync(file); } catch { return false; }
    send(res, 200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' }, data);
    return true;
  }
  function under(root, rel) {
    const f = path.resolve(root, '.' + rel);
    return f === root || f.startsWith(root + path.sep) ? f : null;
  }
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, origin);
      const p = decodeURIComponent(url.pathname);
      state.hits[p] = (state.hits[p] || 0) + 1;
      if (p.startsWith('/api/') || p.startsWith('/_local/')) {
        const chunks = []; for await (const c of req) chunks.push(c);
        const headers = {};
        for (const k of ['authorization', 'content-type', 'accept']) if (req.headers[k]) headers[k] = req.headers[k];
        const r = await fetch(apiBase + req.url, { method: req.method, headers, body: chunks.length ? Buffer.concat(chunks) : undefined });
        let body = Buffer.from(await r.arrayBuffer());
        const h = { 'content-type': r.headers.get('content-type') || 'application/octet-stream' };
        for (const k of ['content-disposition']) if (r.headers.get(k)) h[k] = r.headers.get(k);
        if (p.startsWith('/api/') && h['content-type'].includes('json')) {
          let text = body.toString('utf8').split(apiOrigin).join(origin);
          if (p === '/api/config') {
            const c = JSON.parse(text);
            if (c.env === undefined) state.envAdded = true; // stand-in: the API did not send "env" yet
            if (state.env !== undefined) c.env = state.env; else if (c.env === undefined) c.env = 'test';
            text = JSON.stringify(c);
          }
          body = Buffer.from(text);
        }
        send(res, r.status, h, body);
        return;
      }
      if (p.startsWith('/samples/')) {
        if (state.samples === 'off') { send(res, 404, { 'content-type': 'text/plain; charset=utf-8' }, 'Tidak dijumpai'); return; }
        for (const d of opts.sampleDirs || []) { const f = under(d, p.slice('/samples'.length)); if (f && fs.existsSync(f) && fs.statSync(f).isFile()) { sendFile(res, f); return; } }
        send(res, 404, { 'content-type': 'text/plain; charset=utf-8' }, 'Tidak dijumpai');
        return;
      }
      const f = under(WEB, p.endsWith('/') ? p + 'index.html' : p);
      if (f && !f.startsWith(path.join(WEB, 'test')) && sendFile(res, f)) return;
      send(res, 404, { 'content-type': 'text/plain; charset=utf-8' }, 'Tidak dijumpai');
    } catch (e) {
      send(res, 502, { 'content-type': 'text/plain; charset=utf-8' }, 'proxy: ' + e.message);
    }
  });
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  return { origin, state, stop: () => new Promise((r) => { server.closeAllConnections?.(); server.close(() => r()); }) };
}
