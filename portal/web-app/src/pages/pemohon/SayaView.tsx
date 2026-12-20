// Permohonan Saya (old #v-saya): the list of the pemohon's applications, the detail of one, and the way to correct it.
import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ApiError, request } from '@/lib/api';
import { STATUS_BM, STATUS_HELP, tarikh } from '@/lib/format';
import type { MyApplication, MyItem } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Note, Chip, EmptyState } from '@/components/shared/bits';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { SayaDetail } from './SayaDetail';
import { auth } from './session';
import { h1, hint, pager, sheet } from './styles';

const enc = encodeURIComponent;
const notUnauthorized = (e: unknown) => !(e instanceof ApiError && e.status === 401);
const msgOf = (e: unknown) => (e instanceof Error ? e.message : '');

// One block per application on a phone: the header row is hidden and every cell shows its own label.
const cell = 'whitespace-normal border-b border-line px-3 py-3.5 align-top max-[600px]:block max-[600px]:border-0 max-[600px]:px-0 max-[600px]:py-1 max-[600px]:before:block max-[600px]:before:text-xs max-[600px]:before:font-semibold max-[600px]:before:text-ink-2 max-[600px]:before:content-[attr(data-label)]';
const th = 'h-auto border-b border-line bg-canvas px-3 py-3 text-xs font-semibold text-ink-2';

export function SayaView({ hidden, loadKey, onBaru, onBetulkan }: { hidden: boolean; loadKey: number; onBaru(): void; onBetulkan(r: MyApplication): void }) {
  const [actErr, setActErr] = useState('');
  const [detail, setDetail] = useState<MyApplication | null>(null);
  // A new key at every visit: the list is fetched again and shows its placeholder rows meanwhile.
  const list = useQuery({
    queryKey: ['mine', loadKey], enabled: !hidden, gcTime: 0,
    queryFn: () => request<{ items?: MyItem[] }>('GET', '/api/applications/mine', null, auth),
  });
  useEffect(() => { setActErr(''); }, [loadKey]);
  const open = useMutation({
    mutationFn: (id: string) => request<MyApplication>('GET', '/api/applications/' + enc(id), null, auth),
    onSuccess: setDetail,
    onError: (e) => { if (notUnauthorized(e)) setActErr(msgOf(e)); },
  });
  const fix = useMutation({
    mutationFn: (id: string) => request<MyApplication>('GET', '/api/applications/' + enc(id), null, auth),
    onMutate: () => setActErr(''),
    onSuccess: onBetulkan,
    onError: (e) => { if (notUnauthorized(e)) setActErr(msgOf(e)); },
  });

  const items = list.data?.items || [];
  const loading = list.isFetching;
  const err = actErr || (list.error && notUnauthorized(list.error) ? msgOf(list.error) : '');
  const showEmpty = !loading && !list.error && !items.length && list.isSuccess;

  return (
    <div id="v-saya" hidden={hidden}>
      <h1 id="h-saya" tabIndex={-1} className={cn(h1, 'mb-4')}>Permohonan Saya</h1>
      <Note tone="no" id="saya-err" role="alert" hidden={!err}>{err}</Note>
      <div className={sheet}>
        <div className="tablewrap relative overflow-x-auto" role="region" aria-label="Senarai permohonan" tabIndex={0}>
          <Table className="table caption-top text-sm tabular-nums max-[600px]:block">
            <TableCaption className="sr-only">Senarai permohonan anda</TableCaption>
            <TableHeader className="max-[600px]:sr-only">
              <TableRow className="hover:bg-transparent">
                {['No.', 'Nama', 'Status', 'Dicipta', 'Dihantar'].map((t) => <TableHead key={t} scope="col" className={th}>{t}</TableHead>)}
                <TableHead scope="col" className={th}><span className="sr-only">Tindakan</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody id="saya-rows" className="max-[600px]:block">
              {loading && [0, 1, 2].map((i) => (
                <TableRow key={i} className="skel-row" aria-hidden="true">
                  {[0, 1, 2, 3, 4, 5].map((c) => <TableCell key={c} className={cell}><Skeleton className="h-3.5 w-full" /></TableCell>)}
                </TableRow>
              ))}
              {!loading && items.map((a) => {
                const help = STATUS_HELP[a.status];
                return (
                  <TableRow key={a.id} data-id={a.id} className="hover:bg-[#FAFAFC] max-[600px]:mb-3 max-[600px]:block max-[600px]:rounded-lg max-[600px]:border max-[600px]:border-line max-[600px]:px-4 max-[600px]:py-3">
                    <TableCell data-label="No." className={cell}>{a.id}</TableCell>
                    <TableCell data-label="Nama" className={cell}>{a.nama || '\u2014'}</TableCell>
                    <TableCell data-label="Status" className={cell}>
                      <Chip tone={a.status === 'PERLU_PEMBETULAN' ? 'warn' : a.status === 'DISAHKAN' ? 'ok' : 'info'} className="pill min-h-6">{a.statusLabel || STATUS_BM[a.status] || a.status}</Chip>
                      {help && <div className={cn(hint, 'st-help mt-1')}>{help}</div>}
                      {a.catatanPembetulan && <div className={hint}>{'Catatan pegawai: ' + a.catatanPembetulan}</div>}
                    </TableCell>
                    <TableCell data-label="Dicipta" className={cell}>{tarikh(a.createdAt)}</TableCell>
                    <TableCell data-label="Dihantar" className={cell}>{tarikh(a.submittedAt)}</TableCell>
                    <TableCell className={cn(cell, 'td-act max-[600px]:pt-2')}>
                      <Button type="button" variant="outline" size="sm" aria-label={'Butiran ' + a.id} onClick={() => open.mutate(a.id)}>Butiran</Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
        <div className="empty p-6 text-center text-ink-2" id="saya-empty" hidden={!showEmpty}>
          <EmptyState title="Belum ada permohonan" text={'Tekan "Permohonan Baru" untuk memohon penarafan perusahaan sosial.'} />
        </div>
        <SayaDetail detail={detail} onBetulkan={(id) => fix.mutate(id)} />
        <div className={pager}>
          <span className="flex-1" />
          <Button type="button" id="saya-baru" data-v="borang" onClick={onBaru}>Permohonan Baru</Button>
        </div>
      </div>
    </div>
  );
}
