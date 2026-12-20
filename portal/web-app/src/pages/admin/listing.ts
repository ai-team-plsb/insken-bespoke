// The list filters and the sort order. The same order drives the table, the dashboard tiles and the drawer's
// previous / next buttons.
import type { AdminItem } from '@/lib/types';

export interface Filters { status: string; kat: string; cari: string }
export type SortKey = 'id' | 'submittedAt' | 'skor';
export interface Sort { key: SortKey | null; dir: 1 | -1 }

/** "TINDAKAN" is the work queue: submitted or screened, oldest submission first. */
export const TINDAKAN = ['DIHANTAR', 'SARINGAN_BERJALAN', 'DISARING'];
export const START_FILTERS: Filters = { status: 'TINDAKAN', kat: '', cari: '' };
export const NO_FILTERS: Filters = { status: '', kat: '', cari: '' };
export const anyFilter = (f: Filters) => !!(f.status || f.kat || f.cari.trim());

export function applyFilters(items: AdminItem[], f: Filters, sort: Sort): AdminItem[] {
  const q = f.cari.trim().toLowerCase();
  const list = items.filter((a) =>
    (!f.status || (f.status === 'TINDAKAN' ? TINDAKAN.includes(a.status) : a.status === f.status))
    && (!f.kat || a.kategori === f.kat)
    && (!q || `${a.id || ''} ${a.nama || ''}`.toLowerCase().includes(q)));
  const key = sort.key;
  if (key) {
    // Chosen by a column header. Empty values (no score, not submitted) always go last.
    list.sort((x, y) => {
      const a = x[key], b = y[key];
      const na = a === null || a === undefined || a === '', nb = b === null || b === undefined || b === '';
      if (na || nb) return na === nb ? 0 : na ? 1 : -1;
      return (typeof a === 'number' ? a - (b as number) : String(a).localeCompare(String(b))) * sort.dir;
    });
  } else if (f.status === 'TINDAKAN') {
    list.sort((x, y) => String(x.submittedAt || '').localeCompare(String(y.submittedAt || '')));
  }
  return list;
}

/** First click on a header: Skor high to low, the others A to Z / oldest first. A second click reverses. */
export const nextSort = (s: Sort, key: SortKey): Sort => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: key === 'skor' ? -1 : 1 });
