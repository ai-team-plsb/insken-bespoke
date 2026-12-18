// SEMy Portal POC API: one Lambda for every route (API Gateway HTTP API payload v2) plus two direct invocations.
import { randomInt } from 'node:crypto';
import { S, PROFILE_ALL, FINANCIAL_ALL, CHECK_FIELDS, KATEGORI, UPLOAD, BADAN_LOGIN, HAD_SALUR, kategoriLabel, tierInfo } from './rules.mjs';
import {
  HttpError, bad, cleanFields, cleanText, cleanNumber, cleanDokumen, parseGroups, requireId, isObject
} from './validation.mjs';
import { createS3Store } from './store.mjs';
import { createBedrockAi } from './ai.mjs';
import { createQuick } from './quick.mjs';
import { selfCheck } from './check.mjs';
import { daftar, masuk, orgOf, createCognito } from './auth.mjs';
import { runScreening } from './screening.mjs';
import { reportData, buildPptx, buildPdf } from './report.mjs';
import { rebuildQuick, budgetView, kategoriId, isDraft } from './tables.mjs';

const STATUS_LABEL = { DRAF: 'Draf', DIHANTAR: 'Dihantar', SARINGAN_BERJALAN: 'Dalam semakan', DISARING: 'Dalam semakan', DISAHKAN: 'Selesai disemak' };
const STALE_SCREEN_MS = 10 * 60 * 1000;
const PPTX_TYPE = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
const keyOf = (id) => `applications/${id}/record.json`;

const field = (f) => ({ key: f.key, label: f.label, type: f.type, options: f.options || [], ...(f.koperasiSahaja !== undefined ? { koperasiSahaja: !!f.koperasiSahaja } : {}) });

export function createHandler(deps) {
  const { store, ai, quick, invokeSelf, cognito } = deps;
  const env = deps.env || {};
  const local = !!deps.local;
  const envName = env.ENV_NAME || 'poc';
  const now = deps.now || (() => new Date());
  const modelExtract = env.MODEL_ID_EXTRACT || 'au.anthropic.claude-sonnet-5-5';

  const json = (status, body) => ({ statusCode: status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }, body: JSON.stringify(body) });

  async function allRecords() {
    const keys = (await store.listKeys('applications/')).filter((k) => k.endsWith('/record.json'));
    const out = [];
    for (const k of keys) { const r = await store.getJson(k); if (r) out.push(r); }
    return out;
  }
  async function afterChange() {
    try { await rebuildQuick(store, await allRecords()); }
    catch (e) { console.error('kemas kini jadual Quick gagal:', e?.name, e?.message); }
  }
  async function loadRecord(id) {
    const r = await store.getJson(keyOf(requireId(id)));
    if (!r) throw new HttpError(404, 'Permohonan tidak dijumpai.');
    return r;
  }
  const save = async (r) => { r.updatedAt = now().toISOString(); await store.putJson(keyOf(r.id), r); };

  function newId() {
    const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let s = ''; for (let i = 0; i < 6; i++) s += A[randomInt(A.length)];
    return `A-${now().toISOString().slice(0, 10).replace(/-/g, '')}-${s}`;
  }

  const config = () => ({
    env: envName, region: env.AWS_REGION || 'ap-southeast-2', userPoolId: env.USER_POOL_ID || '', userPoolClientId: env.USER_POOL_CLIENT_ID || '',
    tiers: S.TIERS.map(tierInfo), badanLogin: BADAN_LOGIN, hadSalur: HAD_SALUR,
    docSlots: S.DOC_SLOTS.map((d) => ({ id: d.id, label: d.label, wajib: d.wajib })),
    profileFields: PROFILE_ALL.map(field), financialFields: FINANCIAL_ALL.map(field),
    checkFields: CHECK_FIELDS, kategori: KATEGORI, upload: UPLOAD,
    ...(local ? { local: true } : {})
  });

  // ---- public / any user
  async function createApplication(user, body) {
    if (!isObject(body)) throw bad('Format data tidak sah.');
    const profil = cleanFields(PROFILE_ALL, body.profil);
    const kewangan = cleanFields(FINANCIAL_ALL, body.kewangan);
    if (!profil.negeri) throw bad('Negeri diperlukan.');
    if (!profil.bidang) throw bad('Bidang perniagaan diperlukan.');
    const sk = body.semakanKendiri;
    if (!isObject(sk) || typeof sk.sesuai !== 'boolean') throw bad('Semakan kendiri tidak sah.');
    const semakanKendiri = { sesuai: sk.sesuai, sebab: cleanText(sk.sebab, 'Sebab semakan kendiri') };
    const docs = cleanDokumen(body.dokumen);

    const id = newId();
    const t = now().toISOString();
    const dokumen = {}, uploads = [];
    for (const [slot, d] of docs) {
      const key = `applications/${id}/docs/${slot}`;
      dokumen[slot] = { key, ...d };
      const post = await store.presignPost(key, d.type, UPLOAD.maxBytes);
      uploads.push({ slot, url: post.url, fields: post.fields });
    }
    const org = await orgOf(store, user.sub);
    const record = {
      id, status: 'DRAF', createdAt: t, updatedAt: t, submittedAt: null,
      pemohon: { sub: user.sub, email: user.email, ...(org ? { jenis: org.jenis, no: org.no } : {}) }, profil, kewangan, semakanKendiri, dokumen,
      saringan: null, saringanRalat: null, keputusan: null, laporan: null
    };
    await store.putJson(keyOf(id), record);
    await afterChange();
    return json(201, { id, uploads });
  }

  async function submit(user, id) {
    const r = await loadRecord(id);
    if (r.pemohon.sub !== user.sub) throw new HttpError(403, 'Anda tidak dibenarkan mengakses permohonan ini.');
    if (r.status !== 'DRAF') throw new HttpError(409, 'Permohonan ini telah dihantar.');
    for (const [slot, d] of Object.entries(r.dokumen)) {
      const h = await store.head(d.key);
      if (!h) throw new HttpError(409, `Dokumen belum dimuat naik: ${slot}.`);
      if (h.size > UPLOAD.maxBytes) throw new HttpError(409, `Dokumen terlalu besar: ${slot}.`);
    }
    r.status = 'DIHANTAR'; r.submittedAt = now().toISOString();
    await save(r);
    await afterChange();
    return json(200, { id: r.id, status: 'DIHANTAR' });
  }

  async function mine(user) {
    const items = (await allRecords()).filter((r) => r.pemohon?.sub === user.sub)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      .map((r) => ({ id: r.id, status: r.status, statusLabel: STATUS_LABEL[r.status], nama: r.profil?.nama || '', createdAt: r.createdAt, submittedAt: r.submittedAt }));
    return json(200, { items });
  }

  // ---- staff
  async function adminList() {
    const items = (await allRecords()).filter((r) => !isDraft(r))
      .sort((a, b) => (b.submittedAt || b.createdAt || '').localeCompare(a.submittedAt || a.createdAt || ''))
      .map((r) => {
        const k = kategoriId(r);
        return {
          id: r.id, status: r.status, nama: r.profil?.nama || '', negeri: r.profil?.negeri || '', bidang: r.profil?.bidang || '',
          badanPendaftaran: r.profil?.badanPendaftaran || '', submittedAt: r.submittedAt, kategori: k, kategoriLabel: k ? kategoriLabel(k) : null,
          skor: r.saringan?.kadSkor?.skor ?? null, jumlahDisalurkan: r.keputusan?.jumlahDisalurkan ?? null
        };
      });
    return json(200, { items });
  }

  async function adminDetail(id) {
    const r = await loadRecord(id);
    const dokumenUrl = {};
    for (const [slot, d] of Object.entries(r.dokumen || {})) dokumenUrl[slot] = await store.presignGet(d.key, { filename: d.name, type: d.type });
    const laporanUrl = r.laporan ? {
      pptx: await store.presignGet(r.laporan.pptxKey, { filename: `laporan-${r.id}.pptx`, type: PPTX_TYPE }),
      pdf: await store.presignGet(r.laporan.pdfKey, { filename: `laporan-${r.id}.pdf`, type: 'application/pdf' })
    } : null;
    return json(200, { record: r, dokumenUrl, laporanUrl });
  }

  async function startScreen(user, id) {
    const r = await loadRecord(id);
    if (r.status === 'DRAF' || r.status === 'DISAHKAN') throw new HttpError(409, 'Saringan tidak boleh dijalankan pada status ini.');
    if (r.status === 'SARINGAN_BERJALAN' && now() - new Date(r.updatedAt) < STALE_SCREEN_MS) throw new HttpError(409, 'Saringan sedang berjalan.');
    const before = { status: r.status, saringanRalat: r.saringanRalat };
    r.status = 'SARINGAN_BERJALAN'; r.saringanRalat = null;
    await save(r);
    try { await invokeSelf({ action: 'screen', id: r.id, by: user.email }); }
    catch (e) {
      console.error('invoke screen gagal:', e?.name, e?.message);
      Object.assign(r, before); await save(r);
      throw new HttpError(503, 'Saringan tidak dapat dimulakan. Cuba lagi.');
    }
    return json(202, { status: 'SARINGAN_BERJALAN' });
  }

  async function doScreen({ id, by }) {
    requireId(id);
    const r = await loadRecord(id);
    try {
      r.saringan = await runScreening({ store, ai, modelId: modelExtract, id, by: String(by || '').slice(0, 200), now });
      r.saringanRalat = null; r.status = 'DISARING';
    } catch (e) {
      console.error('saringan gagal:', id, e?.name, e?.message);
      r.saringanRalat = 'Saringan gagal. Sila cuba lagi atau semak dokumen yang dimuat naik.';
      r.status = 'DIHANTAR';
    }
    await save(r);
    await afterChange();
    return { ok: !r.saringanRalat };
  }

  // Compare the balance shown to staff with current figures, to the nearest sen.
  // This is a stale-preview check, not a lock across S3 records.
  async function checkProjection(body, replacement) {
    if (body.bakiDiunjur === undefined) return;
    if (!Number.isFinite(body.bakiDiunjur)) throw bad('Baki yang diunjurkan tidak sah.');
    const b = budgetView(await store.getJson('config/budget.json'), await allRecords());
    if (Math.round(body.bakiDiunjur * 100) !== Math.round(replacement(b) * 100)) {
      throw new HttpError(409, 'Bajet atau jumlah disalurkan telah berubah. Semak baki terkini dan simpan semula.');
    }
  }

  async function decision(user, id, body) {
    const r = await loadRecord(id);
    if (!isObject(body)) throw bad('Format data tidak sah.');
    if (!KATEGORI.some((k) => k.id === body.kategori)) throw bad('Kategori tidak sah.');
    const catatan = cleanText(body.catatan, 'Catatan');
    const jumlahDisalurkan = cleanNumber(body.jumlahDisalurkan ?? 0, 'Jumlah disalurkan');
    if (!r.saringan) throw new HttpError(409, 'Permohonan belum disaring.');
    await checkProjection(body, b => b.baki + (r.keputusan?.jumlahDisalurkan ?? 0) - jumlahDisalurkan);
    r.keputusan = { at: now().toISOString(), by: user.email, kategori: body.kategori, catatan, jumlahDisalurkan };
    r.status = 'DISAHKAN';
    await save(r);
    await afterChange();
    return json(200, { record: r });
  }

  async function report(user, id) {
    const r = await loadRecord(id);
    if (!r.saringan) throw new HttpError(409, 'Permohonan belum disaring.');
    const d = reportData(r);
    const pptxKey = `reports/${id}/laporan.pptx`, pdfKey = `reports/${id}/laporan.pdf`;
    await store.putBuffer(pptxKey, await buildPptx(d), PPTX_TYPE);
    await store.putBuffer(pdfKey, await buildPdf(d), 'application/pdf');
    r.laporan = { at: now().toISOString(), by: user.email, pptxKey, pdfKey };
    await save(r);
    await afterChange();
    return json(200, {
      pptx: await store.presignGet(pptxKey, { filename: `laporan-${id}.pptx`, type: PPTX_TYPE }),
      pdf: await store.presignGet(pdfKey, { filename: `laporan-${id}.pdf`, type: 'application/pdf' })
    });
  }

  async function budget(user, method, body) {
    if (method === 'PUT') {
      if (!isObject(body)) throw bad('Format data tidak sah.');
      const jumlahBajet = cleanNumber(body.jumlahBajet, 'Jumlah bajet');
      await checkProjection(body, b => jumlahBajet - b.jumlahDisalurkan);
      await store.putJson('config/budget.json', { jumlahBajet, updatedAt: now().toISOString(), updatedBy: user.email });
      await afterChange();
    }
    return json(200, budgetView(await store.getJson('config/budget.json'), await allRecords()));
  }

  async function dashboardChat(user) {
    if (envName !== 'test') throw new HttpError(404, 'Laluan tidak dijumpai.');
    if (!user.email) throw new HttpError(403, 'E-mel pengguna tidak dijumpai.');
    if (env.QUICK_CHAT_AGENT_ID) {
      try {
        const embedUrl = await quick.embedUrl(user.email, true);
        if (!embedUrl) throw new Error('Missing embed URL');
        return json(200, { agentId: env.QUICK_CHAT_AGENT_ID, embedUrl });
      } catch (e) {
        console.error('Quick Chat gagal:', e?.name);
        throw new HttpError(503, 'Sembang Quick tidak tersedia. Cuba lagi nanti.');
      }
    }
    // Read-only summary for local testing and before Quick Chat is configured.
    const rows = (await allRecords()).filter(r => !isDraft(r));
    const month = now().toISOString().slice(0, 7);
    const states = new Map();
    for (const row of rows) {
      const state = row.profil?.negeri || 'Tiada negeri';
      states.set(state, (states.get(state) || 0) + 1);
    }
    return json(200, { summary: {
      total: rows.length, pending: rows.filter(r => r.status === 'DIHANTAR').length,
      month, monthly: rows.filter(r => r.createdAt?.startsWith(month)).length,
      states: [...states].sort((a, b) => b[1] - a[1]),
      seb: rows.filter(r => kategoriId(r) === 'seb').length,
      seac: rows.filter(r => kategoriId(r) === 'seac').length,
      budget: budgetView(await store.getJson('config/budget.json'), rows)
    } });
  }

  async function dashboard(user) {
    if (!user.email) throw new HttpError(403, 'E-mel pengguna tidak dijumpai.');
    try { return json(200, { embedUrl: await quick.embedUrl(user.email) }); }
    catch (e) {
      if (e instanceof HttpError) throw e;
      console.error('quick embed gagal:', e?.name, e?.message);
      throw new HttpError(503, 'Papan pemuka belum dapat dipaparkan. Cuba lagi nanti.');
    }
  }

  // ---- test environment only (CONTRACT 14). Loaded on demand: pdfkit and the generator are not needed for normal requests.
  const TEST_ONLY = { ok: false, error: 'Tindakan ini hanya dibenarkan dalam persekitaran ujian.' };
  async function seedTest(event, { reset }) {
    if (envName !== 'test') return TEST_ONLY;
    const { generateSeed, writeSeed, clearAll } = await import('./seed.mjs');
    const refDate = event.refDate ?? now().toISOString().slice(0, 10);
    if (typeof refDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(refDate) || Number.isNaN(Date.parse(refDate))) return { ok: false, error: 'Tarikh rujukan tidak sah.' };
    if (reset) await clearAll(store);
    else {
      const existing = (await store.listKeys('applications/')).filter((k) => k.endsWith('/record.json')).length;
      if (existing) return { ok: true, applications: existing, skipped: true };
    }
    const seed = await generateSeed(refDate);
    await writeSeed(store, seed);
    await rebuildQuick(store, seed.records);
    return reset ? { ok: true, applications: seed.records.length } : { ok: true, applications: seed.records.length, skipped: false };
  }

  // ---- routing
  function userFrom(event) {
    const c = event.requestContext?.authorizer?.jwt?.claims;
    if (!c || !c.sub) throw new HttpError(401, 'Sila log masuk.');
    return { sub: String(c.sub), email: String(c.email || ''), groups: parseGroups(c['cognito:groups']) };
  }
  const staff = (event) => {
    const u = userFrom(event);
    if (!u.groups.includes('staf')) throw new HttpError(403, 'Akses hanya untuk staf.');
    return u;
  };

  function parseBody(event) {
    if (!event.body) return {};
    let raw = event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body;
    if (typeof raw !== 'string' || raw.length > 500_000) throw bad('Data terlalu besar.');
    try { return JSON.parse(raw); } catch { throw bad('Format JSON tidak sah.'); }
  }

  async function route(event) {
    const method = (event.requestContext?.http?.method || event.httpMethod || '').toUpperCase();
    const path = (event.rawPath || '').replace(/\/+$/, '');
    const m = path.match(/^\/api(\/.*)?$/);
    if (!m) throw new HttpError(404, 'Laluan tidak dijumpai.');
    const p = (m[1] || '/').split('/').filter(Boolean);
    const is = (...parts) => parts.length === p.length && parts.every((x, i) => x === '*' || x === p[i]);

    if (method === 'GET' && is('config')) return json(200, config());
    if (method === 'POST' && is('check')) return json(200, await selfCheck(parseBody(event), ai));
    if (method === 'POST' && is('auth', 'daftar')) return json(201, await daftar({ store, cognito, now }, parseBody(event)));
    if (method === 'POST' && is('auth', 'masuk')) return json(200, await masuk({ store, cognito }, parseBody(event)));

    if (p[0] === 'admin') {
      const u = staff(event);
      if (method === 'GET' && is('admin', 'applications')) return adminList();
      if (method === 'GET' && is('admin', 'applications', '*')) return adminDetail(p[2]);
      if (method === 'POST' && is('admin', 'applications', '*', 'screen')) return startScreen(u, p[2]);
      if (method === 'POST' && is('admin', 'applications', '*', 'decision')) return decision(u, p[2], parseBody(event));
      if (method === 'POST' && is('admin', 'applications', '*', 'report')) return report(u, p[2]);
      if ((method === 'GET' || method === 'PUT') && is('admin', 'budget')) return budget(u, method, method === 'PUT' ? parseBody(event) : null);
      if (method === 'GET' && is('admin', 'dashboard')) return dashboard(u);
      if (method === 'GET' && is('admin', 'dashboard', 'chat')) return dashboardChat(u);
      throw new HttpError(404, 'Laluan tidak dijumpai.');
    }
    if (p[0] === 'applications') {
      const u = userFrom(event);
      if (method === 'POST' && is('applications')) return createApplication(u, parseBody(event));
      if (method === 'GET' && is('applications', 'mine')) return mine(u);
      if (method === 'POST' && is('applications', '*', 'submit')) return submit(u, p[1]);
    }
    throw new HttpError(404, 'Laluan tidak dijumpai.');
  }

  return async function handler(event) {
    // Direct invocations (no HTTP)
    if (event && event.action === 'screen') return doScreen(event);
    if (event && event.action === 'seed-test') return seedTest(event, { reset: false });
    if (event && event.action === 'reset-test') return seedTest(event, { reset: true });
    if (event && event.action === 'rebuild-quick') return { ok: true, rows: await rebuildQuick(store, await allRecords()) };
    try {
      return await route(event || {});
    } catch (e) {
      if (e instanceof HttpError) return json(e.status, { error: e.message, ...(e.code ? { code: e.code } : {}) });
      console.error('ralat dalaman:', e?.name, e?.message);
      return json(500, { error: 'Ralat dalaman. Sila cuba lagi.' });
    }
  };
}

function realDeps() {
  const env = process.env;
  let lambda;
  return {
    env,
    store: createS3Store({ bucket: env.DATA_BUCKET }),
    ai: createBedrockAi({ modelExtract: env.MODEL_ID_EXTRACT || 'au.anthropic.claude-sonnet-5-5', modelReason: env.MODEL_ID_REASON || 'au.anthropic.claude-haiku-5-5' }),
    quick: createQuick({ env }),
    cognito: createCognito({ region: env.AWS_REGION, clientId: env.USER_POOL_CLIENT_ID }),
    async invokeSelf(payload) {
      const m = await import('@aws-sdk/client-lambda');
      lambda ??= new m.LambdaClient({});
      await lambda.send(new m.InvokeCommand({ FunctionName: env.AWS_LAMBDA_FUNCTION_NAME, InvocationType: 'Event', Payload: Buffer.from(JSON.stringify(payload)) }));
    }
  };
}

let instance;
export const handler = (event, context) => (instance ??= createHandler(realDeps()))(event, context);
