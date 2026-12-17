// Headless browser driver over the Chrome DevTools Protocol (no npm packages).
// Collects console errors, uncaught exceptions and Content-Security-Policy violations.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { killTree } from './stack.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function findBrowser() {
  const cands = [];
  if (process.env.BROWSER_PATH) cands.push(process.env.BROWSER_PATH);
  if (process.platform === 'win32') {
    for (const base of [process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA]) {
      if (!base) continue;
      cands.push(path.join(base, 'Microsoft/Edge/Application/msedge.exe'), path.join(base, 'Google/Chrome/Application/chrome.exe'));
    }
  } else {
    for (const n of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) {
      for (const d of (process.env.PATH || '').split(path.delimiter)) if (d) cands.push(path.join(d, n));
    }
  }
  const found = cands.find((c) => { try { return fs.statSync(c).isFile(); } catch { return false; } });
  if (!found) throw new Error('No browser found. Set BROWSER_PATH to msedge, chrome or chromium.');
  return found;
}

export async function launch() {
  const exe = findBrowser();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'semy-web-browser-'));
  // CI runners on Linux do not allow the browser's own sandbox (no unprivileged user namespaces), and their /dev/shm is small.
  // The pages under test are our own, served from this machine, so the sandbox is switched off there and only there.
  const ciLinux = process.platform === 'linux' && !!process.env.CI;
  const child = spawn(exe, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-extensions',
    '--disable-background-networking', '--remote-allow-origins=*', '--remote-debugging-port=0', `--user-data-dir=${dir}`,
    ...(ciLinux ? ['--no-sandbox', '--disable-dev-shm-usage'] : []), 'about:blank'],
  { stdio: ['ignore', 'ignore', 'pipe'] });
  let errText = '';
  child.stderr.on('data', (d) => { if (errText.length < 4000) errText += d; });
  const portFile = path.join(dir, 'DevToolsActivePort');
  const t0 = Date.now();
  while (!fs.existsSync(portFile)) {
    if (child.exitCode !== null) throw new Error('browser exited early: ' + errText.trim().slice(-600));
    if (Date.now() - t0 > 20000) { killTree(child); throw new Error('browser did not open a debugging port: ' + errText.trim().slice(-600)); }
    await sleep(100);
  }
  const port = Number(fs.readFileSync(portFile, 'utf8').split('\n')[0]);
  const stop = async () => {
    killTree(child);
    await new Promise((r) => (child.exitCode !== null ? r() : child.once('exit', r)));
    for (let i = 0; i < 10; i++) { try { fs.rmSync(dir, { recursive: true, force: true }); break; } catch { await sleep(300); } }
  };
  return { exe, port, stop };
}

export async function connect(port) {
  let list = [];
  for (let i = 0; i < 50 && !list.some((x) => x.type === 'page'); i++) { list = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); if (!list.some((x) => x.type === 'page')) await sleep(100); }
  const ws = new WebSocket(list.find((x) => x.type === 'page').webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', () => j(new Error('devtools socket'))); });
  let id = 0; const pend = new Map(); const waiters = [];
  const errors = [], csp = [], expected = [];
  const classify = (text) => {
    if (/__CSP__|Content Security Policy|Content-Security-Policy|Refused to (apply|load|execute|connect|frame|create|run)/i.test(text)) csp.push(text);
    else errors.push(text);
  };
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pend.has(m.id)) { const { res, rej } = pend.get(m.id); pend.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); return; }
    for (const w of waiters.slice()) if (w.name === m.method) { waiters.splice(waiters.indexOf(w), 1); w.res(m.params); }
    if (m.method === 'Runtime.exceptionThrown') classify('EXC ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
    else if (m.method === 'Runtime.consoleAPICalled') {
      const text = m.params.args.map((a) => a.value ?? a.description).join(' ');
      if (text.startsWith('__CSP__')) csp.push(text);
      else if (m.params.type === 'error') classify('CONSOLE ' + text);
    } else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') classify('LOG ' + m.params.entry.text + ' ' + (m.params.entry.url || ''));
  });
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pend.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable'); await send('DOM.enable');
  // Report every CSP violation as a console line the helper recognises. Runs before page scripts on every page.
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `document.addEventListener('securitypolicyviolation', function (e) { console.log('__CSP__ ' + e.violatedDirective + ' blocked ' + (e.blockedURI || 'inline') + ' at ' + e.documentURI + ' ' + (e.sample || '')); });` });

  const api = {
    errors, csp, sleep, send,
    // Console errors that a step is expected to cause (for example a deliberate 404). Matched against the error text.
    expect(re) { expected.push(re); },
    unexpected() { return errors.filter((t) => !expected.some((re) => re.test(t))); },
    async ev(expr) {
      const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text) + ' :: ' + expr.slice(0, 120));
      return r.result.value;
    },
    async goto(url) {
      const loaded = new Promise((res) => waiters.push({ name: 'Page.loadEventFired', res }));
      await send('Page.navigate', { url });
      await Promise.race([loaded, sleep(10000)]);
    },
    async waitFor(expr, ms = 8000) {
      const t = Date.now();
      while (Date.now() - t < ms) { try { if (await api.ev(`!!(${expr})`)) return true; } catch { /* page still loading */ } await sleep(100); }
      throw new Error('timeout waiting: ' + expr);
    },
    async set(sel, v) { await api.ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}); if(!e) throw new Error('no '+${JSON.stringify(sel)}); e.value=${JSON.stringify(String(v))}; e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true}));})()`); },
    async click(sel) { await api.ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}); if(!e) throw new Error('no '+${JSON.stringify(sel)}); e.click();})()`); },
    async files(sel, paths) { const d = await send('DOM.getDocument'); const n = await send('DOM.querySelector', { nodeId: d.root.nodeId, selector: sel }); await send('DOM.setFileInputFiles', { nodeId: n.nodeId, files: paths }); },
    async text(sel) { return api.ev(`document.querySelector(${JSON.stringify(sel)})?.textContent ?? null`); },
    async viewport(w) { await send('Emulation.setDeviceMetricsOverride', { width: w, height: 900, deviceScaleFactor: 1, mobile: w < 500 }); await sleep(250); },
    async overflowX() { return api.ev('document.documentElement.scrollWidth - document.documentElement.clientWidth'); },
    // Screenshot at 1280 and 390 px, only when a directory is given.
    async shot(dir, name) {
      if (!dir) return;
      fs.mkdirSync(dir, { recursive: true });
      for (const w of [1280, 390]) {
        await api.viewport(w);
        const h = await api.ev('Math.max(document.documentElement.scrollHeight, 600)');
        const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: w, height: Math.min(h, 4000), scale: 1 } });
        fs.writeFileSync(path.join(dir, `${name}-${w}.png`), Buffer.from(r.data, 'base64'));
      }
      await api.viewport(1280);
    },
    close() { try { ws.close(); } catch { /* already closed */ } }
  };
  await api.viewport(1280);
  return api;
}
