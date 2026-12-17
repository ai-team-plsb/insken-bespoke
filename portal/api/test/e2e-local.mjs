// End-to-end run over HTTP against local.mjs: node test/e2e-local.mjs
// Starts the local server on port 8799 itself. Skipped when picked up by `node --test`.
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createBody } from './helpers.mjs';

if (process.env.NODE_TEST_CONTEXT) process.exit(0);

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 8799, BASE = `http://127.0.0.1:${PORT}`;
const server = spawn(process.execPath, ['local.mjs'], { cwd: root, env: { ...process.env, PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((resolve, reject) => {
  server.stdout.on('data', (d) => String(d).includes('tempatan') && resolve());
  server.on('exit', (c) => reject(new Error('server keluar ' + c)));
  setTimeout(() => reject(new Error('server tidak bermula')), 10000);
});

const P = 'Bearer local:pemohon@contoh.my', S = 'Bearer local-staf:staf@insken.my';
async function api(method, url, { body, auth } = {}) {
  const r = await fetch(BASE + url, { method, headers: { ...(auth ? { authorization: auth } : {}), ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  return { status: r.status, body: text ? JSON.parse(text) : null };
}
const step = (s) => console.log('ok  ' + s);

try {
  const cfg = await api('GET', '/api/config');
  assert.equal(cfg.status, 200); assert.equal(cfg.body.local, true); step('config');

  const b = createBody();
  const chk = await api('POST', '/api/check', { body: { profil: b.profil, kewangan: b.kewangan } });
  assert.equal(chk.status, 200); assert.equal(chk.body.sesuai, true); step('check');

  const c = await api('POST', '/api/applications', { body: b, auth: P });
  assert.equal(c.status, 201); const id = c.body.id; step('create ' + id);

  for (const u of c.body.uploads) {
    const form = new FormData();
    for (const [k, v] of Object.entries(u.fields)) form.append(k, v);
    form.append('file', new Blob([Buffer.from('%PDF-1.4 contoh')], { type: u.fields['Content-Type'] }), 'f.pdf');
    const r = await fetch(u.url, { method: 'POST', body: form });
    assert.equal(r.status, 204, 'upload ' + u.slot);
  }
  step('upload ' + c.body.uploads.length + ' dokumen');

  const sub = await api('POST', `/api/applications/${id}/submit`, { auth: P });
  assert.equal(sub.body.status, 'DIHANTAR'); step('submit');

  assert.equal((await api('GET', '/api/admin/applications', { auth: P })).status, 403);
  const list = await api('GET', '/api/admin/applications', { auth: S });
  assert.ok(list.body.items.some((i) => i.id === id)); step('list as staff');

  const scr = await api('POST', `/api/admin/applications/${id}/screen`, { auth: S });
  assert.equal(scr.status, 202);
  let rec;
  for (let i = 0; i < 40; i++) {
    rec = (await api('GET', `/api/admin/applications/${id}`, { auth: S })).body.record;
    if (rec.status === 'DISARING') break;
    await new Promise((r) => setTimeout(r, 250));
  }
  assert.equal(rec.status, 'DISARING', rec.saringanRalat || rec.status);
  step('screen -> DISARING, tier ' + rec.saringan.kadSkor.tahapLayak);

  const dec = await api('POST', `/api/admin/applications/${id}/decision`, { auth: S, body: { kategori: rec.saringan.kadSkor.tahapLayak, catatan: 'e2e', jumlahDisalurkan: 1500 } });
  assert.equal(dec.body.record.status, 'DISAHKAN'); step('decision');

  const rep = await api('POST', `/api/admin/applications/${id}/report`, { auth: S });
  assert.equal(rep.status, 200);
  const pdf = Buffer.from(await (await fetch(rep.body.pdf)).arrayBuffer());
  const pptx = Buffer.from(await (await fetch(rep.body.pptx)).arrayBuffer());
  assert.equal(pdf.subarray(0, 4).toString(), '%PDF'); assert.equal(pptx.subarray(0, 2).toString(), 'PK');
  step(`report pdf ${pdf.length} B, pptx ${pptx.length} B`);

  assert.equal((await api('PUT', '/api/admin/budget', { auth: S, body: { jumlahBajet: 10000 } })).status, 200);
  const bud = await api('GET', '/api/admin/budget', { auth: S });
  assert.equal(bud.body.jumlahBajet, 10000); assert.ok(bud.body.jumlahDisalurkan >= 1500);
  assert.equal(bud.body.baki, bud.body.jumlahBajet - bud.body.jumlahDisalurkan); step('budget');

  const dash = await api('GET', '/api/admin/dashboard', { auth: S });
  assert.equal(dash.status, 200); assert.ok(dash.body.embedUrl); step('dashboard');
  console.log('E2E LULUS');
} catch (e) {
  console.error('E2E GAGAL:', e.message);
  process.exitCode = 1;
} finally {
  server.removeAllListeners('exit');
  server.kill();
}
