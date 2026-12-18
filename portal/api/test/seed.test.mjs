import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE_SETS, buildDocs, STAMP } from '../src/sampledocs.mjs';
import { S, NEGERI, BIDANG } from '../src/rules.mjs';
import { generateSeed, STATUS_COUNTS, SEED_COUNT } from '../src/seed.mjs';
import { createMemoryStore, createS3Store } from '../src/store.mjs';
import { indexJson, angkaMd } from '../scripts/samples.mjs';
import { setup, call } from './helpers.mjs';

import { inflateSync } from 'node:zlib';

// Counts pages, and content streams that hold the sample line (pdfkit writes text as hex strings).
function stampCount(buf) {
  const raw = buf.toString('latin1');
  const pages = (raw.match(/\/Type \/Page\b/g) || []).length;
  const hex = Buffer.from(STAMP, 'latin1').toString('hex');
  let stamped = 0;
  for (const m of raw.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    try { if (inflateSync(Buffer.from(m[1], 'latin1')).toString('latin1').toLowerCase().replace(/> *-?[\d.]+ *</g, '').includes(hex)) stamped++; } catch { /* not a compressed stream: skip it */ }
  }
  return { pages, stamped };
}

const REF = '2026-12-17';
const testEnv = () => setup({ env: { ENV_NAME: 'test' } });
const records = async (store) => {
  const out = [];
  for (const k of (await store.listKeys('applications/')).filter((x) => x.endsWith('/record.json'))) out.push(await store.getJson(k));
  return out;
};
const count = (arr, f) => arr.reduce((m, x) => ((m[f(x)] = (m[f(x)] || 0) + 1), m), {});

test('/api/config returns env: poc by default, ENV_NAME when set', async () => {
  assert.equal((await call(setup().handler, 'GET', '/api/config')).body.env, 'poc');
  assert.equal((await call(testEnv().handler, 'GET', '/api/config')).body.env, 'test');
});

test('sample sets: fixed rules give the expected tier; third set raises the mismatch flag', () => {
  assert.deepEqual(SAMPLE_SETS.map((s) => s.tier), ['seac', 'seb', 'aspiring']);
  for (const s of SAMPLE_SETS) {
    assert.ok(s.nama.startsWith('CONTOH - '));
    const card = S.scoreCriteria({ profil: s.profil, kewangan: s.kewangan, profilDisahkan: true, kewanganDisahkan: true });
    assert.equal(card.tahapLayak?.id, s.tier, s.id);
    const cross = S.crossCheck(s.kewangan, s.profil);
    assert.equal(cross.some((c) => c.status === 'tidak_padan'), s.id === 'hijau-lestari', s.id);
  }
  const koperasi = SAMPLE_SETS[1];
  const card = S.scoreCriteria({ profil: koperasi.profil, kewangan: koperasi.kewangan, profilDisahkan: true, kewanganDisahkan: true });
  assert.equal(card.perTier.find((t) => t.tier.id === 'seb').rows.find((r) => r.id === 'K1').kira, true);
  const h = SAMPLE_SETS[2];
  assert.ok(h.kewangan.noDalamAkaun !== h.profil.noPendaftaran);
  assert.ok(h.kewangan.sokonganPct === null && h.profil.liputan === null);
});

test('sample PDFs: %PDF, over 1 KB, every page carries the sample line, build is repeatable', async () => {
  for (const s of SAMPLE_SETS) {
    const docs = await buildDocs(s);
    assert.deepEqual(Object.keys(docs), S.DOC_SLOTS.map((d) => d.id));
    for (const [slot, b] of Object.entries(docs)) {
      assert.equal(b.subarray(0, 4).toString(), '%PDF', slot);
      assert.ok(b.length > 1024, `${s.id}/${slot}`);
      const { pages, stamped } = stampCount(b);
      assert.ok(pages >= 1 && stamped === pages, `${s.id}/${slot}: ${stamped} of ${pages} pages`);
    }
    assert.ok((await buildDocs(s)).sijil.equals(docs.sijil));
  }
  assert.equal(STAMP, 'DOKUMEN CONTOH - BUKAN DOKUMEN SEBENAR');
});

test('samples index.json and ANGKA.md follow CONTRACT 13', () => {
  const idx = indexJson(SAMPLE_SETS);
  assert.equal(idx.sets.length, 3);
  assert.equal(idx.sets[0].jangkaan, 'SE.Ac');
  assert.equal(idx.sets[0].fail.length, 5);
  assert.equal(idx.sets[0].fail[0].path, 'kafe-harapan/sijil.pdf');
  assert.equal(idx.lain[0].path, 'imbasan/sijil-imbasan.png');
  assert.ok(angkaMd(SAMPLE_SETS).includes('Langkah 5'));
});

test('seed-test: 40 applications, status counts, coverage, budget, quick rows', async () => {
  const t = testEnv();
  const r = await t.handler({ action: 'seed-test', refDate: REF });
  assert.deepEqual(r, { ok: true, applications: 40, skipped: false });
  const recs = await records(t.store);
  assert.equal(recs.length, 40);
  assert.deepEqual(count(recs, (x) => x.status), STATUS_COUNTS);
  assert.equal(new Set(recs.map((x) => x.profil.negeri)).size, NEGERI.length);
  assert.equal(new Set(recs.map((x) => x.profil.bidang)).size, BIDANG.length);
  assert.ok(recs.some((x) => x.profil.badanPendaftaran === 'SKM') && new Set(recs.map((x) => x.profil.badanPendaftaran)).size >= 3);
  const confirmed = recs.filter((x) => x.status === 'DISAHKAN');
  assert.deepEqual([...new Set(confirmed.map((x) => x.keputusan.kategori))].sort(), ['aspiring', 'seac', 'seb', 'tidak_layak']);
  for (const x of confirmed) {
    const amt = x.keputusan.jumlahDisalurkan;
    // Approved applications get money. A rejected one gets none.
    if (x.keputusan.kategori === 'tidak_layak') assert.equal(amt, 0);
    else assert.ok(amt >= 5000 && amt <= 20000);
  }
  recs.forEach((x) => {
    assert.ok(x.contoh === true && x.profil.nama.startsWith('Contoh ') && /^contoh\d\d@example\.com$/.test(x.pemohon.email));
    assert.ok(x.createdAt >= '2026-08-18' && x.createdAt <= '2026-12-17T23');
  });
  for (const x of recs.filter((y) => y.saringan)) assert.equal(x.saringan.kadSkor.tahapLayak ?? 'tidak_layak', x.keputusan?.kategori ?? (x.saringan.kadSkor.tahapLayak ?? 'tidak_layak'));
  const rec = recs.find((x) => x.status === 'DIHANTAR');
  for (const slot of ['sijil', 'tujuan', 'akaun_pengurusan', 'akaun_beraudit']) {
    assert.equal((await t.store.getBuffer(rec.dokumen[slot].key)).subarray(0, 4).toString(), '%PDF');
  }
  assert.deepEqual(await t.store.getJson('config/budget.json'), { jumlahBajet: 500000, updatedAt: '2026-12-17T00:00:00.000Z', updatedBy: 'staf.contoh@example.com' });
  const apps = (await t.store.getBuffer('quick/applications/applications.csv')).toString().trim().split('\n');
  assert.equal(apps.length, 41);
  assert.equal((await t.store.getBuffer('quick/budget/budget.csv')).toString().trim().split('\n').length, 2);
  const b = (await call(t.handler, 'GET', '/api/admin/budget', { claims: { sub: 's', email: 's@x.my', 'cognito:groups': '[staf]' } })).body;
  assert.equal(b.jumlahBajet, 500000);
  assert.ok(b.jumlahDisalurkan >= 22 * 5000 && b.baki >= 0);
});

test('seed is deterministic and skipped when data exists', async () => {
  const a = await generateSeed(REF), b = await generateSeed(REF);
  assert.deepEqual(a.records, b.records);
  const t = testEnv();
  await t.handler({ action: 'seed-test', refDate: REF });
  assert.deepEqual(await t.handler({ action: 'seed-test', refDate: REF }), { ok: true, applications: 40, skipped: true });
  assert.equal((await records(t.store)).length, 40);
});

test('a seeded DIHANTAR record can be screened for real', async () => {
  const t = testEnv();
  await t.handler({ action: 'seed-test', refDate: REF });
  const rec = (await records(t.store)).find((x) => x.status === 'DIHANTAR');
  const staf = { sub: 's', email: 's@x.my', 'cognito:groups': '[staf]' };
  assert.equal((await call(t.handler, 'POST', `/api/admin/applications/${rec.id}/screen`, { claims: staf })).status, 202);
  await t.handler(t.invoked.pop());
  assert.equal((await t.store.getJson(`applications/${rec.id}/record.json`)).status, 'DISARING');
});

test('seed-test and reset-test refuse outside the test environment and change nothing', async () => {
  for (const env of [{}, { ENV_NAME: 'poc' }, { ENV_NAME: 'Test' }]) {
    const t = setup({ env });
    await t.store.putJson('applications/A-20260101-AAAAAA/record.json', { id: 'x' });
    for (const action of ['seed-test', 'reset-test']) {
      const r = await t.handler({ action });
      assert.equal(r.ok, false);
      assert.ok(r.error);
    }
    assert.deepEqual(await t.store.listKeys(''), ['applications/A-20260101-AAAAAA/record.json']);
  }
});

test('reset-test removes earlier data, reseeds, and leaves other keys alone', async () => {
  const t = testEnv();
  await t.store.putJson('applications/A-20260101-AAAAAA/record.json', { id: 'A-20260101-AAAAAA', status: 'DIHANTAR', profil: {} });
  await t.store.putBuffer('reports/A-20260101-AAAAAA/laporan.pdf', Buffer.from('x'));
  await t.store.putBuffer('samples/index.json', Buffer.from('{}'));
  await t.store.putBuffer('applicationsX/y', Buffer.from('y'));
  const r = await t.handler({ action: 'reset-test', refDate: REF });
  assert.deepEqual(r, { ok: true, applications: 40 });
  assert.equal(await t.store.getJson('applications/A-20260101-AAAAAA/record.json'), null);
  assert.equal(await t.store.getBuffer('reports/A-20260101-AAAAAA/laporan.pdf'), null);
  assert.equal((await records(t.store)).length, 40);
  assert.ok(await t.store.getBuffer('samples/index.json'));
  assert.ok(await t.store.getBuffer('applicationsX/y'));
});

test('deleteKeys: memory store refuses keys outside the four prefixes; S3 store batches by 1000 and refuses too', async () => {
  const m = createMemoryStore();
  await m.putBuffer('other/a', Buffer.from('a')); await m.putBuffer('quick/a', Buffer.from('a'));
  await assert.rejects(m.deleteKeys(['quick/a', 'other/a']));
  assert.ok(await m.getBuffer('quick/a'), 'nothing deleted when one key is refused');
  const sent = [];
  const s3 = createS3Store({ bucket: 'b', client: { send: async (c) => { sent.push(c); return {}; } } });
  await assert.rejects(s3.deleteKeys(['applications/a', 'secret/x']));
  assert.equal(sent.length, 0);
  await s3.deleteKeys(Array.from({ length: 2500 }, (_, i) => `reports/${i}`));
  assert.deepEqual(sent.map((c) => c.input.Delete.Objects.length), [1000, 1000, 500]);
});

test('seed saringan tier matches an independent run of the fixed rules', async () => {
  const seed = await generateSeed(REF);
  for (const r of seed.records.filter((x) => x.saringan)) {
    const card = S.scoreCriteria({ profil: r.profil, kewangan: r.kewangan, profilDisahkan: true, kewanganDisahkan: true, tarikhNilai: REF });
    assert.equal(r.saringan.kadSkor.tahapLayak, card.tahapLayak?.id ?? null);
  }
  assert.equal(seed.records.length, SEED_COUNT);
});
