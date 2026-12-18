// Shared test setup: handler wired to memory store, fake AI and fake Quick.
import { createHandler } from '../src/index.mjs';
import { createMemoryStore } from '../src/store.mjs';
import { createFakeAi, createFakeQuick, createFakeCognito } from '../src/fakes.mjs';

export function setup(opts = {}) {
  const store = createMemoryStore();
  const ai = opts.ai || createFakeAi();
  const quick = opts.quick || createFakeQuick();
  const cognito = opts.cognito || createFakeCognito();
  const invoked = [];
  const handler = createHandler({
    store, ai, quick, cognito, mailer: opts.mailer, env: { DATA_BUCKET: 'test-bucket', AWS_REGION: 'ap-southeast-2', ...opts.env },
    invokeSelf: async (p) => { invoked.push(p); }
  });
  return { store, ai, quick, cognito, handler, invoked };
}

export const PEMOHON = { sub: 'sub-1', email: 'pemohon@contoh.my' };
export const PEMOHON2 = { sub: 'sub-2', email: 'lain@contoh.my' };
export const STAF = { sub: 'sub-s', email: 'staf@insken.my', 'cognito:groups': '[staf]' };

export function ev(method, path, { body, claims } = {}) {
  return {
    rawPath: path, headers: {},
    body: body === undefined ? undefined : JSON.stringify(body),
    requestContext: { http: { method }, ...(claims ? { authorizer: { jwt: { claims } } } : {}) }
  };
}

export async function call(handler, method, path, opts) {
  const r = await handler(ev(method, path, opts));
  return { status: r.statusCode, body: JSON.parse(r.body) };
}

export const profil = () => ({
  nama: 'Kafe Harapan Sdn. Bhd.', badanPendaftaran: 'SSM', noPendaftaran: '202001012345', tarikhMula: '2020-03-15',
  statusOperasi: 'Beroperasi', misi: 'Memberi pekerjaan kepada OKU pendengaran.', kumpulanSasar: ['Orang Kelainan Upaya'],
  produk: 'Kafe', liputan: 'Lembah Klang', negeri: 'Selangor', bidang: 'Makanan dan Minuman'
});
export const kewangan = () => ({
  tahunKewangan: '2025', jenisAkaun: 'Beraudit', namaDalamAkaun: 'Kafe Harapan Sdn. Bhd.', noDalamAkaun: '202001012345',
  jumlahHasil: 1250000, hasilPerniagaanPct: 94, untungBersih: 180000, untungMisiPct: 55, sokonganPct: 12, bahanMentahPct: 8, pekerjaanPct: 62
});
export const dokumen = () => [
  { slot: 'sijil', name: 'sijil.pdf', type: 'application/pdf', size: 8 },
  { slot: 'tujuan', name: 'tujuan.pdf', type: 'application/pdf', size: 8 },
  { slot: 'akaun_pengurusan', name: 'urus.pdf', type: 'application/pdf', size: 8 },
  { slot: 'akaun_beraudit', name: 'audit.jpg', type: 'image/jpeg', size: 8 }
];
export const createBody = () => ({ profil: profil(), kewangan: kewangan(), semakanKendiri: { sesuai: true, sebab: 'ok' }, dokumen: dokumen() });

export async function uploadAll(store, uploads) {
  for (const u of uploads) {
    const r = await store.acceptUpload(u.fields, Buffer.from('%PDF-1.4 x'));
    if (!r.ok) throw new Error('upload gagal: ' + r.message);
  }
}

// Create + upload + submit as PEMOHON; returns the id.
export async function submitted(t) {
  const c = await call(t.handler, 'POST', '/api/applications', { body: createBody(), claims: PEMOHON });
  await uploadAll(t.store, c.body.uploads);
  await call(t.handler, 'POST', `/api/applications/${c.body.id}/submit`, { claims: PEMOHON });
  return c.body.id;
}

// Run screening as staff: route + the self-invocation payload.
export async function screened(t, id) {
  const r = await call(t.handler, 'POST', `/api/admin/applications/${id}/screen`, { claims: STAF });
  const payload = t.invoked.pop();
  await t.handler(payload);
  return { r, payload };
}
