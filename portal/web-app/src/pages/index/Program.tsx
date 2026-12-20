// Senarai Program SE: the INSKEN programmes of /data/program.json, with a type filter, a search box and "Lihat lagi".
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { tarikh } from '@/lib/format';
import { Note } from '@/components/shared/bits';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { kicker, secH, secSub } from './styles';

interface Programme { jenis?: string; tajuk: string; lokasi?: string; tarikh?: string; penuh?: boolean; ringkas?: string; pautan?: string }
interface ProgramFile { program?: Programme[]; nota?: string }

/** The programme file, shared by the hero (the count) and the list. */
export function usePrograms() {
  return useQuery({
    queryKey: ['program'],
    queryFn: async (): Promise<ProgramFile> => {
      const r = await fetch('/data/program.json', { cache: 'no-store' });
      if (!r.ok) throw new Error('tiada');
      return r.json();
    },
  });
}

const STEP = 9;
const label = 'text-sm font-semibold text-ink';

export function Program() {
  const q = usePrograms();
  const all = q.data?.program || [];
  const [jenis, setJenis] = useState('');
  const [cari, setCari] = useState('');
  const [lim, setLim] = useState(STEP);

  const types = [...new Set(all.map((p) => p.jenis).filter((x): x is string => !!x))];
  const word = cari.trim().toLowerCase();
  const found = all.filter((p) => (!jenis || p.jenis === jenis) && (!word || `${p.tajuk || ''} ${p.lokasi || ''}`.toLowerCase().includes(word)));

  return (
    <section className="band border-y border-line bg-canvas py-24" id="program">
      <div className="wrap">
        <span className={kicker}>Program</span>
        <h2 className={secH}>Senarai Program SE</h2>
        <p className={secSub}>Program keusahawanan sosial anjuran INSKEN. Organisasi yang ingin memohon SE.B digalakkan mengikuti Kursus Asas Keusahawanan Sosial.</p>
        <div className="mb-8 flex flex-wrap justify-center gap-3">
          <div className="field flex flex-col gap-1.5">
            <label className={label} htmlFor="p-jenis">Jenis program</label>
            <NativeSelect id="p-jenis" className="min-w-[220px]" value={jenis} onChange={(e) => { setJenis(e.target.value); setLim(STEP); }}>
              <NativeSelectOption value="">Semua jenis program</NativeSelectOption>
              {types.map((t) => <NativeSelectOption key={t} value={t}>{t}</NativeSelectOption>)}
            </NativeSelect>
          </div>
          <div className="field flex flex-col gap-1.5">
            <label className={label} htmlFor="p-cari">Cari program</label>
            <Input type="text" id="p-cari" className="min-w-[220px]" placeholder="Cari lokasi atau nama program" value={cari} onChange={(e) => { setCari(e.target.value); setLim(STEP); }} />
          </div>
        </div>
        <Note tone="no" wide id="p-err" role="alert" hidden={!q.isError}>{q.isError ? 'Senarai program tidak dapat dimuatkan. Cuba lagi nanti.' : ''}</Note>
        <div className="grid grid-cols-3 gap-6 max-[900px]:grid-cols-1" id="p-list">
          {found.slice(0, lim).map((p, i) => (
            <article key={i} className="prog flex flex-col gap-2 rounded-lg border border-line bg-white p-6 transition-colors hover:border-line-2">
              <span className="k self-start rounded-full bg-info-bg px-2.5 py-0.5 text-xs font-semibold text-brand">{p.jenis || 'Program'}</span>
              <h4 className="m-0 text-base font-bold text-brand">{p.tajuk}</h4>
              <div className="meta text-sm text-ink-2">
                Lokasi: {p.lokasi || '-'} · {tarikh(p.tarikh)}{p.penuh ? ' · ' : ''}
                {p.penuh && <span className="pill no inline-flex min-h-6 items-center rounded-full bg-no-bg px-2.5 py-0.5 text-xs font-semibold text-no">Kelas penuh</span>}
              </div>
              <p className="m-0 flex-1 text-sm">{p.ringkas || ''}</p>
              {typeof p.pautan === 'string' && /^https:\/\//.test(p.pautan) && (
                <a className="text-sm font-semibold" href={p.pautan} target="_blank" rel="noopener noreferrer" aria-label={`Maklumat lanjut: ${p.tajuk} (tab baharu)`}>Maklumat lanjut →</a>
              )}
            </article>
          ))}
          {q.isSuccess && !found.length && <p className="empty p-6 text-center text-ink-2">Tiada program dijumpai.</p>}
        </div>
        <div className="mt-6 text-center">
          <Button type="button" variant="outline" id="p-more" hidden={q.isError || (q.isSuccess && found.length <= lim)} onClick={() => setLim((n) => n + STEP)}>
            {q.isSuccess ? `Lihat lagi (${found.length - lim})` : 'Lihat lagi'}
          </Button>
        </div>
        <p className="mt-6 text-center text-sm text-ink-2" id="p-nota">{q.data?.nota || 'Sumber: insken.gov.my. Tarikh ialah tarikh hebahan.'}</p>
      </div>
    </section>
  );
}
