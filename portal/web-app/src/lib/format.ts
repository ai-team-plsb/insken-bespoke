// Display helpers shared by every page: dates, money, percentages, status words. All text is Bahasa Malaysia.
import type { CriterionStatus, FieldDef, Status } from './types';

const BULAN = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
const DASH = '—';
const blank = (n: unknown) => n === null || n === undefined || n === '' || Number.isNaN(Number(n));

/** '2026-12-17' or an ISO time -> '17 Disember 2026'. */
export function tarikh(v: unknown): string {
  if (!v) return DASH;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v));
  const d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(v as string);
  if (Number.isNaN(d.getTime())) return DASH;
  return `${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`;
}
/** 1234567.5 -> '1,234,567.5' (at most 2 decimals). */
export function num(n: unknown): string {
  const s = (Math.round(Number(n) * 100) / 100).toString().split('.');
  s[0] = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return s.join('.');
}
export const rm = (n: unknown) => (blank(n) ? DASH : 'RM ' + num(n));
export const pct = (n: unknown) => (blank(n) ? DASH : num(n) + '%');
/** A field value as shown to people, by the field's type. */
export function fmtValue(f: Pick<FieldDef, 'type'>, v: unknown): string {
  if (v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length)) return DASH;
  if (f.type === 'money') return rm(v);
  if (f.type === 'pct') return pct(v);
  if (f.type === 'bool') return v === true || v === 'true' ? 'Ya' : 'Tidak';
  if (f.type === 'date') return tarikh(v);
  if (f.type === 'multi') return ([] as unknown[]).concat(v).join(', ');
  return String(v);
}
export const bytes = (n: number) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');

export const STATUS_BM: Record<Status, string> = {
  DRAF: 'Draf', DIHANTAR: 'Dihantar', SARINGAN_BERJALAN: 'Saringan berjalan', DISARING: 'Disaring', PERLU_PEMBETULAN: 'Perlu pembetulan', DISAHKAN: 'Disahkan',
};
/** What each status means for the applicant, and what happens next. */
export const STATUS_HELP: Record<Status, string> = {
  DRAF: 'Belum dihantar. Lengkapkan dan hantar borang anda.',
  DIHANTAR: 'Diterima. INSKEN akan menyaring permohonan anda.',
  SARINGAN_BERJALAN: 'INSKEN sedang menyaring permohonan anda.',
  DISARING: 'Saringan selesai. Pegawai INSKEN sedang membuat keputusan.',
  PERLU_PEMBETULAN: 'Lihat catatan pegawai, betulkan dan hantar semula.',
  DISAHKAN: 'Keputusan telah dibuat. Lihat butiran untuk maklumat lanjut.',
};

/** Status role of a criterion result: the colour pair used by <Chip>. */
export type Tone = 'ok' | 'no' | 'warn' | 'info' | 'neutral';
export const criterionTone = (s: CriterionStatus | string): Tone => (s === 'LULUS' ? 'ok' : s === 'GAGAL' ? 'no' : s === 'T/B' ? 'neutral' : 'warn');

export const BAR_POC = 'POC - untuk ujian sahaja, bukan laman rasmi SEMy2030 / INSKEN.';
export const BAR_TEST = 'PERSEKITARAN UJIAN - data rekaan sahaja. Jangan muat naik dokumen sebenar.';
