// Test servers, one set per spec file:
//  1. the real local API server (portal/api/local.mjs) on a free port with a fresh, empty data folder;
//  2. a small static + proxy server in front of it. It serves the built pages (dist), forwards /api and /_local to the
//     API and adds the Content-Security-Policy header of CONTRACT section 15 to every response.
import http from 'node:http';
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const WEB_APP = path.resolve(here, '..', '..');
export const PORTAL = path.resolve(WEB_APP, '..');
const API = path.join(PORTAL, 'api');
/** The built pages. WEB_DIST picks another build folder (relative to portal/web-app). */
export const DIST = path.resolve(WEB_APP, process.env.WEB_DIST || 'dist');

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => { const { port } = s.address() as net.AddressInfo; s.close(() => resolve(port)); });
  });
}
function killTree(child: ChildProcess) {
  if (child.exitCode !== null || child.pid === undefined) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  else child.kill('SIGKILL');
}

export interface Api { base: string; dataDir: string; stop(): Promise<void> }
export async function startApi(): Promise<Api> {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'semy-web-test-'));
  const dataDir = path.join(tmp, 'data');
  fs.mkdirSync(dataDir);
  const port = await freePort();
  const child = spawn(process.execPath, [path.join(API, 'local.mjs')], {
    env: { ...process.env, PORT: String(port), LOCAL_DATA_DIR: dataDir }, stdio: ['ignore', 'pipe', 'pipe'], cwd: API,
  });
  let log = '';
  child.stdout!.on('data', (d) => { log += d; });
  child.stderr!.on('data', (d) => { log += d; });
  const base = `http://127.0.0.1:${port}`;
  const t0 = Date.now();
  for (;;) {
    if (child.exitCode !== null) throw new Error('local API exited early: ' + log);
    try { if ((await fetch(base + '/api/config')).ok) break; } catch { /* not up yet */ }
    if (Date.now() - t0 > 15000) { killTree(child); throw new Error('local API did not start: ' + log); }
    await new Promise((r) => setTimeout(r, 100));
  }
  return {
    base, dataDir,
    async stop() {
      killTree(child);
      await new Promise<void>((r) => (child.exitCode !== null ? r() : child.once('exit', () => r())));
      fs.rmSync(tmp, { recursive: true, force: true });
    },
  };
}

function contractCsp(): string {
  const md = fs.readFileSync(path.join(PORTAL, 'CONTRACT.md'), 'utf8');
  const m = /```\s*\n(default-src[^`]*?)```/.exec(md);
  if (!m) throw new Error('CONTRACT.md: CSP block (section 15) not found');
  return m[1].replace(/\s*\n\s*/g, ' ').trim();
}
const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.pdf': 'application/pdf',
};

export interface ProxyState {
  /** What /api/config reports as "env". Set 'poc' or 'test' to see both page variants. */
  env: 'poc' | 'test';
  /** 'off' makes every /samples/* answer 404. */
  samples: 'on' | 'off';
  csp: string;
  /** How often each path was asked for. */
  hits: Record<string, number>;
}
export interface Proxy { origin: string; state: ProxyState; stop(): Promise<void> }

export async function startProxy(apiBase: string): Promise<Proxy> {
  if (!fs.existsSync(path.join(DIST, 'index.html'))) throw new Error(`No built pages in ${DIST}. Run "npm run build" in portal/web-app first.`);
  const port = await freePort();
  const origin = `http://127.0.0.1:${port}`;
  const apiOrigin = new URL(apiBase).origin;
  // Uploads go to the local API's /_local/upload. The proxy rewrites the API origin to its own in /api JSON, so the
  // pages upload to `origin`, and that is what replaces <data bucket>.s3... in the header.
  const csp = contractCsp().replace('https://<data bucket>.s3.ap-southeast-2.amazonaws.com', origin);
  const state: ProxyState = { env: 'test', samples: 'on', csp, hits: {} };
  const samples = path.join(PORTAL, 'samples');

  const send = (res: http.ServerResponse, code: number, headers: Record<string, string>, body?: Buffer | string) => {
    res.writeHead(code, { 'content-security-policy': csp, 'cache-control': 'no-store', ...headers });
    res.end(body);
  };
  const notFound = (res: http.ServerResponse) => send(res, 404, { 'content-type': 'text/plain; charset=utf-8' }, 'Tidak dijumpai');
  const under = (root: string, rel: string) => {
    const f = path.resolve(root, '.' + rel);
    return f === root || f.startsWith(root + path.sep) ? f : null;
  };
  const sendFile = (res: http.ServerResponse, file: string | null) => {
    if (!file || !fs.existsSync(file) || !fs.statSync(file).isFile()) return false;
    send(res, 200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' }, fs.readFileSync(file));
    return true;
  };

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url!, origin);
      const p = decodeURIComponent(url.pathname);
      state.hits[p] = (state.hits[p] || 0) + 1;
      if (p.startsWith('/api/') || p.startsWith('/_local/')) {
        const chunks: Buffer[] = [];
        for await (const c of req) chunks.push(c as Buffer);
        const headers: Record<string, string> = {};
        for (const k of ['authorization', 'content-type', 'accept']) if (req.headers[k]) headers[k] = String(req.headers[k]);
        const r = await fetch(apiBase + req.url, { method: req.method, headers, body: chunks.length ? Buffer.concat(chunks) : undefined });
        let body = Buffer.from(await r.arrayBuffer());
        const h: Record<string, string> = { 'content-type': r.headers.get('content-type') || 'application/octet-stream' };
        const cd = r.headers.get('content-disposition');
        if (cd) h['content-disposition'] = cd;
        if (p.startsWith('/api/') && h['content-type'].includes('json')) {
          let text = body.toString('utf8').split(apiOrigin).join(origin);
          if (p === '/api/config') text = JSON.stringify({ ...JSON.parse(text), env: state.env });
          body = Buffer.from(text);
        }
        send(res, r.status, h, body);
        return;
      }
      if (p.startsWith('/samples/')) {
        if (state.samples === 'off' || !sendFile(res, under(samples, p.slice('/samples'.length)))) notFound(res);
        return;
      }
      if (!sendFile(res, under(DIST, p.endsWith('/') ? p + 'index.html' : p))) notFound(res);
    } catch (e) {
      send(res, 502, { 'content-type': 'text/plain; charset=utf-8' }, 'proxy: ' + (e as Error).message);
    }
  });
  await new Promise<void>((r) => server.listen(port, '127.0.0.1', () => r()));
  return { origin, state, stop: () => new Promise<void>((r) => { server.closeAllConnections?.(); server.close(() => r()); }) };
}
