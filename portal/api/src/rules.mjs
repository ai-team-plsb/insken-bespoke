// Loads the (unedited) rules file and adds the extra lists from CONTRACT section 4.
import './rules/semy360-agent.js';

export const S = globalThis.SEMY360;

export const NEGERI = ['Johor', 'Kedah', 'Kelantan', 'Melaka', 'Negeri Sembilan', 'Pahang', 'Perak', 'Perlis', 'Pulau Pinang', 'Sabah', 'Sarawak', 'Selangor', 'Terengganu', 'W.P. Kuala Lumpur', 'W.P. Labuan', 'W.P. Putrajaya'];
// Placeholder until INSKEN gives the official list.
export const BIDANG = ['Makanan dan Minuman', 'Pertanian dan Agromakanan', 'Kraf dan Tekstil', 'Pendidikan dan Latihan', 'Kesihatan dan Kebajikan', 'Alam Sekitar dan Kitar Semula', 'Pelancongan', 'Teknologi dan Digital', 'Peruncitan', 'Perkhidmatan', 'Lain-lain'];

export const EXTRA_PROFILE = [
  { key: 'negeri', label: 'Negeri', type: 'select', options: NEGERI },
  { key: 'bidang', label: 'Bidang perniagaan', type: 'select', options: BIDANG }
];
export const PROFILE_ALL = [...S.PROFILE_FIELDS, ...EXTRA_PROFILE];
export const FINANCIAL_ALL = S.FINANCIAL_FIELDS;

export const CHECK_FIELDS = {
  profil: ['badanPendaftaran', 'tarikhMula', 'statusOperasi', 'misi', 'kumpulanSasar'],
  kewangan: ['hasilPerniagaanPct', 'untungBersih', 'untungMisiPct', 'sokonganPct', 'bahanMentahPct', 'pekerjaanPct', 'keahlianKoperasiPct', 'komunitiManfaat']
};

export const KATEGORI = [
  ...S.TIERS.map((t) => ({ id: t.id, label: t.ringkas })),
  { id: 'tidak_layak', label: 'Tidak layak' }
];
export const kategoriLabel = (id) => KATEGORI.find((k) => k.id === id)?.label ?? null;

export const UPLOAD = { maxBytes: 4194304, types: ['application/pdf', 'image/jpeg', 'image/png'] };

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Matches any tier name; used to keep tier names away from the pemohon.
export const TIER_NAME_RE = new RegExp(S.TIERS.flatMap((t) => [t.ringkas, t.nama]).map(esc).join('|') + '|Perusahaan Sosial (Asas|Diakreditasi)', 'i');
