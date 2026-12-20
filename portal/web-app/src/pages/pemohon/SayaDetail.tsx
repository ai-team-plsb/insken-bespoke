// Detail of one application: status, what it means, the officer's note, the offer letter, the history (F9, F10, F11).
import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { request } from '@/lib/api';
import { STATUS_HELP, tarikh } from '@/lib/format';
import type { MyApplication } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { auth, notaPegawai } from './session';
import { fixnote, hint } from './styles';
import { cn } from '@/lib/utils';

export function SayaDetail({ detail: r, onBetulkan }: { detail: MyApplication | null; onBetulkan(id: string): void }) {
  const [suratErr, setSuratErr] = useState('');
  const surat = useMutation({
    mutationFn: (id: string) => request<{ url: string }>('GET', '/api/applications/' + encodeURIComponent(id) + '/surat', null, auth),
    onMutate: () => setSuratErr(''),
    onSuccess: (x) => location.assign(x.url),
    onError: (e: Error) => setSuratErr(e.message),
  });
  // Each opened detail takes the focus on its heading.
  useEffect(() => { if (r) { setSuratErr(''); document.getElementById('sd-h')?.focus(); } }, [r]);

  return (
    <section id="saya-detail" className="saya-detail mt-4 border-t border-line pt-3" aria-labelledby="sd-h" hidden={!r}>
      {r && (
        <>
          <h2 id="sd-h" tabIndex={-1} className="my-4 text-h2 font-bold">{'Permohonan ' + r.id}</h2>
          <p className="my-4">Status: <strong>{r.statusLabel || r.status}</strong></p>
          {STATUS_HELP[r.status] && <p className={cn(hint, 'my-4')} id="sd-help">{STATUS_HELP[r.status]}</p>}
          {r.status === 'PERLU_PEMBETULAN' && (
            <>
              <div className={fixnote}>{'Catatan pegawai: ' + (notaPegawai(r.sejarah) || '-')}</div>
              <Button type="button" id="sd-betul" onClick={() => onBetulkan(r.id)}>Betulkan Permohonan</Button>
            </>
          )}
          {r.surat && (
            <>
              <Button type="button" id="sd-surat" onClick={() => surat.mutate(r.id)}>Muat Turun Surat Tawaran</Button>
              <p className="err my-4 text-no" role="alert" hidden={!suratErr}>{suratErr}</p>
            </>
          )}
          <h3 className="my-4 text-h3 font-bold">Sejarah</h3>
          <ol className="timeline my-2 mb-4 list-none border-l-2 border-line p-0 pl-4" id="sd-sejarah">
            {(r.sejarah || []).map((x, i, all) => {
              const who = x.oleh === 'staf' ? 'Pegawai INSKEN' : x.oleh === 'sistem' ? 'Sistem' : 'Anda';
              return (
                <li key={i} className="relative mb-3 text-sm">
                  <span aria-hidden="true" className={cn('absolute top-1.5 -left-[23px] size-3 rounded-full border-2 border-brand', i === all.length - 1 ? 'bg-brand' : 'bg-white')} />
                  <strong>{x.statusLabel || x.status}</strong>{' \u00B7 ' + tarikh(x.at) + ' \u00B7 ' + who}
                  {x.catatan && <div className={hint}>{x.catatan}</div>}
                </li>
              );
            })}
          </ol>
        </>
      )}
    </section>
  );
}
