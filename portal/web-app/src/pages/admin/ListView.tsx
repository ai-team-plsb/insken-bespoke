// Permohonan: filters, the sortable table, the empty state and "Saring Semua".
import { useRef, useState } from 'react';
import { rm, tarikh } from '@/lib/format';
import type { AdminItem, Config } from '@/lib/types';
import { cn } from '@/lib/utils';
import { EmptyState, notify } from '@/components/shared/bits';
import { confirm } from '@/components/shared/confirm';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { anyFilter, NO_FILTERS, type Filters, type Sort, type SortKey } from './listing';
import { admin, appPath, is403 } from './session';
import { card, cardH, DASH, field, hint, label, sr, StatusPill } from './ui';

const th = 'h-auto bg-canvas p-3 text-xs font-semibold text-ink-2';
const td = 'px-3 py-3.5 align-top whitespace-normal';
const num = 'num text-right whitespace-nowrap tabular-nums';
const sorth = "sorth inline-flex cursor-pointer items-center gap-1 rounded border-0 bg-transparent p-0 font-[inherit] text-inherit after:text-[11px] after:text-ink-2 after:opacity-60 after:content-['↕'] [th[aria-sort=ascending]_&]:after:text-brand [th[aria-sort=ascending]_&]:after:opacity-100 [th[aria-sort=ascending]_&]:after:content-['↑'] [th[aria-sort=descending]_&]:after:text-brand [th[aria-sort=descending]_&]:after:opacity-100 [th[aria-sort=descending]_&]:after:content-['↓']";

export function ListView({ hidden, cfg, items, loaded, rows, filters, setFilters, sort, onSort, onOpen, reload }: {
  hidden: boolean; cfg: Config; items: AdminItem[];
  /** False until the first answer: the table shows placeholder rows. */
  loaded: boolean;
  /** The items after filters and sort. */
  rows: AdminItem[];
  filters: Filters; setFilters(f: Filters): void; sort: Sort; onSort(k: SortKey): void; onOpen(id: string): void; reload(): Promise<unknown>;
}) {
  const [bulk, setBulk] = useState({ running: false, text: '' });
  const bulkBtn = useRef<HTMLButtonElement | null>(null);
  const cari = useRef<HTMLInputElement | null>(null);
  const menunggu = items.filter((a) => a.status === 'DIHANTAR');
  const ariaSort = (k: SortKey) => (sort.key === k ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none');
  const head = (k: SortKey, text: string, extra = '') => (
    <TableHead scope="col" aria-sort={ariaSort(k)} className={cn(th, extra)}>
      <button type="button" className={sorth} data-sort={k} onClick={() => onSort(k)}>{text}</button>
    </TableHead>
  );

  // F7: screen every DIHANTAR application, two at a time, using the normal screening route.
  async function screenAll() {
    const ids = menunggu.map((a) => a.id);
    if (!ids.length) return;
    const yes = await confirm({
      title: `Saring ${ids.length} permohonan?`, ok: 'Jalankan Saringan',
      text: 'Setiap saringan menggunakan AI (Bedrock, beberapa sen setiap satu) dan mengambil masa kira-kira seminit. Keputusan muktamad tetap dibuat oleh staf.',
    });
    if (!yes) { bulkBtn.current?.focus(); return; }
    let done = 0, failed = 0, next = 0;
    const text = () => `Saringan dimulakan: ${done} daripada ${ids.length}${failed ? ', gagal ' + failed : ''}.`;
    setBulk({ running: true, text: text() });
    const worker = async (): Promise<void> => {
      while (next < ids.length) {
        const id = ids[next++];
        try { await admin('POST', appPath(id, '/screen'), {}); done++; } catch (e) { if (is403(e)) throw e; failed++; }
        setBulk({ running: true, text: text() });
      }
    };
    try {
      await Promise.all([worker(), worker()]);
      setBulk({ running: true, text: text() + ' Hasil muncul dalam senarai apabila setiap saringan selesai.' });
      notify(`Saringan dimulakan untuk ${done} permohonan${failed ? `, ${failed} gagal` : ''}.`, failed ? 'err' : 'info');
    } catch { /* a 403 is handled by admin() */ }
    await reload().catch(() => {});
    setBulk((b) => ({ ...b, running: false }));
  }

  return (
    <section id="v-senarai" className={card} hidden={hidden}>
      <h2 className={cardH}>Permohonan</h2>
      <div className="mb-8 flex flex-wrap items-end gap-3">
        <div className={cn(field, 'min-w-[200px]')}>
          <label className={label} htmlFor="filter">Status</label>
          <NativeSelect id="filter" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
            <NativeSelectOption value="TINDAKAN">Perlu tindakan (Dihantar, sedang disaring, Disaring)</NativeSelectOption>
            <NativeSelectOption value="">Semua status</NativeSelectOption>
            <NativeSelectOption value="DIHANTAR">Dihantar</NativeSelectOption>
            <NativeSelectOption value="SARINGAN_BERJALAN">Saringan berjalan</NativeSelectOption>
            <NativeSelectOption value="DISARING">Disaring</NativeSelectOption>
            <NativeSelectOption value="PERLU_PEMBETULAN">Perlu pembetulan</NativeSelectOption>
            <NativeSelectOption value="DISAHKAN">Disahkan</NativeSelectOption>
          </NativeSelect>
        </div>
        <div className={cn(field, 'min-w-[200px]')}>
          <label className={label} htmlFor="f-kat">Kategori</label>
          <NativeSelect id="f-kat" value={filters.kat} onChange={(e) => setFilters({ ...filters, kat: e.target.value })}>
            <NativeSelectOption value="">Semua kategori</NativeSelectOption>
            {cfg.kategori.map((k) => <NativeSelectOption key={k.id} value={k.id}>{k.label}</NativeSelectOption>)}
          </NativeSelect>
        </div>
        <div className={cn(field, 'min-w-[200px]')}>
          <label className={label} htmlFor="f-cari">Cari</label>
          <Input ref={cari} type="text" id="f-cari" placeholder="Nama atau no. permohonan" autoComplete="off" value={filters.cari} onChange={(e) => setFilters({ ...filters, cari: e.target.value })} />
        </div>
      </div>
      <p className={cn(hint, 'rows-count mt-2 mb-0')} id="rows-count" role="status">
        {loaded ? `${rows.length} permohonan${rows.length !== items.length ? ' daripada ' + items.length : ''}` : ''}
      </p>
      <div className="bulk mb-3 flex items-center gap-3">
        <Button ref={bulkBtn} type="button" variant="outline" size="sm" id="saring-semua" hidden={!menunggu.length || bulk.running} onClick={screenAll}>
          Saring Semua yang Dihantar ({menunggu.length})
        </Button>
        <span className={hint} id="saring-semua-st" role="status" aria-live="polite">{bulk.text}</span>
      </div>
      <Table className="min-w-[720px] text-sm tabular-nums">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {head('id', 'No.')}
            <TableHead scope="col" className={th}>Nama</TableHead>
            {head('submittedAt', 'Dihantar')}
            <TableHead scope="col" className={th}>Status</TableHead>
            <TableHead scope="col" className={th}>Kategori</TableHead>
            {head('skor', 'Skor', num)}
            <TableHead scope="col" className={cn(th, num)}>Disalurkan</TableHead>
            <TableHead scope="col" className={th}><span className={sr}>Tindakan</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody id="rows" aria-busy={loaded ? undefined : true}>
          {!loaded && Array.from({ length: 6 }, (_, i) => (
            <TableRow key={i} className="skel-row" aria-hidden="true">
              {Array.from({ length: 8 }, (_c, j) => <TableCell key={j} className="px-3 py-4"><Skeleton className="h-3 w-full" /></TableCell>)}
            </TableRow>
          ))}
          {loaded && rows.map((a) => {
            const meta = [a.negeri, a.bidang, a.badanPendaftaran].filter(Boolean).join(' · ');
            return (
              // The whole row opens the drawer; the button stays for keyboard and screen-reader users.
              <TableRow key={a.id} className="row-open cursor-pointer hover:bg-[#FAFAFC]"
                onClick={(e) => { if (!(e.target as HTMLElement).closest('button, a')) e.currentTarget.querySelector('button')?.click(); }}>
                <TableCell className={cn(td, 'whitespace-nowrap')}>{a.id}</TableCell>
                <TableCell className={td}>{a.nama || DASH}{meta && <div className="hint mt-0.5 text-xs text-ink-2">{meta}</div>}</TableCell>
                <TableCell className={cn(td, 'whitespace-nowrap')}>{tarikh(a.submittedAt)}</TableCell>
                <TableCell className={td}><StatusPill status={a.status} /></TableCell>
                <TableCell className={td}>{a.kategoriLabel || DASH}</TableCell>
                <TableCell className={cn(td, num)}>{a.skor === null || a.skor === undefined ? DASH : String(a.skor)}</TableCell>
                <TableCell className={cn(td, num)}>{a.jumlahDisalurkan ? rm(a.jumlahDisalurkan) : DASH}</TableCell>
                <TableCell className={td}><Button type="button" variant="outline" size="sm" aria-label={`Buka ${a.id}`} onClick={() => onOpen(a.id)}>Buka</Button></TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <div id="rows-empty" hidden={!loaded || rows.length > 0}>
        {items.length ? (
          <EmptyState title="Tiada permohonan sepadan"
            text={filters.status === 'TINDAKAN' && !filters.cari.trim() ? 'Tiada permohonan yang menunggu tindakan.' : 'Cuba carian lain atau tukar penapis.'}
            action={anyFilter(filters) ? 'Kosongkan penapis' : undefined} actionId="rows-reset"
            onAction={() => { setFilters(NO_FILTERS); cari.current?.focus(); }} />
        ) : <EmptyState title="Belum ada permohonan" text="Permohonan yang dihantar oleh pemohon akan muncul di sini." />}
      </div>
    </section>
  );
}
