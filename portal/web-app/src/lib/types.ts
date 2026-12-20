// Data shapes of the portal API. Source of truth: portal/CONTRACT.md sections 5 and 6.

export type FieldType = 'text' | 'select' | 'date' | 'textarea' | 'multi' | 'money' | 'pct' | 'bool';
export interface FieldDef {
  key: string;
  label: string;
  type: FieldType;
  options?: string[];
  koperasiSahaja?: boolean;
  [extra: string]: unknown;
}
export type Values = Record<string, unknown>;

export type TierId = 'aspiring' | 'seb' | 'seac';
export type KategoriId = TierId | 'tidak_layak';
export interface Tier { id: TierId; ringkas: string; nama: string; sah: string; yuran: string }
export interface DocSlot { id: string; label: string; wajib: boolean; [extra: string]: unknown }

export interface Config {
  region: string;
  userPoolId: string;
  userPoolClientId: string;
  env?: 'poc' | 'test';
  local?: boolean;
  tiers: Tier[];
  badanLogin: string[];
  hadSalur: number;
  docSlots: DocSlot[];
  profileFields: FieldDef[];
  financialFields: FieldDef[];
  checkFields: { profil: string[]; kewangan: string[] };
  kategori: { id: KategoriId; label: string }[];
  upload: { maxBytes: number; types: string[] };
}

export type CriterionStatus = 'LULUS' | 'GAGAL' | 'T/B' | 'TIADA DATA';
export interface Bendera { tahap: 'amaran' | 'info'; medan?: string; teks: string }

export interface CheckResult {
  sesuai: boolean;
  tahap: Tier | null;
  semua: { id: TierId; ringkas: string; layak: boolean }[];
  sebab: string;
  kriteria: { id: string; label: string; status: CriterionStatus }[];
  bendera: Bendera[];
}

export type Status = 'DRAF' | 'DIHANTAR' | 'SARINGAN_BERJALAN' | 'DISARING' | 'PERLU_PEMBETULAN' | 'DISAHKAN';

export interface DocMeta { slot: string; name: string; type: string; size: number }
export interface Upload { slot: string; url: string; fields: Record<string, string> }
export interface DocCheck { sepadan: boolean; dikesan: string; sebab: string; at: string }
export interface StoredDoc { key?: string; name: string; type: string; size: number; semakan?: DocCheck; semakanKali?: number }

export interface Sejarah { at: string; status: Status; statusLabel?: string; oleh: 'pemohon' | 'staf' | 'sistem'; by?: string; catatan?: string }

// Pemohon side
export interface MyItem { id: string; status: Status; statusLabel: string; nama: string; createdAt: string; submittedAt: string | null; catatanPembetulan?: string }
export interface MyApplication {
  id: string;
  status: Status;
  statusLabel: string;
  profil: Values;
  kewangan: Values;
  dokumen: Record<string, { name: string; size: number; type: string }>;
  sejarah: Sejarah[];
  surat: boolean;
}
export interface CreateBody {
  profil: Values;
  kewangan: Values;
  semakanKendiri?: { sesuai: boolean; sebab: string };
  dokumen: DocMeta[];
}

// Staff side
export interface ExtractMeta { status: 'diekstrak' | 'diisytihar' | 'tiada'; bukti?: { slot: string; halaman: number; petikan: string }; [extra: string]: unknown }
export interface ScoreRow { id: string; kumpulan: string; label: string; ambang: string; nilai: string; status: CriterionStatus; kira: boolean }
export interface ScoreTier { tierId: TierId; ringkas: string; lulus: number; jumlah: number; pematuhan: number; layak: boolean; rows: ScoreRow[] }
export interface Saringan {
  at: string;
  by: string;
  model: string;
  ekstrak: { profil: { values: Values; meta: Record<string, ExtractMeta> }; kewangan: { values: Values; meta: Record<string, ExtractMeta> } };
  perbezaan: { medan: string; label: string; diisytihar: unknown; diekstrak: unknown }[];
  bendera: Bendera[];
  kadSkor: { tahapLayak: TierId | null; skor: number; perTier: ScoreTier[] };
  ringkasan: string;
  ulasan?: string;
  hash?: Record<string, string>;
}
export interface Keputusan { at: string; by: string; kategori: KategoriId; catatan: string; jumlahDisalurkan: number }
export interface ApplicationRecord {
  id: string;
  status: Status;
  createdAt: string;
  updatedAt: string;
  submittedAt: string | null;
  pemohon: { sub: string; email: string; jenis?: string; no?: string };
  profil: Values;
  kewangan: Values;
  semakanKendiri?: { sesuai: boolean; sebab: string };
  dokumen: Record<string, StoredDoc>;
  sejarah?: Sejarah[];
  saringan: Saringan | null;
  saringanRalat: string | null;
  keputusan: Keputusan | null;
  laporan: { at: string; by: string; pptxKey: string; pdfKey: string } | null;
  contoh?: boolean;
}
export interface AdminItem {
  id: string;
  status: Status;
  nama: string;
  negeri: string;
  bidang: string;
  badanPendaftaran: string;
  submittedAt: string;
  kategori: KategoriId | null;
  kategoriLabel: string | null;
  skor: number | null;
  jumlahDisalurkan: number | null;
}
export interface AdminDetail {
  record: ApplicationRecord;
  dokumenUrl: Record<string, string>;
  laporanUrl: { pptx: string; pdf: string } | null;
}
export interface Budget { jumlahBajet: number; jumlahDisalurkan: number; baki: number }

// Dokumen Contoh (CONTRACT 13)
export interface SampleFile { slot?: string; label?: string; path: string; type?: string }
export interface SampleSet { id: string; nama?: string; jangkaan?: string; penerangan?: string; fail?: SampleFile[]; angka?: { profil?: Values; kewangan?: Values } }
export interface SampleIndex { catatan?: string; sets: SampleSet[]; lain?: SampleFile[] }
