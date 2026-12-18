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

// Public view of a tier: name, validity and fee, all from the rules file.
export const tierInfo = (t) => ({ id: t.id, ringkas: t.ringkas, nama: t.nama, sah: t.sahLaku, yuran: t.yuran });

// Organisation bodies that can be used to log in (the last option of badanPendaftaran means "not registered").
// Usual upper limit of one payout (owner, 2026-12-18). Above it the staff page asks for an extra confirmation; not a hard block.
export const HAD_SALUR = 20000;
// Accounts older than this many years (by the last financial year reported) are flagged at screening.
export const HAD_UMUR_AKAUN = 2;
export const BADAN_LOGIN = S.PROFILE_FIELDS.find((f) => f.key === 'badanPendaftaran').options.filter((o) => o !== 'Tiada Pendaftaran Organisasi');
