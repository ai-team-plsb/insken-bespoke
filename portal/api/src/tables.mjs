// Flat tables for Quick (CONTRACT 9) and budget arithmetic.
import { kategoriLabel } from './rules.mjs';

export const APP_HEADER = ['id', 'tarikh_mohon', 'status', 'disemak', 'nama', 'negeri', 'bidang', 'badan_pendaftaran', 'kategori', 'skor', 'jumlah_disalurkan', 'bilangan'];
export const BUDGET_HEADER = ['jumlah_bajet', 'jumlah_disalurkan', 'baki', 'dikemaskini'];

// One record per line: line breaks and backslashes inside a value would break Athena's CSV reader.
const q = (v) => `"${String(v ?? '').replace(/[\r\n\\]+/g, ' ').replace(/"/g, '""')}"`;
const line = (vals) => vals.map(q).join(',');

export const isDraft = (r) => r.status === 'DRAF';

// Confirmed category, else the screening tier, else null.
export function kategoriId(r) {
  if (r.keputusan?.kategori) return r.keputusan.kategori;
  return r.saringan?.kadSkor?.tahapLayak ?? null;
}

export function sumDisalurkan(records) {
  return records.reduce((a, r) => a + (Number(r.keputusan?.jumlahDisalurkan) || 0), 0);
}

export function budgetView(budget, records) {
  const jumlahBajet = budget?.jumlahBajet ?? 0;
  const jumlahDisalurkan = sumDisalurkan(records);
  return { jumlahBajet, jumlahDisalurkan, baki: jumlahBajet - jumlahDisalurkan };
}

export function applicationsCsv(records) {
  const rows = records.filter((r) => !isDraft(r)).map((r) => {
    const id = kategoriId(r);
    const kategori = id ? kategoriLabel(id) : (r.saringan ? 'Tidak layak' : 'Belum disaring');
    return line([
      r.id, (r.createdAt || '').slice(0, 10), r.status, r.status === 'DISARING' || r.status === 'DISAHKAN' ? 1 : 0,
      r.profil?.nama || '', r.profil?.negeri || '', r.profil?.bidang || '', r.profil?.badanPendaftaran || '',
      kategori, r.saringan?.kadSkor?.skor ?? '', Number(r.keputusan?.jumlahDisalurkan) || 0, 1
    ]);
  });
  return [APP_HEADER.join(','), ...rows].join('\n') + '\n';
}

export function budgetCsv(budget, records, now = new Date()) {
  const v = budgetView(budget, records);
  const date = (budget?.updatedAt || now.toISOString()).slice(0, 10);
  return [BUDGET_HEADER.join(','), line([v.jumlahBajet, v.jumlahDisalurkan, v.baki, date])].join('\n') + '\n';
}

// One folder per table: Athena reads a whole folder as one table, and Quick queries Athena live.
export const APP_KEY = 'quick/applications/applications.csv';
export const BUDGET_KEY = 'quick/budget/budget.csv';

export async function rebuildQuick(store, records) {
  const budget = await store.getJson('config/budget.json');
  await store.putBuffer(APP_KEY, Buffer.from(applicationsCsv(records)), 'text/csv; charset=utf-8');
  await store.putBuffer(BUDGET_KEY, Buffer.from(budgetCsv(budget, records)), 'text/csv; charset=utf-8');
  return records.filter((r) => !isDraft(r)).length;
}
