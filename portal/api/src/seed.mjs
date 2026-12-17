// Seed data for the test environment (CONTRACT 14). Pure and deterministic: the same reference date gives the same
// 40 applications. Tiers in saringan come from the fixed rules applied to the record's own values, never typed in.
import { S, NEGERI, BIDANG, PROFILE_ALL } from './rules.mjs';
import { mergeFields, saringanFrom } from './screening.mjs';
import { buildDocs } from './sampledocs.mjs';
import { DELETABLE_PREFIXES } from './store.mjs';

export const SEED_COUNT = 40;
export const SEED_BUDGET = 500000;
export const STATUS_COUNTS = { DIHANTAR: 8, DISARING: 10, DISAHKAN: 22 };
export const SEED_DOC_SLOTS = S.DOC_SLOTS.filter((d) => d.wajib).map((d) => d.id);
const STAF = 'staf.contoh@example.com';
const DAY = 86400000;

// mulberry32: tiny seeded generator.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Which tier each application is aimed at. Index i is the application number minus one.
const ARCH = ['seac', 'seb', 'aspiring', 'seb', 'tidak_layak', 'seac', 'aspiring', 'seb'];
const BADAN = ['SSM', 'SSM', 'SKM', 'ROS', 'SSM', 'SKM', 'PBT', 'ROS'];
const NAMA = ['Kedai Runcit Seri', 'Kafe Komuniti', 'Ladang Fertigasi', 'Kraf Tangan', 'Akademi Kemahiran', 'Pusat Kitar Semula', 'Homestay Kampung', 'Digital Belia', 'Klinik Komuniti', 'Dobi Mesra', 'Katering Ibu'];
const NAMA2 = ['Harapan', 'Bakti', 'Maju', 'Sinar', 'Murni', 'Lestari', 'Jaya', 'Mesra'];
const SASAR = ['Orang Kelainan Upaya', 'Belia Kurang Bernasib Baik', 'Keluarga Rentan: Ibu Tunggal dan Bapa Tunggal', 'Golongan miskin dan miskin tegar', 'Warga Emas', 'Masyarakat Orang Asli/ Asal', 'Bekas Banduan'];
const BIDANG_PRODUK = ['makanan dan minuman', 'hasil tani', 'produk kraf', 'latihan kemahiran', 'khidmat kesihatan komuniti', 'produk kitar semula', 'pakej pelancongan', 'perkhidmatan digital', 'barangan runcit', 'khidmat sokongan', 'pelbagai perkhidmatan'];

const pad = (n, w) => String(n).padStart(w, '0');
const ymd = (ms) => new Date(ms).toISOString().slice(0, 10);

function noPendaftaran(badan, r, yr) {
  const d = (n) => pad(Math.floor(r() * 10 ** n), n);
  if (badan === 'SSM') return `${yr}${d(8)}`;
  if (badan === 'SKM') return `NS-5-${d(4)}`;
  if (badan === 'ROS') return `PPM-0${pad(1 + Math.floor(r() * 14), 2)}-10-${d(8)}`;
  return `LP-${yr}-${d(5)}`;
}

// Operating-period and percentage ranges that make the fixed rules land on the aimed tier.
function figures(arch, badan, r, refMs) {
  const between = (a, b) => Math.round(a + r() * (b - a));
  const months = { seac: between(30, 90), seb: between(9, 20), aspiring: between(1, 4), tidak_layak: between(8, 40) }[arch];
  const start = new Date(refMs - months * 30.5 * DAY - 10 * DAY).toISOString().slice(0, 10);
  const jumlahHasil = Math.round(between(60000, 1800000) / 1000) * 1000;
  const untungBersih = Math.round((jumlahHasil * between(5, 20)) / 100 / 100) * 100;
  const k = { jumlahHasil, untungBersih, keahlianKoperasiPct: null, komunitiManfaat: null };
  if (arch === 'seac') Object.assign(k, { hasilPerniagaanPct: between(55, 95), untungMisiPct: between(52, 80), sokonganPct: between(52, 70), bahanMentahPct: between(5, 20), pekerjaanPct: between(52, 70) });
  else if (arch === 'seb') Object.assign(k, { hasilPerniagaanPct: between(26, 60), untungMisiPct: between(31, 50), sokonganPct: between(31, 45), bahanMentahPct: between(5, 20), pekerjaanPct: between(5, 25) });
  else if (arch === 'aspiring') Object.assign(k, { hasilPerniagaanPct: between(10, 24), untungMisiPct: between(10, 25), sokonganPct: between(10, 25), bahanMentahPct: null, pekerjaanPct: null });
  else Object.assign(k, { hasilPerniagaanPct: between(3, 9), untungMisiPct: between(5, 20), sokonganPct: between(5, 20), bahanMentahPct: between(5, 20), pekerjaanPct: between(5, 20) });
  if (badan === 'SKM') Object.assign(k, { keahlianKoperasiPct: arch === 'seac' ? between(76, 95) : arch === 'seb' ? between(52, 70) : between(30, 50), komunitiManfaat: true });
  return { start, k };
}

function makeOne(i, refMs, r) {
  const n = i + 1, nn = pad(n, 2);
  const arch = ARCH[i % ARCH.length], badan = BADAN[(i * 3 + Math.floor(i / 8)) % BADAN.length];
  const bidang = BIDANG[i % BIDANG.length], negeri = NEGERI[i % NEGERI.length];
  const nama = `Contoh ${nn} - ${NAMA[i % NAMA.length]} ${NAMA2[Math.floor(r() * NAMA2.length)]}${badan === 'SSM' ? ' Sdn. Bhd.' : badan === 'SKM' ? ' Berhad' : ''}`;
  const { start, k } = figures(arch, badan, r, refMs);
  const no = noPendaftaran(badan, r, start.slice(0, 4));
  const sasar = [SASAR[i % SASAR.length], ...(r() < 0.4 ? [SASAR[(i + 3) % SASAR.length]] : [])];
  const profil = {
    nama, badanPendaftaran: badan, noPendaftaran: no, tarikhMula: start, statusOperasi: 'Beroperasi',
    misi: `Memberi peluang pekerjaan dan latihan kepada ${sasar[0].toLowerCase()} melalui perniagaan ${BIDANG_PRODUK[i % BIDANG_PRODUK.length]}.`,
    kumpulanSasar: sasar, produk: `Contoh ${BIDANG_PRODUK[i % BIDANG_PRODUK.length]}`, liputan: `Daerah contoh di ${negeri}`, negeri, bidang
  };
  const kewangan = {
    tahunKewangan: String(new Date(refMs).getUTCFullYear() - 1), jenisAkaun: arch === 'seac' || arch === 'seb' ? 'Beraudit' : 'Pengurusan',
    namaDalamAkaun: nama, noDalamAkaun: no, ...k
  };
  return { n, nn, arch, profil, kewangan };
}

const statusOf = (i) => (i < STATUS_COUNTS.DISAHKAN ? 'DISAHKAN' : i < STATUS_COUNTS.DISAHKAN + STATUS_COUNTS.DISARING ? 'DISARING' : 'DIHANTAR');

// Builds everything in memory: { records, files: { key: Buffer }, budget }.
export async function generateSeed(refDate) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(refDate) || Number.isNaN(Date.parse(refDate))) throw new Error('tarikh rujukan tidak sah');
  const refMs = Date.parse(refDate + 'T00:00:00Z');
  const r = rng(20261217);
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const used = new Set();
  const records = [], files = {};
  for (let i = 0; i < SEED_COUNT; i++) {
    const o = makeOne(i, refMs, r);
    const offset = 120 - Math.floor((i * 119) / (SEED_COUNT - 1)); // 120 days before the reference date down to 1
    const created = refMs - offset * DAY + (8 * 3600 + Math.floor(r() * 36000)) * 1000;
    let id;
    do { id = `A-${ymd(created).replace(/-/g, '')}-${Array.from({ length: 6 }, () => A[Math.floor(r() * A.length)]).join('')}`; } while (used.has(id));
    used.add(id);

    const docs = await buildDocs({ profil: o.profil, kewangan: o.kewangan });
    const dokumen = {};
    for (const slot of SEED_DOC_SLOTS) {
      const key = `applications/${id}/docs/${slot}`;
      files[key] = docs[slot];
      dokumen[slot] = { key, name: `${slot}.pdf`, type: 'application/pdf', size: docs[slot].length };
    }
    const status = statusOf(i);
    const submitted = created + 3600 * 1000;
    const card = S.scoreCriteria({ profil: o.profil, kewangan: o.kewangan, profilDisahkan: true, kewanganDisahkan: true, tarikhNilai: refDate });
    const tier = card.tahapLayak?.id ?? null;
    const rec = {
      id, status, createdAt: new Date(created).toISOString(), updatedAt: new Date(submitted).toISOString(),
      submittedAt: new Date(submitted).toISOString(), contoh: true,
      pemohon: { sub: `contoh-${o.nn}`, email: `contoh${o.nn}@example.com` },
      profil: o.profil, kewangan: o.kewangan,
      semakanKendiri: { sesuai: tier !== null, sebab: tier ? 'Contoh: maklumat menunjukkan syarat asas dipenuhi.' : 'Contoh: syarat asas belum dipenuhi.' },
      dokumen, saringan: null, saringanRalat: null, keputusan: null, laporan: null
    };
    if (status !== 'DIHANTAR') {
      const at = submitted + DAY;
      const decl = { ...o.profil }, extracted = { ...o.profil };
      delete extracted.negeri; delete extracted.bidang;
      const label = (f) => S.DOC_SLOTS.find((s) => s.id === f.sumber)?.label || 'Penyata kewangan';
      const p = mergeFields(PROFILE_ALL, decl, extracted, label);
      const kw = mergeFields(S.FINANCIAL_FIELDS, o.kewangan, o.kewangan, label);
      rec.saringan = saringanFrom(p, kw, dokumen, { at: new Date(at).toISOString(), by: STAF, model: 'contoh-penyemak', tarikhNilai: refDate });
      rec.status = 'DISARING'; rec.updatedAt = rec.saringan.at;
    }
    if (status === 'DISAHKAN') {
      const at = new Date(Date.parse(rec.saringan.at) + DAY).toISOString();
      rec.keputusan = {
        at, by: STAF, kategori: tier ?? 'tidak_layak', catatan: 'Contoh: keputusan rekaan untuk ujian.',
        jumlahDisalurkan: tier ? 5000 + 500 * Math.floor(r() * 31) : 0 // approved: RM 5,000 to RM 20,000. Tidak layak: nothing
      };
      rec.status = 'DISAHKAN'; rec.updatedAt = at;
    }
    records.push(rec);
  }
  const budget = { jumlahBajet: SEED_BUDGET, updatedAt: new Date(refMs).toISOString(), updatedBy: STAF };
  return { records, files, budget };
}

// Writes the generated data. Small batches keep the number of parallel S3 requests low.
export async function writeSeed(store, seed) {
  const jobs = [
    ...seed.records.map((rec) => () => store.putJson(`applications/${rec.id}/record.json`, rec)),
    ...Object.entries(seed.files).map(([key, buf]) => () => store.putBuffer(key, buf, 'application/pdf')),
    () => store.putJson('config/budget.json', seed.budget)
  ];
  for (let i = 0; i < jobs.length; i += 8) await Promise.all(jobs.slice(i, i + 8).map((j) => j()));
}

// Deletes everything under the four prefixes (and nothing else).
export async function clearAll(store) {
  for (const p of DELETABLE_PREFIXES) await store.deleteKeys(await store.listKeys(p));
}
