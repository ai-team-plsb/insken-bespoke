import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup, call, ev, profil, kewangan, createBody, uploadAll, submitted, screened, PEMOHON, PEMOHON2, STAF } from './helpers.mjs';
import { createFakeAi } from '../src/fakes.mjs';
import { createFakeCognito } from '../src/fakes.mjs';

test('config lists contract fields', async () => {
  const t = setup();
  const { status, body } = await call(t.handler, 'GET', '/api/config');
  assert.equal(status, 200);
  assert.deepEqual(body.profileFields.slice(-2).map((f) => f.key), ['negeri', 'bidang']);
  assert.equal(body.upload.maxBytes, 4194304);
  assert.equal(body.kategori.length, 4);
  assert.equal(body.local, undefined);
});

test('check: sesuai, gives the tier with validity and fee from the rules file', async () => {
  const t = setup();
  const { status, body } = await call(t.handler, 'POST', '/api/check', { body: { profil: profil(), kewangan: kewangan() } });
  assert.equal(status, 200);
  assert.equal(body.sesuai, true);
  assert.equal(body.tahap.id, 'seac');
  assert.equal(body.tahap.ringkas, 'SE.Ac');
  assert.equal(body.tahap.sah, '5 tahun');
  assert.equal(body.tahap.yuran, 'RM300');
  assert.deepEqual(body.semua.map((x) => [x.id, x.layak]), [['aspiring', true], ['seb', true], ['seac', true]]);
  assert.ok(body.sebab.length > 10);
  assert.ok(body.kriteria.length >= 4 && body.kriteria.every((k) => k.id && k.label && k.status));
});

test('check: tidak sesuai, tahap null, every tier marked not layak', async () => {
  const t = setup();
  const p = { ...profil(), statusOperasi: 'Tidak aktif', tarikhMula: '2026-12-01' };
  const { body } = await call(t.handler, 'POST', '/api/check', { body: { profil: p, kewangan: kewangan() } });
  assert.equal(body.sesuai, false);
  assert.equal(body.tahap, null);
  assert.ok(body.semua.every((x) => x.layak === false));
  assert.ok(body.kriteria.some((k) => k.status === 'GAGAL'));
});

test('config: tiers carry validity and fee, login bodies exclude "Tiada"', async () => {
  const t = setup();
  const { body } = await call(t.handler, 'GET', '/api/config');
  assert.ok(body.tiers.every((x) => x.sah && x.yuran));
  assert.ok(body.badanLogin.includes('SSM') && !body.badanLogin.includes('Tiada Pendaftaran Organisasi'));
  assert.equal(body.hadSalur, 20000);
});

// ---- log in by organisation number (CONTRACT 10)
const ORG = { jenis: 'SSM', no: '2020-0101 2345', email: 'Kafe@Contoh.my', password: 'Rahsia123' };

test('auth: daftar then masuk by organisation number; number is normalised', async () => {
  const t = setup();
  const d = await call(t.handler, 'POST', '/api/auth/daftar', { body: ORG });
  assert.equal(d.status, 201);
  assert.equal(d.body.email, 'kafe@contoh.my');
  assert.equal(d.body.perluSah, true);
  const m = await call(t.handler, 'POST', '/api/auth/masuk', { body: { jenis: 'SSM', no: '20200101-2345', password: 'Rahsia123' } });
  assert.equal(m.status, 200);
  assert.equal(m.body.email, 'kafe@contoh.my');
  assert.ok(m.body.idToken);
  assert.deepEqual(await t.store.getJson('akaun/sub/local_kafe_contoh_my.json'), { jenis: 'SSM', no: '202001012345' });
});

test('auth: same organisation twice gives 409, Cognito not called again', async () => {
  const t = setup();
  await call(t.handler, 'POST', '/api/auth/daftar', { body: ORG });
  const r = await call(t.handler, 'POST', '/api/auth/daftar', { body: { ...ORG, email: 'lain@contoh.my' } });
  assert.equal(r.status, 409);
  assert.match(r.body.error, /sudah didaftarkan/);
  assert.equal(t.cognito.users.size, 1);
});

test('auth: unknown organisation and wrong password give the same 401, no email leaked', async () => {
  const t = setup();
  await call(t.handler, 'POST', '/api/auth/daftar', { body: ORG });
  const a = await call(t.handler, 'POST', '/api/auth/masuk', { body: { jenis: 'SSM', no: '999999', password: 'Rahsia123' } });
  const b = await call(t.handler, 'POST', '/api/auth/masuk', { body: { jenis: 'SSM', no: ORG.no, password: 'Salah1234' } });
  assert.equal(a.status, 401); assert.equal(b.status, 401);
  assert.equal(a.body.error, b.body.error);
  assert.doesNotMatch(JSON.stringify(b.body), /contoh\.my/);
});

test('auth: bad input and "Tiada Pendaftaran Organisasi" give 400; weak password gives 400 and no mapping', async () => {
  const t = setup();
  for (const body of [{ ...ORG, jenis: 'Tiada Pendaftaran Organisasi' }, { ...ORG, no: 'x' }, { ...ORG, email: 'bukan-emel' }, { ...ORG, password: 'pendek' }]) {
    assert.equal((await call(t.handler, 'POST', '/api/auth/daftar', { body })).status, 400);
  }
  assert.equal((await call(t.handler, 'POST', '/api/auth/daftar', { body: { ...ORG, password: 'semuahurufkecil1' } })).status, 400);
  assert.equal(await t.store.getJson('akaun/org/SSM/202001012345.json'), null);
});

test('auth: unconfirmed user gets 403 with code UserNotConfirmed', async () => {
  const cognito = createFakeCognito();
  cognito.login = async () => { throw Object.assign(new Error('x'), { code: 'UserNotConfirmedException' }); };
  const t = setup({ cognito });
  await call(t.handler, 'POST', '/api/auth/daftar', { body: ORG });
  const r = await call(t.handler, 'POST', '/api/auth/masuk', { body: { jenis: 'SSM', no: ORG.no, password: ORG.password } });
  assert.equal(r.status, 403);
  assert.equal(r.body.code, 'UserNotConfirmed');
});

test('application records the organisation of a user who registered by number', async () => {
  const t = setup();
  await call(t.handler, 'POST', '/api/auth/daftar', { body: ORG });
  const claims = { sub: 'local-kafe@contoh.my', email: 'kafe@contoh.my' };
  const c = await call(t.handler, 'POST', '/api/applications', { body: createBody(), claims });
  const r = await t.store.getJson(`applications/${c.body.id}/record.json`);
  assert.deepEqual(r.pemohon, { sub: 'local-kafe@contoh.my', email: 'kafe@contoh.my', jenis: 'SSM', no: '202001012345' });
});

test('check: Bedrock failure falls back to fixed text', async () => {
  const t = setup({ ai: createFakeAi({ failReason: true }) });
  const { body } = await call(t.handler, 'POST', '/api/check', { body: { profil: profil(), kewangan: kewangan() } });
  assert.equal(body.sesuai, true);
  assert.match(body.sebab, /syarat asas/);
});

test('check: a reason that sounds like approval falls back to fixed text', async () => {
  const ai = { async reason() { return 'Permohonan anda disahkan sesuai untuk tahap SE.B.'; } };
  const t = setup({ ai });
  const { body } = await call(t.handler, 'POST', '/api/check', { body: { profil: profil(), kewangan: kewangan() } });
  assert.match(body.sebab, /syarat asas/);
  assert.doesNotMatch(body.sebab, /disahkan/);
});

test('check: invalid input gives 400 in BM', async () => {
  const t = setup();
  const r = await call(t.handler, 'POST', '/api/check', { body: { profil: profil(), kewangan: { ...kewangan(), untungMisiPct: 101 } } });
  assert.equal(r.status, 400);
  assert.match(r.body.error, /tidak sah/);
});

test('groups claim: "[staf]", "[staf admin]", real array, missing', async () => {
  const t = setup();
  const get = (claims) => call(t.handler, 'GET', '/api/admin/applications', { claims });
  const base = { sub: 's', email: 'x@y.my' };
  assert.equal((await get({ ...base, 'cognito:groups': '[staf]' })).status, 200);
  assert.equal((await get({ ...base, 'cognito:groups': '[staf admin]' })).status, 200);
  assert.equal((await get({ ...base, 'cognito:groups': ['staf'] })).status, 200);
  assert.equal((await get({ ...base })).status, 403);
  assert.equal((await get({ ...base, 'cognito:groups': '[stafx admin]' })).status, 403);
});

test('401 without claims, 403 for non-staff', async () => {
  const t = setup();
  assert.equal((await call(t.handler, 'GET', '/api/applications/mine')).status, 401);
  assert.equal((await call(t.handler, 'POST', '/api/applications', { body: createBody() })).status, 401);
  assert.equal((await call(t.handler, 'GET', '/api/admin/budget', { claims: PEMOHON })).status, 403);
  assert.equal((await call(t.handler, 'GET', '/api/admin/dashboard')).status, 401);
  assert.equal((await call(t.handler, 'GET', '/api/nada')).status, 404);
});

test('create validates input', async () => {
  const t = setup();
  const post = (b) => call(t.handler, 'POST', '/api/applications', { body: b, claims: PEMOHON });
  const ok = createBody();
  assert.equal((await post({ ...ok, profil: { ...ok.profil, negeri: 'Narnia' } })).status, 400);
  assert.equal((await post({ ...ok, profil: { ...ok.profil, bidang: undefined } })).status, 400);
  assert.equal((await post({ ...ok, profil: { ...ok.profil, nama: 'x'.repeat(2001) } })).status, 400);
  assert.equal((await post({ ...ok, dokumen: ok.dokumen.slice(1) })).status, 400, 'wajib slot missing');
  assert.equal((await post({ ...ok, dokumen: [...ok.dokumen, { slot: 'laporan_impak', name: 'a.pdf', type: 'text/html', size: 5 }] })).status, 400);
  assert.equal((await post({ ...ok, dokumen: [{ ...ok.dokumen[0], size: 4194305 }, ...ok.dokumen.slice(1)] })).status, 400);
  assert.equal((await post({ ...ok, dokumen: [{ ...ok.dokumen[0], slot: '../x' }, ...ok.dokumen.slice(1)] })).status, 400);
  assert.equal((await call(t.handler, 'POST', '/api/applications/..%2Fx/submit', { claims: PEMOHON })).status, 404);
});

test('owner-only submit, 409 when a document is missing', async () => {
  const t = setup();
  const c = await call(t.handler, 'POST', '/api/applications', { body: createBody(), claims: PEMOHON });
  assert.equal(c.status, 201);
  assert.match(c.body.id, /^A-\d{8}-[A-Z0-9]{6}$/);
  const url = `/api/applications/${c.body.id}/submit`;
  assert.equal((await call(t.handler, 'POST', url, { claims: PEMOHON2 })).status, 403);
  assert.equal((await call(t.handler, 'POST', url, { claims: PEMOHON })).status, 409, 'nothing uploaded yet');
  await uploadAll(t.store, c.body.uploads);
  const ok = await call(t.handler, 'POST', url, { claims: PEMOHON });
  assert.deepEqual(ok.body, { id: c.body.id, status: 'DIHANTAR' });
});

test('upload policy: signed fields, size cap, tampering rejected', async () => {
  const t = setup();
  const c = await call(t.handler, 'POST', '/api/applications', { body: createBody(), claims: PEMOHON });
  const u = c.body.uploads[0];
  assert.equal(u.fields['Content-Type'], 'application/pdf');
  assert.equal((await t.store.acceptUpload({ ...u.fields, key: 'applications/A-20260101-AAAAAA/docs/sijil' }, Buffer.from('x'))).status, 403);
  assert.equal((await t.store.acceptUpload(u.fields, Buffer.alloc(4194305))).status, 400);
  assert.equal((await t.store.acceptUpload(u.fields, Buffer.from('ok'))).status, 204);
});

test('full flow: create, upload, submit, screen, decision, report', async () => {
  const t = setup();
  const id = await submitted(t);

  const mine = await call(t.handler, 'GET', '/api/applications/mine', { claims: PEMOHON });
  assert.equal(mine.body.items[0].statusLabel, 'Dihantar');
  assert.equal(mine.body.items[0].kategori, undefined);
  assert.equal((await call(t.handler, 'GET', '/api/applications/mine', { claims: PEMOHON2 })).body.items.length, 0);

  const list0 = await call(t.handler, 'GET', '/api/admin/applications', { claims: STAF });
  assert.equal(list0.body.items.length, 1);
  assert.equal(list0.body.items[0].kategori, null);

  // decision/report before screening: 409
  assert.equal((await call(t.handler, 'POST', `/api/admin/applications/${id}/decision`, { claims: STAF, body: { kategori: 'seb', jumlahDisalurkan: 1 } })).status, 409);
  assert.equal((await call(t.handler, 'POST', `/api/admin/applications/${id}/report`, { claims: STAF })).status, 409);

  const { r, payload } = await screened(t, id);
  assert.equal(r.status, 202);
  assert.deepEqual(r.body, { status: 'SARINGAN_BERJALAN' });
  assert.deepEqual(payload, { action: 'screen', id, by: STAF.email });

  const d = await call(t.handler, 'GET', `/api/admin/applications/${id}`, { claims: STAF });
  assert.equal(d.body.record.status, 'DISARING');
  assert.equal(d.body.laporanUrl, null);
  assert.ok(d.body.dokumenUrl.sijil.includes('sig='));
  const s = d.body.record.saringan;
  assert.equal(s.kadSkor.tahapLayak, 'seac');
  assert.equal(s.kadSkor.perTier.length, 3);
  assert.ok(s.ringkasan.includes('SE.Ac'));
  assert.equal(typeof s.ulasan, 'string');
  assert.equal(s.perbezaan.find((x) => x.medan === 'jumlahHasil').diekstrak, 1125000);

  const list1 = await call(t.handler, 'GET', '/api/admin/applications', { claims: STAF });
  assert.equal(list1.body.items[0].kategori, 'seac');
  assert.equal(list1.body.items[0].kategoriLabel, 'SE.Ac');

  const dec = await call(t.handler, 'POST', `/api/admin/applications/${id}/decision`, { claims: STAF, body: { kategori: 'seb', catatan: 'Disahkan', jumlahDisalurkan: 2500 } });
  assert.equal(dec.status, 200);
  assert.equal(dec.body.record.status, 'DISAHKAN');
  assert.equal(dec.body.record.keputusan.by, STAF.email);
  assert.equal((await call(t.handler, 'POST', `/api/admin/applications/${id}/screen`, { claims: STAF })).status, 409, 'no screening after decision');
  assert.equal((await call(t.handler, 'POST', `/api/admin/applications/${id}/decision`, { claims: STAF, body: { kategori: 'x' } })).status, 400);

  const rep = await call(t.handler, 'POST', `/api/admin/applications/${id}/report`, { claims: STAF });
  assert.equal(rep.status, 200);
  assert.ok(rep.body.pptx && rep.body.pdf);
  assert.equal((await t.store.getBuffer(`reports/${id}/laporan.pptx`)).subarray(0, 2).toString(), 'PK');
  assert.equal((await t.store.getBuffer(`reports/${id}/laporan.pdf`)).subarray(0, 4).toString(), '%PDF');
  const d2 = await call(t.handler, 'GET', `/api/admin/applications/${id}`, { claims: STAF });
  assert.ok(d2.body.laporanUrl.pptx && d2.body.laporanUrl.pdf);

  // Quick files and budget follow the data
  const csv = (await t.store.getBuffer('quick/applications/applications.csv')).toString();
  assert.match(csv, /"DISAHKAN","1","Kafe Harapan Sdn. Bhd.","Selangor","Makanan dan Minuman","SSM","SE.B"/);
});

test('screening failure sets saringanRalat and status DIHANTAR', async () => {
  const t = setup({ ai: createFakeAi({ extractOverride: () => 'bukan json' }) });
  const id = await submitted(t);
  await screened(t, id);
  assert.equal(t.ai.calls.extract, 2, 'one retry');
  const rec = (await call(t.handler, 'GET', `/api/admin/applications/${id}`, { claims: STAF })).body.record;
  assert.equal(rec.status, 'DIHANTAR');
  assert.match(rec.saringanRalat, /gagal/);
  assert.equal(rec.saringan, null);
});

test('screening meta: diekstrak, diisytihar, tiada', async () => {
  const t = setup();
  const b = createBody();
  delete b.kewangan.sokonganPct; // nobody has it: tiada
  const c = await call(t.handler, 'POST', '/api/applications', { body: b, claims: PEMOHON });
  await uploadAll(t.store, c.body.uploads);
  await call(t.handler, 'POST', `/api/applications/${c.body.id}/submit`, { claims: PEMOHON });
  await screened(t, c.body.id);
  const s = (await t.store.getJson(`applications/${c.body.id}/record.json`)).saringan.ekstrak;
  assert.equal(s.profil.meta.nama.status, 'diekstrak');
  assert.equal(s.profil.meta.liputan.status, 'diisytihar'); // fake AI did not find it
  assert.equal(s.profil.values.liputan, 'Lembah Klang');
  assert.equal(s.kewangan.meta.sokonganPct.status, 'tiada');
  assert.equal(s.kewangan.values.sokonganPct, null);
  assert.equal(s.kewangan.meta.keahlianKoperasiPct.status, 'tiada');
  assert.equal(s.kewangan.values.jumlahHasil, 1125000, 'document value wins');
});

test('model output is validated: bad values dropped, injected tier is ignored', async () => {
  const out = JSON.stringify({ profil: { nama: 'Doc Name', kumpulanSasar: ['Raja', 'Kanak-kanak'], badanPendaftaran: 'XYZ', tahap: 'seac' }, kewangan: { hasilPerniagaanPct: 250, untungBersih: '5000' } });
  const t = setup({ ai: createFakeAi({ extractOverride: () => out }) });
  const id = await submitted(t);
  await screened(t, id);
  const s = (await t.store.getJson(`applications/${id}/record.json`)).saringan;
  assert.deepEqual(s.ekstrak.profil.values.kumpulanSasar, ['Kanak-kanak']);
  assert.equal(s.ekstrak.profil.values.badanPendaftaran, 'SSM', 'invalid select falls back to declared');
  assert.equal(s.ekstrak.kewangan.values.hasilPerniagaanPct, 94, 'out of range falls back to declared');
  assert.equal(s.ekstrak.kewangan.values.untungBersih, 5000);
});

test('screening: evidence kept, second application with the same files and number is flagged', async () => {
  const t = setup();
  const a = await submitted(t); await screened(t, a);
  const sa = (await t.store.getJson(`applications/${a}/record.json`)).saringan;
  assert.deepEqual(sa.ekstrak.kewangan.meta.jumlahHasil.bukti, { slot: 'akaun_beraudit', halaman: 4, petikan: 'Jumlah hasil RM 1125000' });
  assert.equal(Object.keys(sa.hash).length, 4);
  assert.ok(!sa.bendera.some((x) => /sama dengan permohonan/.test(x.teks)));
  const b = await submitted(t); await screened(t, b);
  const sb = (await t.store.getJson(`applications/${b}/record.json`)).saringan;
  const teks = sb.bendera.map((x) => x.teks);
  assert.ok(teks.includes(`No. pendaftaran sama dengan permohonan ${a}.`) && teks.includes(`Fail dokumen sama dengan permohonan ${a}.`), teks.join(' | '));
  assert.match(sb.ringkasan, /2 amaran tambahan/);
});

test('history, return for correction, edit and resubmit, e-mails', async () => {
  const sent = [];
  const t = setup({ mailer: { async send(m) { sent.push(m); } } });
  const id = await submitted(t);
  await screened(t, id);
  const back = (claims, body) => call(t.handler, 'POST', `/api/admin/applications/${id}/kembalikan`, { claims, body });
  assert.equal((await back(PEMOHON, { catatan: 'x' })).status, 403);
  assert.equal((await back(STAF, { catatan: '' })).status, 400);
  assert.equal((await back(STAF, { catatan: 'Sijil kabur, muat naik semula.' })).status, 200);
  assert.equal((await back(STAF, { catatan: 'lagi' })).status, 409, 'only from DIHANTAR or DISARING');

  const mine = (await call(t.handler, 'GET', '/api/applications/mine', { claims: PEMOHON })).body.items[0];
  assert.deepEqual([mine.status, mine.catatanPembetulan], ['PERLU_PEMBETULAN', 'Sijil kabur, muat naik semula.']);
  const one = await call(t.handler, 'GET', `/api/applications/${id}`, { claims: PEMOHON });
  assert.equal(one.status, 200);
  assert.deepEqual(one.body.sejarah.map((x) => x.status), ['DRAF', 'DIHANTAR', 'SARINGAN_BERJALAN', 'DISARING', 'PERLU_PEMBETULAN']);
  assert.ok(!JSON.stringify(one.body).includes(STAF.email), 'staff e-mail hidden from the pemohon');
  assert.equal((await call(t.handler, 'GET', `/api/applications/${id}`, { claims: PEMOHON2 })).status, 403);

  const body = { ...createBody(), dokumen: [{ slot: 'sijil', name: 'sijil-baru.pdf', type: 'application/pdf', size: 9 }] };
  body.profil.misi = 'Misi dikemas kini.';
  const k = await call(t.handler, 'POST', `/api/applications/${id}/kemaskini`, { claims: PEMOHON, body });
  assert.equal(k.status, 200);
  assert.deepEqual(k.body.uploads.map((u) => u.slot), ['sijil']);
  await uploadAll(t.store, k.body.uploads);
  // The file is swapped again after saving (a PNG this time): new name and type, fresh upload form, check count kept.
  const rec0 = await t.store.getJson(`applications/${id}/record.json`);
  rec0.dokumen.sijil.semakanKali = 2; await t.store.putJson(`applications/${id}/record.json`, rec0);
  const swap = (claims, b) => call(t.handler, 'POST', `/api/applications/${id}/dokumen/sijil`, { claims, body: b });
  assert.equal((await swap(PEMOHON2, { name: 'x.png', type: 'image/png', size: 9 })).status, 403);
  assert.equal((await swap(PEMOHON, { name: 'x.exe', type: 'application/x-msdownload', size: 9 })).status, 400);
  const sw = await swap(PEMOHON, { name: 'sijil-ganti.png', type: 'image/png', size: 9 });
  assert.equal(sw.status, 200);
  assert.equal(sw.body.slot, 'sijil');
  await uploadAll(t.store, [sw.body]);
  assert.equal((await call(t.handler, 'POST', `/api/applications/${id}/submit`, { claims: PEMOHON })).status, 200);
  const r = await t.store.getJson(`applications/${id}/record.json`);
  assert.equal(r.status, 'DIHANTAR');
  assert.equal(r.saringan, null, 'old screening cleared');
  assert.equal(r.profil.misi, 'Misi dikemas kini.');
  assert.deepEqual([r.dokumen.sijil.name, r.dokumen.sijil.type, r.dokumen.sijil.semakanKali], ['sijil-ganti.png', 'image/png', 2]);
  assert.equal((await swap(PEMOHON, { name: 'y.pdf', type: 'application/pdf', size: 9 })).status, 409, 'no swapping once submitted');
  assert.equal(r.sejarah.at(-1).catatan, 'Dihantar semula selepas pembetulan.');
  assert.equal((await call(t.handler, 'POST', `/api/applications/${id}/kemaskini`, { claims: PEMOHON, body })).status, 409);
  assert.deepEqual(sent.map((m) => m.subject.split(':')[1].trim().split(' (')[0]), ['Dihantar', 'Perlu pembetulan', 'Dihantar']);
  assert.ok(sent.every((m) => m.to === PEMOHON.email));
});

test('document check, ask, auto-fill and offer letter', async () => {
  const t = setup();
  // F4: wrong-document check on a draft (fake AI flags a file named like a bank statement)
  const body = createBody(); body.dokumen[0].name = 'penyata-bank.pdf';
  const c = await call(t.handler, 'POST', '/api/applications', { body, claims: PEMOHON });
  const semak = (slot, claims = PEMOHON) => call(t.handler, 'POST', `/api/applications/${c.body.id}/dokumen/${slot}/semak`, { claims });
  assert.equal((await semak('sijil')).status, 409, 'not uploaded yet');
  await uploadAll(t.store, c.body.uploads);
  const s1 = await semak('sijil');
  assert.deepEqual([s1.status, s1.body.sepadan, s1.body.dikesan], [200, false, 'Penyata bank']);
  assert.equal((await semak('tujuan')).body.sepadan, true);
  assert.equal((await semak('sijil', PEMOHON2)).status, 403);
  assert.equal((await semak('laporan_impak')).status, 404);
  await semak('sijil'); await semak('sijil');
  assert.equal((await semak('sijil')).status, 429, 'three checks per slot');
  assert.equal((await t.store.getJson(`applications/${c.body.id}/record.json`)).dokumen.sijil.semakan.sepadan, false);

  // F6: staff ask
  await call(t.handler, 'POST', `/api/applications/${c.body.id}/submit`, { claims: PEMOHON });
  const tanya = (soalan, claims = STAF) => call(t.handler, 'POST', `/api/admin/applications/${c.body.id}/tanya`, { claims, body: { soalan } });
  assert.match((await tanya('Berapa jumlah hasil?')).body.jawapan, /Berapa jumlah hasil/);
  assert.equal((await tanya('x'.repeat(301))).status, 400);
  assert.equal((await tanya('a', PEMOHON)).status, 403);

  // F5: auto-fill from temporary uploads
  const st = await call(t.handler, 'POST', '/api/applications/isi-auto', { claims: PEMOHON, body: { dokumen: [{ slot: 'sijil', name: 's.pdf', type: 'application/pdf', size: 9 }] } });
  assert.equal(st.status, 201);
  assert.equal((await call(t.handler, 'POST', `/api/applications/isi-auto/${st.body.id}`, { claims: PEMOHON })).status, 409, 'not uploaded');
  await uploadAll(t.store, st.body.uploads);
  assert.equal((await call(t.handler, 'POST', `/api/applications/isi-auto/${st.body.id}`, { claims: PEMOHON2 })).status, 404, 'other user');
  const rd = await call(t.handler, 'POST', `/api/applications/isi-auto/${st.body.id}`, { claims: PEMOHON });
  assert.equal(rd.status, 200);
  assert.deepEqual(rd.body.profil, { nama: 'Contoh Isian Automatik Sdn. Bhd.', badanPendaftaran: 'SSM', noPendaftaran: '201901000123', tarikhMula: '2019-01-10' });
  assert.equal((await call(t.handler, 'POST', '/api/applications/isi-auto', { claims: PEMOHON, body: { dokumen: [{ slot: 'laporan_impak', name: 'l.pdf', type: 'application/pdf', size: 9 }] } })).status, 400);
  for (let i = 0; i < 4; i++) await call(t.handler, 'POST', '/api/applications/isi-auto', { claims: PEMOHON, body: { dokumen: [{ slot: 'sijil', name: 's.pdf', type: 'application/pdf', size: 9 }] } });
  assert.equal((await call(t.handler, 'POST', '/api/applications/isi-auto', { claims: PEMOHON, body: { dokumen: [{ slot: 'sijil', name: 's.pdf', type: 'application/pdf', size: 9 }] } })).status, 429, 'five a day');

  // F11: letter only after approval in a real category
  const surat = () => call(t.handler, 'GET', `/api/applications/${c.body.id}/surat`, { claims: PEMOHON });
  assert.equal((await surat()).status, 409);
  await screened(t, c.body.id);
  await call(t.handler, 'POST', `/api/admin/applications/${c.body.id}/decision`, { claims: STAF, body: { kategori: 'seb', jumlahDisalurkan: 0 } });
  const sr = await surat();
  assert.equal(sr.status, 200);
  assert.equal((await t.store.getBuffer(`reports/${c.body.id}/surat.pdf`)).subarray(0, 4).toString(), '%PDF');
  assert.equal((await call(t.handler, 'GET', `/api/applications/${c.body.id}`, { claims: PEMOHON })).body.surat, true);
});

test('budget arithmetic', async () => {
  const t = setup();
  const b0 = await call(t.handler, 'GET', '/api/admin/budget', { claims: STAF });
  assert.deepEqual(b0.body, { jumlahBajet: 0, jumlahDisalurkan: 0, baki: 0 });
  assert.equal((await call(t.handler, 'PUT', '/api/admin/budget', { claims: STAF, body: { jumlahBajet: -1 } })).status, 400);
  assert.equal((await call(t.handler, 'PUT', '/api/admin/budget', { claims: STAF, body: { jumlahBajet: 'x' } })).status, 400);
  const put = await call(t.handler, 'PUT', '/api/admin/budget', { claims: STAF, body: { jumlahBajet: 10000 } });
  assert.deepEqual(put.body, { jumlahBajet: 10000, jumlahDisalurkan: 0, baki: 10000 });
  for (const amount of [1000, 1500]) {
    const id = await submitted(t);
    await screened(t, id);
    await call(t.handler, 'POST', `/api/admin/applications/${id}/decision`, { claims: STAF, body: { kategori: 'seb', jumlahDisalurkan: amount } });
  }
  const b = await call(t.handler, 'GET', '/api/admin/budget', { claims: STAF });
  assert.deepEqual(b.body, { jumlahBajet: 10000, jumlahDisalurkan: 2500, baki: 7500 });
  const csv = (await t.store.getBuffer('quick/budget/budget.csv')).toString().trim().split('\n');
  assert.equal(csv[0], 'jumlah_bajet,jumlah_disalurkan,baki,dikemaskini');
  assert.match(csv[1], /^"10000","2500","7500","\d{4}-\d{2}-\d{2}"$/);
});

test('budget: stale projected balance gives 409, matching one saves', async () => {
  const t = setup();
  const put = (body) => call(t.handler, 'PUT', '/api/admin/budget', { claims: STAF, body });
  assert.equal((await put({ jumlahBajet: 1000, bakiDiunjur: 1000 })).status, 200);
  assert.equal((await put({ jumlahBajet: 900, bakiDiunjur: 1000 })).status, 409, 'wrong projection');
  assert.equal((await put({ jumlahBajet: 900, bakiDiunjur: 'x' })).status, 400);
  const id = await submitted(t);
  await screened(t, id);
  const decide = (jumlahDisalurkan, bakiDiunjur) => call(t.handler, 'POST', `/api/admin/applications/${id}/decision`,
    { claims: STAF, body: { kategori: 'seb', jumlahDisalurkan, bakiDiunjur } });
  assert.equal((await decide(1200, -150)).status, 409, 'stale deficit preview');
  assert.equal((await decide(1200, -200)).status, 200, 'deficit allowed when preview matches');
  assert.equal((await decide(300, 700)).status, 200, 'changing an earlier amount counts it back');
  assert.equal((await call(t.handler, 'GET', '/api/admin/budget', { claims: STAF })).body.baki, 700);
});

test('dashboard chat: restricted to test staff and aggregate figures, no drafts', async () => {
  const path = '/api/admin/dashboard/chat';
  const t = setup({ env: { ENV_NAME: 'test' } });
  assert.equal((await call(t.handler, 'GET', path)).status, 401);
  assert.equal((await call(t.handler, 'GET', path, { claims: PEMOHON })).status, 403);
  assert.equal((await call(setup().handler, 'GET', path, { claims: STAF })).status, 404);
  await t.store.putJson('applications/a/record.json', { status: 'DRAF' });
  await t.store.putJson('applications/b/record.json', { status: 'DIHANTAR', profil: profil() });
  const { body } = await call(t.handler, 'GET', path, { claims: STAF });
  assert.equal(body.summary.total, 1);
  assert.equal(body.summary.pending, 1);
  assert.deepEqual(body.summary.states, [['Selangor', 1]]);
  assert.ok(!JSON.stringify(body).includes(profil().nama));
  assert.deepEqual(t.quick.embedded, []);
});

test('Quick Chat pins the configured agent and issues only a portal Reader session', async () => {
  const { createQuick } = await import('../src/quick.mjs');
  const env = { ENV_NAME: 'test', QUICK_CHAT_AGENT_ID: 'semy-test', QUICK_ACCOUNT_ID: '123456789012',
    QUICK_DASHBOARD_ID: 'dashboard', QUICK_USER_ROLE_ARN: 'arn:aws:iam::123456789012:role/test-staf',
    PORTAL_ORIGIN: 'https://portal.example.com' };
  const calls = [];
  let role = 'READER';
  const client = { async send(cmd) {
    calls.push(cmd.input);
    if (cmd.input.UserName) return { User: { Email: STAF.email, Role: role, IdentityType: 'IAM', Arn: 'reader' } };
    return { EmbedUrl: 'https://example.com/quick' };
  } };
  const t = setup({ env, quick: createQuick({ client, env }) });
  const request = () => call(t.handler, 'GET', '/api/admin/dashboard/chat', { claims: STAF });
  assert.deepEqual((await request()).body, { agentId: 'semy-test', embedUrl: 'https://example.com/quick' });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].UserName, 'test-staf/' + STAF.email);
  assert.deepEqual(calls[1].ExperienceConfiguration, { QuickChat: {} });
  assert.deepEqual(calls[1].AllowedDomains, [env.PORTAL_ORIGIN]);
  role = 'ADMIN';
  assert.equal((await request()).status, 503);
  assert.equal(calls.length, 3);
});

test('dashboard: staff only, 503 when Quick is not ready', async () => {
  const t = setup();
  const ok = await call(t.handler, 'GET', '/api/admin/dashboard', { claims: STAF });
  assert.equal(ok.status, 200);
  assert.ok(ok.body.embedUrl.startsWith('http'));
  assert.deepEqual(t.quick.embedded, [STAF.email]);
  const t2 = setup({ quick: (await import('../src/fakes.mjs')).createFakeQuick({ fail: true }) });
  const bad = await call(t2.handler, 'GET', '/api/admin/dashboard', { claims: STAF });
  assert.equal(bad.status, 503);
  assert.match(bad.body.error, /belum/);
});

test('direct invocations: rebuild-quick on an empty store writes both tables, one folder each', async () => {
  const t = setup();
  assert.deepEqual(await t.handler({ action: 'rebuild-quick' }), { ok: true, rows: 0 });
  for (const k of ['quick/applications/applications.csv', 'quick/budget/budget.csv']) assert.ok(await t.store.head(k), k);
  assert.deepEqual((await t.store.listKeys('quick/')).sort(), ['quick/applications/applications.csv', 'quick/budget/budget.csv']);
  void ev;
});
