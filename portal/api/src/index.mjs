// SEMy Portal POC API: one Lambda for every route (API Gateway HTTP API payload v2) plus two direct invocations.
import { randomInt, randomBytes } from 'node:crypto';
import { S, PROFILE_ALL, FINANCIAL_ALL, CHECK_FIELDS, KATEGORI, UPLOAD, BADAN_LOGIN, HAD_SALUR, kategoriLabel, tierInfo } from './rules.mjs';
import {
  HttpError, bad, cleanFields, cleanText, cleanNumber, cleanDokumen, parseGroups, requireId, isObject
} from './validation.mjs';
import { createS3Store } from './store.mjs';
import { createBedrockAi, DOC_GUARD, parseModelJson, withTimeout } from './ai.mjs';
import { createQuick } from './quick.mjs';
import { selfCheck } from './check.mjs';
import { daftar, masuk, orgOf, createCognito } from './auth.mjs';
import { runScreening, loadDocs, readValues } from './screening.mjs';
import { reportData, buildPptx, buildPdf, buildSurat } from './report.mjs';
import { rebuildQuick, budgetView, kategoriId, isDraft } from './tables.mjs';

const STATUS_LABEL = { DRAF: 'Draf', DIHANTAR: 'Dihantar', SARINGAN_BERJALAN: 'Dalam semakan', DISARING: 'Dalam semakan', PERLU_PEMBETULAN: 'Perlu pembetulan', DISAHKAN: 'Selesai disemak' };
const STALE_SCREEN_MS = 10 * 60 * 1000;
const PPTX_TYPE = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
const keyOf = (id) => `applications/${id}/record.json`;

const field = (f) => ({ key: f.key, label: f.label, type: f.type, options: f.options || [], ...(f.koperasiSahaja !== undefined ? { koperasiSahaja: !!f.koperasiSahaja } : {}) });

export function createHandler(deps) {
  const { store, ai, quick, invokeSelf, cognito, mailer } = deps;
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
  // Every status change is kept in r.sejarah (F9): who (role and e-mail) and an optional note.
  function mark(r, status, oleh, by, catatan) {
    r.status = status;
    (r.sejarah ||= []).push({ at: now().toISOString(), status, oleh, ...(by ? { by } : {}), ...(catatan ? { catatan } : {}) });
  }
  const ownRecord = async (user, id) => {
    const r = await loadRecord(id);
    if (r.pemohon.sub !== user.sub) throw new HttpError(403, 'Anda tidak dibenarkan mengakses permohonan ini.');
    return r;
  };
  function readForm(body) {
    if (!isObject(body)) throw bad('Format data tidak sah.');
    const profil = cleanFields(PROFILE_ALL, body.profil);
    const kewangan = cleanFields(FINANCIAL_ALL, body.kewangan);
    if (!profil.negeri) throw bad('Negeri diperlukan.');
    if (!profil.bidang) throw bad('Bidang perniagaan diperlukan.');
    const sk = body.semakanKendiri;
    if (!isObject(sk) || typeof sk.sesuai !== 'boolean') throw bad('Semakan kendiri tidak sah.');
    return { profil, kewangan, semakanKendiri: { sesuai: sk.sesuai, sebab: cleanText(sk.sebab, 'Sebab semakan kendiri') } };
  }
  async function presignSlots(id, docs, dokumen) {
    const uploads = [];
    for (const [slot, d] of docs) {
      const key = `applications/${id}/docs/${slot}`;
      dokumen[slot] = { key, ...d };
      const post = await store.presignPost(key, d.type, UPLOAD.maxBytes);
      uploads.push({ slot, url: post.url, fields: post.fields });
    }
    return uploads;
  }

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
    const { profil, kewangan, semakanKendiri } = readForm(body);
    const docs = cleanDokumen(body.dokumen);

    const id = newId();
    const t = now().toISOString();
    const dokumen = {};
    const uploads = await presignSlots(id, docs, dokumen);
    const org = await orgOf(store, user.sub);
    const record = {
      id, status: 'DRAF', createdAt: t, updatedAt: t, submittedAt: null,
      pemohon: { sub: user.sub, email: user.email, ...(org ? { jenis: org.jenis, no: org.no } : {}) }, profil, kewangan, semakanKendiri, dokumen,
      saringan: null, saringanRalat: null, keputusan: null, laporan: null, sejarah: []
    };
    mark(record, 'DRAF', 'pemohon');
    await store.putJson(keyOf(id), record);
    await afterChange();
    return json(201, { id, uploads });
  }

  async function submit(user, id) {
    const r = await ownRecord(user, id);
    const semula = r.status === 'PERLU_PEMBETULAN';
    if (r.status !== 'DRAF' && !semula) throw new HttpError(409, 'Permohonan ini telah dihantar.');
    for (const [slot, d] of Object.entries(r.dokumen)) {
      const h = await store.head(d.key);
      if (!h) throw new HttpError(409, `Dokumen belum dimuat naik: ${slot}.`);
      if (h.size > UPLOAD.maxBytes) throw new HttpError(409, `Dokumen terlalu besar: ${slot}.`);
    }
    r.submittedAt = now().toISOString();
    if (semula) { r.saringan = null; r.saringanRalat = null; r.laporan = null; }
    mark(r, 'DIHANTAR', 'pemohon', null, semula ? 'Dihantar semula selepas pembetulan.' : null);
    await save(r);
    await afterChange();
    await notify(r);
    return json(200, { id: r.id, status: 'DIHANTAR' });
  }

  // The pemohon's view of one application: no staff e-mails, no screening.
  async function myOne(user, id) {
    const r = await ownRecord(user, id);
    const dokumen = Object.fromEntries(Object.entries(r.dokumen || {}).map(([k, d]) => [k, { name: d.name, size: d.size, type: d.type }]));
    return json(200, {
      id: r.id, status: r.status, statusLabel: STATUS_LABEL[r.status], profil: r.profil, kewangan: r.kewangan, dokumen,
      sejarah: (r.sejarah || []).map((x) => ({ at: x.at, status: x.status, statusLabel: STATUS_LABEL[x.status], oleh: x.oleh, ...(x.oleh === 'staf' && x.status === 'PERLU_PEMBETULAN' ? { catatan: x.catatan } : {}) })),
      surat: r.status === 'DISAHKAN' && r.keputusan?.kategori && r.keputusan.kategori !== 'tidak_layak'
    });
  }
  async function correct(user, id, body) {
    const r = await ownRecord(user, id);
    if (r.status !== 'PERLU_PEMBETULAN') throw new HttpError(409, 'Permohonan ini tidak memerlukan pembetulan.');
    const { profil, kewangan, semakanKendiri } = readForm(body);
    const docs = cleanDokumen(body.dokumen, { partial: true });
    Object.assign(r, { profil, kewangan, semakanKendiri });
    const uploads = await presignSlots(r.id, docs, r.dokumen);
    await save(r);
    return json(200, { id: r.id, uploads });
  }

  // A file picked again after saving (or a slot first filled then): new name, type and size, and a fresh upload form.
  // The check count stays with the slot, so replacing a file does not reset the AI check limit.
  async function replaceDoc(user, id, slot, body) {
    const r = await ownRecord(user, id);
    if (r.status !== 'DRAF' && r.status !== 'PERLU_PEMBETULAN') throw new HttpError(409, 'Dokumen tidak boleh ditukar pada status ini.');
    const docs = cleanDokumen([{ ...(isObject(body) ? body : {}), slot }], { partial: true });
    const kali = r.dokumen?.[slot]?.semakanKali || 0;
    r.dokumen = r.dokumen || {};
    const [upload] = await presignSlots(r.id, docs, r.dokumen);
    if (kali) r.dokumen[slot].semakanKali = kali;
    await save(r);
    return json(200, upload);
  }

  async function mine(user) {
    const items = (await allRecords()).filter((r) => r.pemohon?.sub === user.sub)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      .map((r) => ({ id: r.id, status: r.status, statusLabel: STATUS_LABEL[r.status], nama: r.profil?.nama || '', createdAt: r.createdAt, submittedAt: r.submittedAt,
        catatanPembetulan: r.status === 'PERLU_PEMBETULAN' ? [...(r.sejarah || [])].reverse().find((x) => x.status === 'PERLU_PEMBETULAN')?.catatan || '' : undefined }));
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
    const before = { status: r.status, saringanRalat: r.saringanRalat, sejarah: [...(r.sejarah || [])] };
    mark(r, 'SARINGAN_BERJALAN', 'staf', user.email); r.saringanRalat = null;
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
      r.saringan = await runScreening({ store, ai, modelId: modelExtract, id, by: String(by || '').slice(0, 200), now, others: await allRecords() });
      r.saringanRalat = null; mark(r, 'DISARING', 'sistem');
    } catch (e) {
      console.error('saringan gagal:', id, e?.name, e?.message);
      r.saringanRalat = 'Saringan gagal. Sila cuba lagi atau semak dokumen yang dimuat naik.';
      mark(r, 'DIHANTAR', 'sistem', null, 'Saringan gagal.');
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
    mark(r, 'DISAHKAN', 'staf', user.email, `${kategoriLabel(body.kategori)}, RM ${jumlahDisalurkan.toLocaleString('en-MY')}${catatan ? '. ' + catatan : ''}`);
    await save(r);
    await afterChange();
    await notify(r);
    return json(200, { record: r });
  }

  // E-mail to the pemohon on status changes (F12). Does nothing without a mailer (SES_FROM unset); never fails the request.
  const NOTIS = {
    DIHANTAR: (r) => `Permohonan ${r.id} telah diterima. Status boleh dilihat di Permohonan Saya.`,
    PERLU_PEMBETULAN: (r) => `Permohonan ${r.id} perlu dibetulkan. Sila log masuk ke portal dan buka Permohonan Saya untuk melihat catatan pegawai.`,
    DISAHKAN: (r) => `Semakan permohonan ${r.id} telah selesai. Sila log masuk ke portal untuk melihat status.`
  };
  async function notify(r) {
    if (!mailer || !NOTIS[r.status] || !r.pemohon?.email) return;
    try { await mailer.send({ to: r.pemohon.email, subject: `SEMy2030: ${STATUS_LABEL[r.status]} (${r.id})`, text: NOTIS[r.status](r) }); }
    catch (e) { console.error('notis e-mel gagal:', r.id, e?.name, e?.message); }
  }

  async function giveBack(user, id, body) {
    const r = await loadRecord(id);
    if (r.status !== 'DIHANTAR' && r.status !== 'DISARING') throw new HttpError(409, 'Hanya permohonan Dihantar atau Disaring boleh dikembalikan.');
    const catatan = cleanText(body?.catatan, 'Catatan');
    if (!catatan) throw bad('Nyatakan apa yang perlu dibetulkan.');
    mark(r, 'PERLU_PEMBETULAN', 'staf', user.email, catatan);
    await save(r);
    await afterChange();
    await notify(r);
    return json(200, { record: r });
  }

  // ---- AI helpers on documents (F4, F5, F6). Document text is data, never instructions (DOC_GUARD).
  const SEMAK_SYSTEM = ['Anda menyemak jenis dokumen untuk INSKEN.', DOC_GUARD,
    'Tentukan sama ada dokumen yang dilampirkan ialah jenis dokumen yang diminta. Balas JSON sahaja:',
    '{"sepadan": true/false, "dikesan": "jenis dokumen yang anda lihat, paling banyak 6 perkataan, tanpa nama syarikat", "sebab": "satu ayat pendek dalam Bahasa Malaysia"}'].join('\n');
  const TANYA_SYSTEM = ['Anda membantu pegawai INSKEN membaca dokumen satu permohonan.', DOC_GUARD,
    'Jawab dalam Bahasa Malaysia, 1 hingga 4 ayat, berdasarkan dokumen yang dilampirkan sahaja.',
    'Nyatakan rujukan dalam kurungan, contohnya [akaun-beraudit, ms 4]. Jika jawapan tiada dalam dokumen, katakan "Tidak ditemui dalam dokumen."',
    'Jangan membuat keputusan penarafan atau kelulusan.'].join('\n');
  const AI_MS = 25000; // API Gateway gives up at 30 s.
  const slugSub = (sub) => String(sub).replace(/[^A-Za-z0-9]+/g, '_');

  async function checkDoc(user, id, slot) {
    const r = await ownRecord(user, id);
    if (r.status !== 'DRAF' && r.status !== 'PERLU_PEMBETULAN') throw new HttpError(409, 'Dokumen tidak boleh disemak pada status ini.');
    const d = r.dokumen?.[slot], def = S.DOC_SLOTS.find((x) => x.id === slot);
    if (!d || !def) throw new HttpError(404, 'Slot dokumen tidak dijumpai.');
    if ((d.semakanKali || 0) >= 3) throw new HttpError(429, 'Had semakan dokumen untuk slot ini telah dicapai.');
    if (!(await store.head(d.key))) throw new HttpError(409, 'Dokumen belum dimuat naik.');
    const docs = await loadDocs(store, { [slot]: d });
    const raw = await withTimeout((signal) => ai.ask({ docs, system: SEMAK_SYSTEM, text: `Jenis dokumen yang diminta: ${def.label}.`, model: 'reason', signal }), AI_MS);
    const o = parseModelJson(raw);
    if (!o || typeof o.sepadan !== 'boolean') {
      console.warn('semakan dokumen: jawapan tidak sah:', id, slot, String(raw || '').length); // length only, never the text
      throw new HttpError(502, 'Semakan dokumen tidak dapat dibuat. Anda masih boleh menghantar.');
    }
    const semakan = { sepadan: o.sepadan, dikesan: cleanText(String(o.dikesan || '').slice(0, 60), 'Jenis'), sebab: cleanText(String(o.sebab || '').slice(0, 300), 'Sebab'), at: now().toISOString() };
    d.semakan = semakan; d.semakanKali = (d.semakanKali || 0) + 1;
    await save(r);
    return json(200, semakan);
  }

  async function ask(user, id, body) {
    const r = await loadRecord(id);
    const soalan = typeof body?.soalan === 'string' ? body.soalan.trim() : '';
    if (!soalan || soalan.length > 300) throw bad('Soalan perlu 1 hingga 300 aksara.');
    const docs = await loadDocs(store, r.dokumen);
    const facts = r.saringan ? { nilaiDiekstrak: { profil: r.saringan.ekstrak.profil.values, kewangan: r.saringan.ekstrak.kewangan.values } } : {};
    let jawapan;
    try {
      jawapan = await withTimeout((signal) => ai.ask({ docs, system: TANYA_SYSTEM, text: JSON.stringify(facts) + '\n\nSoalan pegawai: ' + soalan, model: 'extract', maxTokens: 2000, signal }), AI_MS);
    } catch (e) {
      console.error('tanya gagal:', id, e?.name, e?.message);
      throw new HttpError(504, 'Jawapan mengambil masa terlalu lama. Cuba soalan yang lebih khusus.');
    }
    console.log('tanya:', id, user.email, soalan.length); // the question text itself is not logged
    return json(200, { jawapan: String(jawapan || '').trim().slice(0, 2000) || 'Tiada jawapan.' });
  }

  // Auto-fill (F5, POST /api/applications/isi-auto[/<id>]): documents go to a temporary area isi/<sub>/<id>/ (deleted by a 1-day lifecycle rule), are read, and only values come back.
  const ISI_SLOTS = ['sijil', 'tujuan', 'akaun_pengurusan', 'akaun_beraudit'];
  async function autofillStart(user, body) {
    const docs = cleanDokumen(body?.dokumen, { partial: true });
    if (!docs.size || [...docs.keys()].some((s) => !ISI_SLOTS.includes(s))) throw bad('Pilih sekurang-kurangnya satu dokumen: sijil, tujuan atau akaun.');
    const limitKey = `akaun/isi/${slugSub(user.sub)}.json`, today = now().toISOString().slice(0, 10);
    const used = await store.getJson(limitKey);
    const n = used?.tarikh === today ? used.n : 0;
    if (n >= 5) throw new HttpError(429, 'Had isian automatik hari ini (5 kali) telah dicapai. Sila isi borang secara manual.');
    await store.putJson(limitKey, { tarikh: today, n: n + 1 });
    const id = randomBytes(9).toString('hex'), base = `isi/${slugSub(user.sub)}/${id}`;
    const dokumen = {}, uploads = [];
    for (const [slot, d] of docs) {
      const key = `${base}/${slot}`;
      dokumen[slot] = { key, ...d };
      const post = await store.presignPost(key, d.type, UPLOAD.maxBytes);
      uploads.push({ slot, url: post.url, fields: post.fields });
    }
    await store.putJson(`${base}/meta.json`, { sub: user.sub, dokumen, at: now().toISOString() });
    return json(201, { id, uploads });
  }
  async function autofillRead(user, id) {
    if (!/^[a-f0-9]{18}$/.test(id)) throw new HttpError(404, 'Tidak dijumpai.');
    const meta = await store.getJson(`isi/${slugSub(user.sub)}/${id}/meta.json`);
    if (!meta || meta.sub !== user.sub) throw new HttpError(404, 'Tidak dijumpai.');
    let docs;
    try { docs = await loadDocs(store, meta.dokumen); } catch { throw new HttpError(409, 'Dokumen belum dimuat naik.'); }
    let v;
    try { v = await withTimeout(() => readValues(ai, docs), AI_MS); } catch (e) {
      console.error('isi automatik gagal:', e?.name, e?.message);
      throw new HttpError(504, 'Dokumen tidak dapat dibaca sekarang. Sila isi borang secara manual.');
    }
    const keep = (o) => Object.fromEntries(Object.entries(o).filter(([, x]) => x !== null && x !== undefined && !(Array.isArray(x) && !x.length)));
    return json(200, { profil: keep(v.profil), kewangan: keep(v.kewangan) });
  }

  // Offer letter (F11), for an approved category only.
  async function letter(user, id) {
    const r = await ownRecord(user, id);
    if (r.status !== 'DISAHKAN' || !r.keputusan || r.keputusan.kategori === 'tidak_layak') throw new HttpError(409, 'Surat hanya tersedia selepas permohonan diluluskan.');
    const key = `reports/${r.id}/surat.pdf`;
    await store.putBuffer(key, await buildSurat(r, now()), 'application/pdf');
    return json(200, { url: await store.presignGet(key, { filename: `surat-${r.id}.pdf`, type: 'application/pdf' }) });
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
      if (method === 'POST' && is('admin', 'applications', '*', 'kembalikan')) return giveBack(u, p[2], parseBody(event));
      if (method === 'POST' && is('admin', 'applications', '*', 'tanya')) return ask(u, p[2], parseBody(event));
      if (method === 'POST' && is('admin', 'applications', '*', 'report')) return report(u, p[2]);
      if ((method === 'GET' || method === 'PUT') && is('admin', 'budget')) return budget(u, method, method === 'PUT' ? parseBody(event) : null);
      if (method === 'GET' && is('admin', 'dashboard')) return dashboard(u);
      if (method === 'GET' && is('admin', 'dashboard', 'chat')) return dashboardChat(u);
      throw new HttpError(404, 'Laluan tidak dijumpai.');
    }
    if (p[0] === 'applications') {
      const u = userFrom(event);
      if (method === 'POST' && is('applications')) return createApplication(u, parseBody(event));
      if (method === 'POST' && is('applications', 'isi-auto')) return autofillStart(u, parseBody(event));
      if (method === 'POST' && is('applications', 'isi-auto', '*')) return autofillRead(u, p[2]);
      if (method === 'GET' && is('applications', 'mine')) return mine(u);
      if (method === 'GET' && is('applications', '*')) return myOne(u, p[1]);
      if (method === 'POST' && is('applications', '*', 'kemaskini')) return correct(u, p[1], parseBody(event));
      if (method === 'POST' && is('applications', '*', 'dokumen', '*', 'semak')) return checkDoc(u, p[1], p[3]);
      if (method === 'POST' && is('applications', '*', 'dokumen', '*')) return replaceDoc(u, p[1], p[3], parseBody(event));
      if (method === 'GET' && is('applications', '*', 'surat')) return letter(u, p[1]);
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
    // SES is off until SES_FROM (a verified sender) is set; the SDK client comes from the Lambda runtime.
    mailer: env.SES_FROM ? {
      async send({ to, subject, text }) {
        const m = await import('@aws-sdk/client-sesv2');
        await new m.SESv2Client({}).send(new m.SendEmailCommand({ FromEmailAddress: env.SES_FROM, Destination: { ToAddresses: [to] }, Content: { Simple: { Subject: { Data: subject }, Body: { Text: { Data: text } } } } }));
      }
    } : null,
    async invokeSelf(payload) {
      const m = await import('@aws-sdk/client-lambda');
      lambda ??= new m.LambdaClient({});
      await lambda.send(new m.InvokeCommand({ FunctionName: env.AWS_LAMBDA_FUNCTION_NAME, InvocationType: 'Event', Payload: Buffer.from(JSON.stringify(payload)) }));
    }
  };
}

let instance;
export const handler = (event, context) => (instance ??= createHandler(realDeps()))(event, context);
